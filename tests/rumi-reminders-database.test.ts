import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { processNotifications } from '../src/features/notifications/service';
import { pushPayload } from '../src/features/push/domain';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Rumi’s reminders in the reminder job (WI-150)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const day = '2026-12-03';
  const userId = `rr-${randomUUID()}`;
  const offId = `rr-${randomUUID()}`;
  const at = (time: string) => localInstant(day, time, zone);
  const rows = (id = userId) =>
    prisma.notificationLog.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'asc' },
    });
  let blockA: string;

  beforeAll(async () => {
    for (const [id, on] of [
      [userId, true],
      [offId, false],
    ] as const) {
      await prisma.user.create({
        data: {
          id,
          email: `${id}@example.com`,
          name: 'Test',
          timezone: zone,
          // WI-153: the three moments, each its own switch.
          remindPlan: on,
          remindGoal: on,
          remindWrap: on,
          preferences: {
            create: {
              type: 'UPCOMING_BLOCK',
              offsetMinutes: 15,
              timezone: zone,
            },
          },
        },
      });
      const plan = await prisma.dailyPlan.create({
        data: { userId: id, date: new Date(day) },
      });
      const a = await prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title: 'DSA practice',
          category: 'DSA',
          plannedStart: at('09:00'),
          plannedEnd: at('10:30'),
        },
      });
      await prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title: 'System design',
          category: 'Technical',
          plannedStart: at('14:00'),
          plannedEnd: at('15:00'),
        },
      });
      if (id === userId) blockA = a.id;
    }
  });
  afterAll(async () => {
    for (const id of [userId, offId])
      await prisma.user.delete({ where: { id } });
    await prisma.$disconnect();
  });

  it('a new workspace has the three on; with them off, the retired block reminder stays quiet (WI-153)', async () => {
    const fresh = await prisma.user.create({
      data: {
        id: `rr-${randomUUID()}`,
        email: `${randomUUID()}@example.com`,
        name: 'New',
      },
    });
    expect(fresh).toMatchObject({
      remindPlan: true,
      remindGoal: true,
      remindWrap: true,
    });
    await prisma.user.delete({ where: { id: fresh.id } });
    await processNotifications(at('08:50'));
    // The older "starts in N minutes" row is switched on there, but it is retired.
    expect(await rows(offId)).toEqual([]);
  });

  it('queues the plan, then the coming block, once each, and no older duplicate', async () => {
    await prisma.notificationLog.deleteMany({ where: { userId } });
    await processNotifications(at('08:05'));
    await processNotifications(at('08:06'));
    let mine = await rows();
    expect(mine.map((r) => [r.type, r.title])).toEqual([
      ['STUDY_MORNING', 'Aaj ka plan'],
    ]);
    expect(mine[0].body).toContain(
      '9:00 AM DSA practice · 2:00 PM System design',
    );
    expect(mine[0].body).toContain('Streak abhi shuru nahi hua');
    // The lock screen gets Rumi's line without a block's name.
    const push = JSON.parse(pushPayload(mine[0])).body as string;
    expect(push).toContain('Aaj 2 goals hain, pehla 9:00 AM par.');
    expect(push).not.toMatch(/DSA practice|System design/);

    await processNotifications(at('08:35'));
    await processNotifications(at('08:50'));
    mine = await rows();
    // One "soon" for the block; the older "starts in N minutes" stays quiet.
    expect(mine.map((r) => r.title)).toEqual([
      'Aaj ka plan',
      '25 minute mein: DSA practice',
    ]);
  });

  it('calls out the start that passed, and stops once the block is started', async () => {
    await processNotifications(at('09:12'));
    await processNotifications(at('09:20'));
    let mine = await rows();
    expect(mine.map((r) => r.title)).toEqual([
      'Aaj ka plan',
      '25 minute mein: DSA practice',
      'Shuru nahi hua: DSA practice',
    ]);
    expect(mine[2]).toMatchObject({ type: 'STUDY_BLOCK' });
    expect(mine[2].body).toContain('12 minute nikal gaye');
    // The afternoon block: started five minutes late, so it is never called out.
    await processNotifications(at('13:31'));
    const b = await prisma.timeBlock.findFirstOrThrow({
      where: { dailyPlan: { userId }, title: 'System design' },
    });
    await prisma.actualSession.create({
      data: {
        userId,
        taskId: b.id,
        category: 'Technical',
        startedAt: at('14:05'),
      },
    });
    await prisma.timeBlock.update({
      where: { id: b.id },
      data: { status: 'IN_PROGRESS' },
    });
    await processNotifications(at('14:12'));
    mine = await rows();
    expect(mine.map((r) => r.title).slice(3)).toEqual([
      '29 minute mein: System design',
    ]);
    expect(blockA).toBeTruthy();
  });

  it('wraps the day once from 21:00, with its own line for the lock screen', async () => {
    await processNotifications(at('20:59'));
    expect((await rows()).some((r) => r.type === 'STUDY_EVENING')).toBe(false);
    // WI-152: the afternoon session is still running, and a running session is never
    // interrupted. The wrap waits for it to end.
    await processNotifications(at('21:00'));
    expect((await rows()).some((r) => r.type === 'STUDY_EVENING')).toBe(false);
    await prisma.actualSession.updateMany({
      where: { userId, endedAt: null },
      data: { endedAt: at('14:10') },
    });
    await processNotifications(at('21:05'));
    await processNotifications(at('21:30'));
    const wraps = (await rows()).filter((r) => r.type === 'STUDY_EVENING');
    expect(wraps).toHaveLength(1);
    expect(wraps[0].title).toBe('Aaj abhi khula hai');
    expect(wraps[0].body).toContain('Raat 12 baje se pehle');
    expect(JSON.parse(pushPayload(wraps[0])).body).toBe(wraps[0].body);
    // The morning goal still has no record and five minutes do not count the day: this is
    // the one evening push, a recovery.
    expect(wraps[0].inAppOnly).toBe(false);
    // The owner without Rumi's reminders gets no wrap.
    expect((await rows(offId)).some((r) => r.type === 'STUDY_EVENING')).toBe(
      false,
    );
    await prisma.notificationLog.deleteMany({
      where: { userId, type: 'STUDY_EVENING' },
    });
  });

  it('keeps the wrap in the inbox when nothing is left to recover, and counts the week (WI-152)', async () => {
    // Every goal of the day has a record or a decision, and the week has two goals, one done.
    await prisma.timeBlock.updateMany({
      where: { dailyPlan: { userId }, status: 'PLANNED' },
      data: { status: 'SKIPPED' },
    });
    for (const [ordering, title, completedAt] of [
      [1, 'Finish Arrays', at('12:00')],
      [2, 'Read two chapters', null],
    ] as const)
      await prisma.weekGoal.create({
        data: {
          userId,
          weekStart: new Date('2026-11-30'),
          title,
          ordering,
          completedAt,
        },
      });
    await processNotifications(at('21:40'));
    const [wrap] = (await rows()).filter((r) => r.type === 'STUDY_EVENING');
    expect(wrap.inAppOnly).toBe(true);
    // Thursday evening: three days of the week are left after today.
    expect(wrap.body).toContain(
      'Is hafte: 2 mein se 1 goal ho gaya, 1 bache, 3 din baaki.',
    );
    expect(wrap.body).not.toMatch(/Finish Arrays|Read two chapters/);
    // A closed day gets no wrap at all.
    await prisma.notificationLog.deleteMany({
      where: { userId, type: 'STUDY_EVENING' },
    });
    await prisma.dailyPlan.updateMany({
      where: { userId },
      data: { reviewedAt: at('21:45') },
    });
    await processNotifications(at('21:50'));
    expect((await rows()).some((r) => r.type === 'STUDY_EVENING')).toBe(false);
    await prisma.dailyPlan.updateMany({
      where: { userId },
      data: { reviewedAt: null },
    });
    await prisma.weekGoal.deleteMany({ where: { userId } });
    await prisma.timeBlock.updateMany({
      where: { dailyPlan: { userId }, status: 'SKIPPED' },
      data: { status: 'PLANNED' },
    });
  });

  it('a moved block is reminded again at its new time', async () => {
    await prisma.actualSession.deleteMany({ where: { userId } });
    await prisma.timeBlock.updateMany({
      where: { dailyPlan: { userId }, title: 'System design' },
      data: {
        status: 'PLANNED',
        plannedStart: at('16:00'),
        plannedEnd: at('17:00'),
      },
    });
    await processNotifications(at('15:40'));
    expect((await rows()).at(-1)!.title).toBe('20 minute mein: System design');
  });

  it('sends each moment only while its own switch is on (WI-153)', async () => {
    await prisma.notificationLog.deleteMany({ where: { userId } });
    await prisma.actualSession.deleteMany({ where: { userId } });
    const reset = () =>
      prisma.notificationLog.deleteMany({ where: { userId } });
    const types = async () => (await rows()).map((r) => r.type);
    // Plan off: the morning plan is not sent; the coming goal still is.
    await prisma.user.update({
      where: { id: userId },
      data: { remindPlan: false },
    });
    await processNotifications(at('08:35'));
    expect(await types()).toEqual(['UPCOMING_BLOCK']);
    await reset();
    // Goal off: neither "soon" nor "late"; the plan still is.
    await prisma.user.update({
      where: { id: userId },
      data: { remindPlan: true, remindGoal: false },
    });
    await processNotifications(at('08:35'));
    await processNotifications(at('09:15'));
    expect(await types()).toEqual(['STUDY_MORNING']);
    await reset();
    // Wrap off: no evening wrap, though the day is open.
    await prisma.user.update({
      where: { id: userId },
      data: { remindGoal: true, remindWrap: false },
    });
    await processNotifications(at('21:30'));
    expect(await types()).toEqual([]);
    await prisma.user.update({
      where: { id: userId },
      data: { remindWrap: true },
    });
    await processNotifications(at('21:31'));
    expect(await types()).toEqual(['STUDY_EVENING']);
  });

  it('never creates a retired kind, whatever the old rows say (WI-153)', async () => {
    await prisma.notificationLog.deleteMany({ where: { userId } });
    for (const type of [
      'DAILY_PROGRESS',
      'MISSED_CHECK_IN',
      'UPCOMING_BLOCK',
      'OVERDUE_TASK',
      'WEEKLY_REVIEW',
    ] as const)
      await prisma.notificationPreference.upsert({
        where: { userId_type: { userId, type } },
        create: {
          userId,
          type,
          preferredTime: '07:00',
          offsetMinutes: 15,
          timezone: zone,
        },
        update: { enabled: true, preferredTime: '07:00' },
      });
    // Every study nudge switched on, too.
    await prisma.studyNudgeSetting.upsert({
      where: { userId },
      create: {
        userId,
        morningEnabled: true,
        morningTime: '07:00',
        eveningEnabled: true,
        eveningTime: '19:30',
        days: 127,
        onlyStudyDays: false,
        blockStartEnabled: true,
        rumiLines: true,
        middayEnabled: true,
        quietStart: '00:00',
        quietEnd: '00:00',
      },
      update: {},
    });
    // The three moments off, so only the retired kinds could speak.
    await prisma.user.update({
      where: { id: userId },
      data: { remindPlan: false, remindGoal: false, remindWrap: false },
    });
    for (const t of [
      '07:30',
      '08:50',
      '09:20',
      '13:30',
      '16:30',
      '19:45',
      '22:00',
    ])
      await processNotifications(at(t));
    // A Sunday evening for the weekly review.
    await processNotifications(localInstant('2026-12-06', '20:00', zone));
    expect(await rows()).toEqual([]);
    await prisma.user.update({
      where: { id: userId },
      data: { remindPlan: true, remindGoal: true, remindWrap: true },
    });
  });

  it('with Practice off sends only roadmap revisions, and with Jobs off no job reminder (WI-153)', async () => {
    const id = `rr-${randomUUID()}`;
    const today = '2026-12-03';
    await prisma.user.create({
      data: {
        id,
        email: `${id}@example.com`,
        name: 'Areas',
        timezone: zone,
        remindPlan: false,
        remindGoal: false,
        remindWrap: false,
        practiceOn: false,
        jobsOn: false,
        preferences: {
          create: [
            {
              type: 'TECHNICAL_REVIEW',
              preferredTime: '07:00',
              timezone: zone,
            },
            { type: 'DSA_REVISION', preferredTime: '07:00', timezone: zone },
            { type: 'JOB_FOLLOW_UP', preferredTime: '07:00', timezone: zone },
            { type: 'INTERVIEW', offsetMinutes: 60, timezone: zone },
          ],
        },
      },
    });
    try {
      const topic = await prisma.dsaTopic.upsert({
        where: { name: 'WI-153 reminders topic' },
        create: { name: 'WI-153 reminders topic' },
        update: {},
      });
      // A practised Practice problem whose revision is due today.
      await prisma.dsaProblem.create({
        data: {
          userId: id,
          title: 'Two sum',
          platform: 'LeetCode',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          difficulty: 'EASY',
          topicId: topic.id,
          attemptsCount: 1,
          nextRevisionAt: new Date(today),
        },
      });
      // One done item due on the Roadmap page, and one lesson due in Practice.
      for (const surface of ['ROADMAP', 'PRACTICE'] as const) {
        const roadmap = await prisma.roadmap.create({
          // Both revise (WI-159): only Practice being off leaves the second out.
          data: {
            userId: id,
            title: `Due on ${surface}`,
            surface,
            revisionOn: true,
          },
        });
        await prisma.roadmapItem.create({
          data: {
            userId: id,
            roadmapId: roadmap.id,
            section: 'One',
            title: `Item on ${surface}`,
            status: 'DONE',
            nextRevisionAt: new Date(today),
          },
        });
      }
      const app = await prisma.jobApplication.create({
        data: {
          userId: id,
          company: 'Acme',
          role: 'Engineer',
          stage: 'APPLIED',
          nextActionDate: new Date(today),
        },
      });
      await prisma.interviewRound.create({
        data: {
          userId: id,
          applicationId: app.id,
          title: 'Phone screen',
          scheduledStart: at('09:30'),
          timezone: zone,
        },
      });
      await processNotifications(at('09:00'));
      const sent = await rows(id);
      // Only the roadmap's own item: no Practice lesson or problem, no job reminder.
      expect(sent.map((r) => [r.type, r.title])).toEqual([
        ['TECHNICAL_REVIEW', '1 item due for revision today.'],
      ]);
      // Practice and Jobs on again: the problem, the lesson and both job reminders come.
      await prisma.user.update({
        where: { id },
        data: { practiceOn: true, jobsOn: true },
      });
      await prisma.notificationLog.deleteMany({ where: { userId: id } });
      await processNotifications(at('09:01'));
      expect((await rows(id)).map((r) => [r.type, r.title]).sort()).toEqual(
        [
          ['DSA_REVISION', '1 DSA problem due for revision today.'],
          ['INTERVIEW', 'Interview in 29 minutes: Acme — Phone screen.'],
          [
            'JOB_FOLLOW_UP',
            `You planned to follow up with Acme today, Thu 3 Dec: follow up.`,
          ],
          ['TECHNICAL_REVIEW', '2 items due for revision today.'],
        ].sort(),
      );
    } finally {
      await prisma.user.delete({ where: { id } });
    }
  });
});
