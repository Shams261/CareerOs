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
    for (const [id, rumiReminders] of [
      [userId, true],
      [offId, false],
    ] as const) {
      await prisma.user.create({
        data: {
          id,
          email: `${id}@example.com`,
          name: 'Test',
          timezone: zone,
          rumiReminders,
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

  it('a new workspace has them off; the older block reminder still speaks there', async () => {
    const fresh = await prisma.user.create({
      data: {
        id: `rr-${randomUUID()}`,
        email: `${randomUUID()}@example.com`,
        name: 'New',
      },
    });
    expect(fresh.rumiReminders).toBe(false);
    await prisma.user.delete({ where: { id: fresh.id } });
    await processNotifications(at('08:50'));
    expect((await rows(offId)).map((r) => r.title)).toEqual([
      'DSA practice starts in 10 minutes.',
    ]);
  });

  it('queues the plan, then the coming block, once each, and no older duplicate', async () => {
    await prisma.notificationLog.deleteMany({ where: { userId } });
    await processNotifications(at('08:05'));
    await processNotifications(at('08:06'));
    let mine = await rows();
    expect(mine.map((r) => [r.type, r.title])).toEqual([
      ['STUDY_MORNING', 'Aaj ka plan'],
    ]);
    expect(mine[0].body).toContain('09:00 DSA practice · 14:00 System design');
    expect(mine[0].body).toContain('Streak abhi shuru nahi hua');
    // The lock screen gets Rumi's line without a block's name.
    const push = JSON.parse(pushPayload(mine[0])).body as string;
    expect(push).toContain('Aaj 2 goals hain, pehla 09:00 par.');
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
});
