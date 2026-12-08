import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addInterviewToSchedule,
  changeStage,
  completeFollowUp,
  createApplication,
  formatItems,
  funnelSnapshot,
  recordRoundResult,
  rescheduleRound,
  restoreStage,
  scheduleRound,
  setFollowUp,
  stageUndo,
} from '../src/features/jobs/service';
import { jobReminderPrefix } from '../src/features/jobs/reminders';
import { reminderKey } from '../src/features/notifications/domain';
import {
  deleteApplication,
  deleteRound,
} from '../src/features/deletes/service';
import { processNotifications } from '../src/features/notifications/service';
import { followUpVersion } from '../src/features/jobs/domain';

/**
 * WI-160: the Jobs bugs of the review of 2026-12-07, each with the architect's probe (P1–P9,
 * output/review-7/arch/probe.test.mts) turned into a regression test.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)(
  'Jobs: a round and its block, closing, reminders (WI-160)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const user = { id: `wi160-${randomUUID()}`, timezone: 'America/Toronto' };
    // Mon 7 Dec 2026 10:00 Toronto.
    const now = new Date('2026-12-07T15:00:00Z');
    let n = 0;
    const add = (over: Record<string, unknown> = {}) =>
      createApplication(
        user,
        {
          requestId: randomUUID(),
          company: `Probe ${++n}`,
          role: 'Backend',
          ...over,
        },
        now,
      );
    const round = (applicationId: string, over: Record<string, unknown> = {}) =>
      scheduleRound(
        user,
        {
          requestId: randomUUID(),
          applicationId,
          type: 'CODING',
          date: '2026-12-07',
          start: '09:00',
          end: '10:30',
          timezone: 'America/Toronto',
          ...over,
        },
        now,
      );
    const reschedule = (id: string, over: Record<string, unknown> = {}) =>
      rescheduleRound(
        user,
        {
          requestId: randomUUID(),
          id,
          date: '2026-12-09',
          start: '14:00',
          end: '15:00',
          timezone: 'America/Toronto',
          ...over,
        },
        now,
      );
    const block = (id: string) =>
      prisma.timeBlock.findUniqueOrThrow({
        where: { id },
        include: { dailyPlan: true, sessions: true },
      });
    const unread = () =>
      prisma.notificationLog.findMany({
        where: { userId: user.id, readAt: null },
        select: { type: true, title: true, dedupeKey: true },
      });

    beforeAll(async () => {
      await prisma.user.create({
        data: { ...user, name: 'WI-160', email: `${user.id}@example.com` },
      });
    });
    afterAll(async () => {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.$disconnect();
    });

    it('P1: a reschedule waits for a session running on the interview’s block', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id);
      const b = await addInterviewToSchedule(user, r.id);
      await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: b.id,
          category: 'INTERVIEW',
          startedAt: new Date(+now - 30 * 60000),
        },
      });
      await prisma.timeBlock.update({
        where: { id: b.id },
        data: { status: 'IN_PROGRESS' },
      });
      await expect(reschedule(r.id)).rejects.toThrow(
        /Pause the running session/,
      );
      // Nothing moved: the round, its history and the block are as they were.
      expect(
        await prisma.interviewRound.findUniqueOrThrow({ where: { id: r.id } }),
      ).toMatchObject({ scheduledStart: r.scheduledStart });
      expect(
        await prisma.jobActivity.count({
          where: { interviewRoundId: r.id, type: 'INTERVIEW_RESCHEDULED' },
        }),
      ).toBe(0);
      const after = await block(b.id);
      expect(after.plannedStart).toEqual(b.plannedStart);
      expect(after.dailyPlan.date.toISOString().slice(0, 10)).toBe(
        '2026-12-07',
      );
      // Once it stops, the move goes through.
      await prisma.actualSession.updateMany({
        where: { taskId: b.id },
        data: { endedAt: now },
      });
      await reschedule(r.id);
      expect(
        await prisma.interviewRound.findUniqueOrThrow({ where: { id: r.id } }),
      ).toMatchObject({ scheduledStart: new Date('2026-12-09T19:00:00Z') });
    });

    it('P5: a done block keeps its day; the new time gets its own goal', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id, { start: '08:00', end: '09:00' });
      const b = await addInterviewToSchedule(user, r.id);
      const doneAt = new Date('2026-12-07T14:00:00Z');
      await prisma.timeBlock.update({
        where: { id: b.id },
        data: { status: 'COMPLETED', completedAt: doneAt },
      });
      await reschedule(r.id, {
        date: '2026-12-12',
        start: '10:00',
        end: '11:00',
      });
      expect(await block(b.id)).toMatchObject({
        status: 'COMPLETED',
        completedAt: doneAt,
        plannedStart: b.plannedStart,
        interviewRoundId: null,
      });
      const fresh = await prisma.timeBlock.findFirstOrThrow({
        where: { interviewRoundId: r.id },
        include: { dailyPlan: true },
      });
      expect(fresh).toMatchObject({
        status: 'PLANNED',
        completedAt: null,
        plannedStart: new Date('2026-12-12T15:00:00Z'),
        category: 'INTERVIEW',
      });
      expect(fresh.id).not.toBe(b.id);
      expect(fresh.dailyPlan.date.toISOString().slice(0, 10)).toBe(
        '2026-12-12',
      );
      // A block with time recorded on it keeps its day too.
      const r2 = await round(a.id, { start: '07:00', end: '07:30' });
      const b2 = await addInterviewToSchedule(user, r2.id);
      await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: b2.id,
          category: 'INTERVIEW',
          startedAt: new Date('2026-12-07T12:00:00Z'),
          endedAt: new Date('2026-12-07T12:20:00Z'),
        },
      });
      await reschedule(r2.id, { date: '2026-12-11' });
      expect(await block(b2.id)).toMatchObject({
        plannedStart: b2.plannedStart,
        interviewRoundId: null,
      });
      expect(
        await prisma.timeBlock.count({ where: { interviewRoundId: r2.id } }),
      ).toBe(1);
    });

    it('P2: deleting a round leaves a completed interview block with its time', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id, { date: '2026-12-04' });
      const b = await addInterviewToSchedule(user, r.id);
      await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: b.id,
          category: 'INTERVIEW',
          startedAt: new Date('2026-12-04T14:00:00Z'),
          endedAt: new Date('2026-12-04T15:30:00Z'),
        },
      });
      await recordRoundResult(
        user,
        { requestId: randomUUID(), id: r.id, status: 'COMPLETED' },
        now,
      );
      await deleteRound(user, r.id);
      const after = await block(b.id);
      expect(after).toMatchObject({
        status: 'COMPLETED',
        completedAt: now,
        skipReason: null,
        interviewRoundId: null,
      });
      expect(after.sessions).toHaveLength(1);
      // A block that is still only planned is cancelled as before, so Google drops its event.
      const a2 = await add({ stage: 'TECHNICAL' });
      const later = await round(a2.id, { date: '2026-12-10' });
      const planned = await addInterviewToSchedule(user, later.id);
      await deleteApplication(user, a2.id);
      expect(await block(planned.id)).toMatchObject({
        status: 'CANCELLED',
        skipReason: 'Deleted',
      });
    });

    it('P3: closing an application cancels its future interviews, and one Undo brings the close back', async () => {
      await prisma.notificationPreference.createMany({
        data: [
          {
            userId: user.id,
            type: 'INTERVIEW',
            offsetMinutes: 60,
            timezone: user.timezone,
          },
          {
            userId: user.id,
            type: 'JOB_FOLLOW_UP',
            preferredTime: '09:00',
            timezone: user.timezone,
          },
        ],
        skipDuplicates: true,
      });
      const a = await add({ stage: 'TECHNICAL', company: 'Close Co' });
      const past = await round(a.id, { date: '2026-12-02' });
      const future = await round(a.id, {
        date: '2026-12-08',
        start: '09:00',
        end: '10:00',
      });
      const b = await addInterviewToSchedule(user, future.id);
      await setFollowUp(
        user,
        {
          id: a.id,
          nextAction: 'Hear back after the final',
          nextActionDate: '2026-12-07',
          actionOwner: 'COMPANY',
        },
        now,
      );
      await processNotifications(now);
      expect(
        (await unread()).filter((x) => x.title.includes('Close Co')).length,
      ).toBe(2);
      const moved = await changeStage(
        user,
        { requestId: randomUUID(), id: a.id, stage: 'REJECTED' },
        now,
      );
      expect(
        await prisma.interviewRound.findUniqueOrThrow({
          where: { id: future.id },
        }),
      ).toMatchObject({ status: 'CANCELLED' });
      // A round already past keeps its state: only interviews still to come are cancelled.
      expect(
        await prisma.interviewRound.findUniqueOrThrow({
          where: { id: past.id },
        }),
      ).toMatchObject({ status: 'SCHEDULED' });
      expect(await block(b.id)).toMatchObject({ status: 'CANCELLED' });
      expect(
        await prisma.jobActivity.findMany({
          where: { interviewRoundId: future.id, type: 'INTERVIEW_RESULT' },
          select: { note: true },
        }),
      ).toEqual([{ note: `${future.title}: cancelled` }]);
      expect(
        await prisma.jobApplication.findUniqueOrThrow({ where: { id: a.id } }),
      ).toMatchObject({
        stage: 'REJECTED',
        nextAction: null,
        nextActionDate: null,
        actionOwner: 'NONE',
      });
      expect(
        (await unread()).filter((x) => x.title.includes('Close Co')),
      ).toEqual([]);
      // A closed application's interview is not moved: it is reopened first.
      await expect(reschedule(future.id)).rejects.toThrow(/Reopen/);

      // One Undo: the stage, the interview, its block, the next action and the reminders.
      const undo = stageUndo(a.id, 'TECHNICAL', moved);
      expect(undo.payload.closed?.rounds).toEqual([
        { id: future.id, blockId: b.id },
      ]);
      // It travels through the Undo button as JSON.
      await restoreStage(user, JSON.parse(JSON.stringify(undo.payload)), now);
      expect(
        await prisma.jobApplication.findUniqueOrThrow({ where: { id: a.id } }),
      ).toMatchObject({
        stage: 'TECHNICAL',
        nextAction: 'Hear back after the final',
        nextActionDate: new Date('2026-12-07'),
        actionOwner: 'COMPANY',
      });
      expect(
        await prisma.interviewRound.findUniqueOrThrow({
          where: { id: future.id },
        }),
      ).toMatchObject({ status: 'SCHEDULED' });
      expect(await block(b.id)).toMatchObject({ status: 'PLANNED' });
      expect(
        (await unread()).filter((x) => x.title.includes('Close Co')).length,
      ).toBe(2);
      // History stays append-only: the cancellation and its undoing are both kept.
      const history = await prisma.jobActivity.groupBy({
        by: ['type'],
        where: { interviewRoundId: future.id },
        _count: true,
      });
      expect(
        Object.fromEntries(history.map((h) => [h.type, h._count])),
      ).toEqual({ INTERVIEW_SCHEDULED: 2, INTERVIEW_RESULT: 1 });
      expect(
        await prisma.jobActivity.count({
          where: { applicationId: a.id, type: 'STAGE_CHANGED' },
        }),
      ).toBe(2);
    });

    it('refuses a close while a session runs on a future interview’s block (WI-145)', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id, { date: '2026-12-09' });
      const b = await addInterviewToSchedule(user, r.id);
      const running = await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: b.id,
          category: 'INTERVIEW',
          startedAt: now,
        },
      });
      await expect(
        changeStage(
          user,
          { requestId: randomUUID(), id: a.id, stage: 'WITHDRAWN' },
          now,
        ),
      ).rejects.toThrow(/Pause the running session/);
      expect(
        await prisma.jobApplication.findUniqueOrThrow({ where: { id: a.id } }),
      ).toMatchObject({ stage: 'TECHNICAL' });
      await prisma.actualSession.delete({ where: { id: running.id } });
    });

    it('P4: the funnel counts the stage an application was added at, and not interviews still to come', async () => {
      const a = await add({
        company: 'Funnel Co',
        stage: 'TECHNICAL',
        appliedAt: '2026-11-30',
      });
      await changeStage(
        user,
        { requestId: randomUUID(), id: a.id, stage: 'REJECTED' },
        now,
      );
      const b = await add({
        company: 'Funnel Two',
        stage: 'APPLIED',
        appliedAt: '2026-11-23',
      });
      await round(b.id, { type: 'FINAL', date: '2026-12-15' });
      const f = await funnelSnapshot(user, now);
      expect(f.weeks.find((w) => w.monday === '2026-11-30')?.counts).toEqual([
        1, 1, 1, 0, 0,
      ]);
      expect(f.weeks.find((w) => w.monday === '2026-11-23')?.counts).toEqual([
        1, 0, 0, 0, 0,
      ]);
    });

    it('P7: interview formats read the curriculum, never a roadmap the owner made', async () => {
      const own = await prisma.roadmap.create({
        data: { userId: user.id, title: 'System design', curriculum: false },
      });
      const cur = await prisma.roadmap.create({
        data: {
          userId: user.id,
          title: 'System design (curriculum)',
          curriculum: true,
        },
      });
      const dsa = await prisma.roadmap.create({
        data: {
          userId: user.id,
          title: 'My DSA',
          key: 'dsa-patterns',
          curriculum: true,
        },
      });
      await prisma.roadmapItem.createMany({
        data: [
          {
            userId: user.id,
            roadmapId: own.id,
            section: 'Mine',
            title: 'My grocery list design',
            ordering: 0,
          },
          {
            userId: user.id,
            roadmapId: cur.id,
            section: 'Core',
            slug: 'sd-1',
            title: 'Rate limiter',
            ordering: 0,
          },
          {
            userId: user.id,
            roadmapId: dsa.id,
            section: 'Practical coding for product companies',
            slug: 'pc-1',
            title: 'Build an LRU',
            ordering: 0,
          },
        ],
      });
      expect(
        (await formatItems(user, ['SYSTEM_DESIGN'])).map((i) => i.title),
      ).toEqual(['Rate limiter']);
      // The DSA curriculum is found by its key, renamed or not.
      expect(await formatItems(user, ['PRACTICAL'])).toMatchObject([
        { title: 'Build an LRU', roadmapTitle: 'DSA patterns' },
      ]);
    });

    it('P8: the same result pressed in two tabs is recorded once', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id, { date: '2026-12-04' });
      await Promise.allSettled([
        recordRoundResult(
          user,
          {
            requestId: randomUUID(),
            id: r.id,
            status: 'CANCELLED',
            outcomeNotes: 'Recruiter moved it',
          },
          now,
        ),
        recordRoundResult(
          user,
          { requestId: randomUUID(), id: r.id, status: 'CANCELLED' },
          now,
        ),
      ]);
      expect(
        await prisma.jobActivity.count({
          where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
        }),
      ).toBe(1);
      // Whichever came second, the note the first wrote is kept.
      expect(
        await prisma.interviewRound.findUniqueOrThrow({ where: { id: r.id } }),
      ).toMatchObject({
        status: 'CANCELLED',
        outcomeNotes: 'Recruiter moved it',
      });
    });

    it('Done refuses once the next action changed since the page was drawn', async () => {
      const a = await add({ stage: 'APPLIED' });
      const drawn = await setFollowUp(
        user,
        {
          id: a.id,
          nextAction: 'Email the recruiter',
          nextActionDate: '2026-12-07',
          actionOwner: 'ME',
        },
        now,
      );
      const version = followUpVersion(drawn);
      await setFollowUp(
        user,
        {
          id: a.id,
          nextAction: 'Call the recruiter',
          nextActionDate: '2026-12-08',
          actionOwner: 'ME',
        },
        now,
      );
      await expect(
        completeFollowUp(
          user,
          { requestId: randomUUID(), id: a.id, actionOwner: 'ME', version },
          now,
        ),
      ).rejects.toThrow(/changed since this page opened/);
      expect(
        await prisma.jobActivity.count({
          where: { applicationId: a.id, type: 'FOLLOW_UP_DONE' },
        }),
      ).toBe(0);
      const current = await prisma.jobApplication.findUniqueOrThrow({
        where: { id: a.id },
      });
      await completeFollowUp(
        user,
        {
          requestId: randomUUID(),
          id: a.id,
          actionOwner: 'ME',
          version: followUpVersion(current),
        },
        now,
      );
      // The note is written day first, in the page's words (L).
      expect(
        (
          await prisma.jobActivity.findFirstOrThrow({
            where: { applicationId: a.id, type: 'FOLLOW_UP_SET' },
            orderBy: { createdAt: 'desc' },
          })
        ).note,
      ).toBe('Call the recruiter · due Tue 8 Dec · your move');
    });

    it('P9: reminders leave the bell after a reschedule, a cancellation and a completed follow-up', async () => {
      const a = await add({ stage: 'TECHNICAL', company: 'Remind Co' });
      const r = await round(a.id, {
        date: '2026-12-08',
        start: '09:00',
        end: '10:00',
      });
      await setFollowUp(
        user,
        {
          id: a.id,
          nextAction: 'Email the recruiter',
          nextActionDate: '2026-12-07',
          actionOwner: 'ME',
        },
        now,
      );
      await processNotifications(now);
      const remind = async () =>
        (await unread()).filter((x) => x.title.includes('Remind Co'));
      expect(await remind()).toHaveLength(2);
      await rescheduleRound(
        user,
        {
          requestId: randomUUID(),
          id: r.id,
          date: '2026-12-08',
          start: '08:30',
          end: '09:30',
          timezone: 'America/Toronto',
        },
        now,
      );
      // The old time's reminder is gone; the follow-up's stays until it is done.
      expect((await remind()).map((x) => x.type)).toEqual(['JOB_FOLLOW_UP']);
      await processNotifications(new Date(+now + 60000));
      expect((await remind()).filter((x) => x.type === 'INTERVIEW')).toEqual([
        expect.objectContaining({ title: expect.stringContaining('08:30') }),
      ]);
      await recordRoundResult(
        user,
        { requestId: randomUUID(), id: r.id, status: 'CANCELLED' },
        new Date(+now + 120000),
      );
      await completeFollowUp(
        user,
        { requestId: randomUUID(), id: a.id, actionOwner: 'COMPANY' },
        new Date(+now + 120000),
      );
      expect(await remind()).toEqual([]);
    });

    it('clears a record’s reminders by the exact key prefix', () => {
      // The prefix is what reminderKey writes for that record, and nothing longer.
      expect(
        reminderKey(user.id, 'INTERVIEW', 'r1', '2026-12-08T14:00:00.000Z:day'),
      ).toMatch(
        new RegExp(`^${jobReminderPrefix(user.id, 'INTERVIEW', 'r1')}`),
      );
      expect(
        reminderKey(user.id, 'INTERVIEW', 'r10', 'x').startsWith(
          jobReminderPrefix(user.id, 'INTERVIEW', 'r1'),
        ),
      ).toBe(false);
    });

    it('an interview reminder in quiet hours stays in the app (ARCH-13)', async () => {
      const a = await add({ stage: 'TECHNICAL', company: 'Quiet Co' });
      // 23:00 Toronto, inside the default quiet hours; the interview is tomorrow at 21:00.
      const late = new Date('2026-12-08T04:00:00Z');
      await scheduleRound(
        user,
        {
          requestId: randomUUID(),
          applicationId: a.id,
          type: 'CODING',
          date: '2026-12-08',
          start: '21:00',
          timezone: 'America/Toronto',
        },
        late,
      );
      await processNotifications(late);
      expect(
        await prisma.notificationLog.findFirstOrThrow({
          where: { userId: user.id, title: { contains: 'Quiet Co' } },
        }),
      ).toMatchObject({ type: 'INTERVIEW', inAppOnly: true });
    });
  },
);
