import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addInterviewToSchedule,
  answerRound,
  createApplication,
  jobSteps,
  scheduleRound,
  setFollowUp,
  undoAnswer,
} from '../src/features/jobs/service';
import { dayJobSteps } from '../src/features/jobs/domain';

/**
 * WI-161: How did it go? as one press (the owner's decision 3) and its Undo, and the job steps
 * Home and Goal read (decision 4), on a real database.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)(
  'Jobs: How did it go? and the day’s steps (WI-161)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const user = { id: `wi161-${randomUUID()}`, timezone: 'America/Toronto' };
    const other = {
      id: `wi161-o-${randomUUID()}`,
      timezone: 'America/Toronto',
    };
    // Mon 7 Dec 2026 10:00 Toronto.
    const now = new Date('2026-12-07T15:00:00Z');
    let n = 0;
    const add = (over: Record<string, unknown> = {}, who = user) =>
      createApplication(
        who,
        {
          requestId: randomUUID(),
          company: `Answer ${++n}`,
          role: 'Backend',
          ...over,
        },
        now,
      );
    const round = (
      applicationId: string,
      over: Record<string, unknown> = {},
      who = user,
    ) =>
      scheduleRound(
        who,
        {
          requestId: randomUUID(),
          applicationId,
          type: 'CODING',
          date: '2026-12-07',
          start: '08:00',
          end: '09:00',
          timezone: 'America/Toronto',
          ...over,
        },
        // Scheduled the week before, so a morning round is in the past at `now`.
        new Date('2026-12-01T15:00:00Z'),
      );
    const answer = (id: string, a: string, requestId = randomUUID()) =>
      answerRound(user, { requestId, id, answer: a }, now);
    const appOf = (id: string) =>
      prisma.jobApplication.findUniqueOrThrow({ where: { id } });
    const roundOf = (id: string) =>
      prisma.interviewRound.findUniqueOrThrow({ where: { id } });

    beforeAll(async () => {
      for (const u of [user, other])
        await prisma.user.create({
          data: { ...u, name: 'WI-161', email: `${u.id}@example.com` },
        });
    });
    afterAll(async () => {
      for (const u of [user, other])
        await prisma.user.delete({ where: { id: u.id } });
      await prisma.$disconnect();
    });

    it('Through: the result, Interviewing and "Book the next round" in one press; Undo takes all three back', async () => {
      const a = await add({ stage: 'APPLIED' });
      await setFollowUp(
        user,
        { id: a.id, nextAction: 'Prepare', actionOwner: 'ME' },
        now,
      );
      const r = await round(a.id, { type: 'RECRUITER' });
      const b = await addInterviewToSchedule(user, r.id);
      const undo = await answer(r.id, 'THROUGH');
      expect(await roundOf(r.id)).toMatchObject({ status: 'COMPLETED' });
      expect(
        await prisma.timeBlock.findUniqueOrThrow({ where: { id: b!.id } }),
      ).toMatchObject({ status: 'COMPLETED' });
      const after = await appOf(a.id);
      expect(after).toMatchObject({
        stage: 'RECRUITER_SCREEN',
        nextAction: 'Book the next round',
        actionOwner: 'ME',
      });
      expect(after.nextActionDate?.toISOString().slice(0, 10)).toBe(
        '2026-12-10',
      );
      const result = await prisma.jobActivity.findFirstOrThrow({
        where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
      });
      expect(result.note).toBe('Recruiter: through');
      expect(undo).toMatchObject({
        stage: 'APPLIED',
        movedTo: 'RECRUITER_SCREEN',
        block: { id: b!.id, status: 'PLANNED' },
        before: { nextAction: 'Prepare', actionOwner: 'ME' },
      });

      await undoAnswer(user, undo, now);
      expect(await roundOf(r.id)).toMatchObject({
        status: 'SCHEDULED',
        completedAt: null,
      });
      expect(
        await prisma.timeBlock.findUniqueOrThrow({ where: { id: b!.id } }),
      ).toMatchObject({ status: 'PLANNED', completedAt: null });
      expect(await appOf(a.id)).toMatchObject({
        stage: 'APPLIED',
        nextAction: 'Prepare',
        nextActionDate: null,
        actionOwner: 'ME',
      });
      // History stays append-only: the answer and its undoing are both kept.
      expect(
        (
          await prisma.jobActivity.findMany({
            where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
            orderBy: { occurredAt: 'asc' },
          })
        ).map((x) => x.note),
      ).toEqual(['Recruiter: through', 'Recruiter: result undone']);
      // A second Undo finds the result already changed.
      await expect(undoAnswer(user, undo, now)).rejects.toThrow(
        'already changed',
      );
    });

    it('Waiting: the stage stays and the company has five days', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id);
      const undo = await answer(r.id, 'WAITING');
      const after = await appOf(a.id);
      expect(after).toMatchObject({
        stage: 'TECHNICAL',
        nextAction: 'Hear back after Coding',
        actionOwner: 'COMPANY',
      });
      expect(after.nextActionDate?.toISOString().slice(0, 10)).toBe(
        '2026-12-12',
      );
      expect(undo?.movedTo).toBeNull();
      // A newer step set since is kept by Undo; only the result goes back.
      await setFollowUp(
        user,
        { id: a.id, nextAction: 'Email Maya', actionOwner: 'ME' },
        now,
      );
      await undoAnswer(user, undo, now);
      expect(await appOf(a.id)).toMatchObject({
        stage: 'TECHNICAL',
        nextAction: 'Email Maya',
      });
      expect(await roundOf(r.id)).toMatchObject({ status: 'SCHEDULED' });
    });

    it('Not through: closed as rejected, its later interviews cancelled; Undo brings them back', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      await setFollowUp(
        user,
        {
          id: a.id,
          nextAction: 'Send thank-you note',
          nextActionDate: '2026-12-08',
          actionOwner: 'ME',
        },
        now,
      );
      const r = await round(a.id);
      const later = await round(a.id, {
        type: 'SYSTEM_DESIGN',
        date: '2026-12-10',
        start: '14:00',
        end: '15:00',
      });
      const undo = await answer(r.id, 'NOT_THROUGH');
      expect(await appOf(a.id)).toMatchObject({
        stage: 'REJECTED',
        nextAction: null,
        actionOwner: 'NONE',
      });
      expect(await roundOf(later.id)).toMatchObject({ status: 'CANCELLED' });
      expect(undo?.closed?.rounds.map((x) => x.id)).toEqual([later.id]);

      await undoAnswer(user, undo, now);
      expect(await appOf(a.id)).toMatchObject({
        stage: 'TECHNICAL',
        nextAction: 'Send thank-you note',
        actionOwner: 'ME',
      });
      expect(await roundOf(later.id)).toMatchObject({ status: 'SCHEDULED' });
      expect(await roundOf(r.id)).toMatchObject({ status: 'SCHEDULED' });
    });

    it('one press is one answer: a replay, a second tab, a future, closed or foreign interview are refused', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id);
      const requestId = randomUUID();
      expect(await answer(r.id, 'THROUGH', requestId)).not.toBeNull();
      // The same press replayed changes nothing and offers no second Undo.
      expect(await answer(r.id, 'THROUGH', requestId)).toBeNull();
      // A second tab's press finds the result recorded.
      await expect(answer(r.id, 'WAITING')).rejects.toThrow(
        'already has its result',
      );
      expect(
        await prisma.jobActivity.count({
          where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
        }),
      ).toBe(1);
      // An interview still to come gets no result.
      const future = await round(a.id, {
        date: '2026-12-14',
        start: '10:00',
        end: '11:00',
      });
      await expect(answer(future.id, 'THROUGH')).rejects.toThrow(
        'once it has started',
      );
      // A closed application's interview waits for the application to open again.
      const gone = await add({ stage: 'WITHDRAWN' });
      const old = await prisma.interviewRound.create({
        data: {
          userId: user.id,
          applicationId: gone.id,
          title: 'Coding',
          scheduledStart: new Date('2026-12-04T15:00:00Z'),
          timezone: 'America/Toronto',
        },
      });
      await expect(answer(old.id, 'THROUGH')).rejects.toThrow('closed');
      // Another owner's interview is not found.
      const theirs = await add({ stage: 'TECHNICAL' }, other);
      const theirRound = await round(theirs.id, {}, other);
      await expect(answer(theirRound.id, 'THROUGH')).rejects.toThrow(
        'not found',
      );
      expect(await roundOf(theirRound.id)).toMatchObject({
        status: 'SCHEDULED',
      });
    });

    it('a session running on the interview’s block refuses the answer, and nothing is written', async () => {
      const a = await add({ stage: 'TECHNICAL' });
      const r = await round(a.id);
      const b = await addInterviewToSchedule(user, r.id);
      await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: b!.id,
          startedAt: new Date('2026-12-07T14:50:00Z'),
          category: 'INTERVIEW',
        },
      });
      await expect(answer(r.id, 'THROUGH')).rejects.toThrow(
        /Pause the running session/,
      );
      expect(await roundOf(r.id)).toMatchObject({ status: 'SCHEDULED' });
      expect(await appOf(a.id)).toMatchObject({ stage: 'TECHNICAL' });
      expect(
        await prisma.jobActivity.count({
          where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
        }),
      ).toBe(0);
      await prisma.actualSession.deleteMany({ where: { taskId: b!.id } });
    });

    it('the day’s job steps are read for the owner only, open applications only', async () => {
      const mine = await add({ stage: 'APPLIED' });
      await setFollowUp(
        user,
        {
          id: mine.id,
          nextAction: 'Send the take-home',
          nextActionDate: '2026-12-07',
          actionOwner: 'ME',
        },
        now,
      );
      const theirs = await add({ stage: 'APPLIED' }, other);
      await setFollowUp(
        other,
        {
          id: theirs.id,
          nextAction: 'Not mine',
          nextActionDate: '2026-12-07',
          actionOwner: 'ME',
        },
        now,
      );
      const rows = await jobSteps(user, '2026-12-07');
      const ids = rows.map((x) => x.id);
      expect(ids).toContain(mine.id);
      expect(ids).not.toContain(theirs.id);
      // Only what a step row shows is read.
      expect(Object.keys(rows[0]).sort()).toEqual([
        'actionOwner',
        'company',
        'id',
        'nextAction',
        'nextActionDate',
        'stage',
      ]);
      expect(
        dayJobSteps(rows, '2026-12-07', '2026-12-07').map((s) => s.title),
      ).toContain('Send the take-home');
    });
  },
);
