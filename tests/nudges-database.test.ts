import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { processNotifications } from '../src/features/notifications/service';
import { deliverPending, saveSubscription } from '../src/features/push/service';
import {
  closeNudges,
  markPresent,
  nudgeKey,
  setRestDay,
} from '../src/features/nudges/service';
import { restore } from '../src/features/undo/service';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-10-27'; // a Tuesday; fictional plan
const at = (time: string, d = day) => localInstant(d, time, zone);
const cfg = {
  publicKey: 'p'.repeat(87),
  privateKey: 'k'.repeat(43),
  subject: 'mailto:owner@example.com',
};
describe.skipIf(!url)('study nudges (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  let user: { id: string; timezone: string };
  beforeEach(async () => {
    const id = `nudges-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'Nudges', timezone: zone },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });
  afterAll(() => prisma.$disconnect());

  async function studyBlock(title = 'Two pointers practice', category = 'DSA') {
    const plan = await prisma.dailyPlan.upsert({
      where: { userId_date: { userId: user.id, date: new Date(day) } },
      create: { userId: user.id, date: new Date(day) },
      update: {},
    });
    return prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title,
        category,
        plannedStart: at('18:00'),
        plannedEnd: at('19:00'),
      },
    });
  }
  /** An open check-in of the day, as the retired sender keyed it (WI-163: the sender is gone). */
  const checkIn = (inAppOnly = false) =>
    prisma.notificationLog.create({
      data: {
        userId: user.id,
        type: 'STUDY_EVENING',
        title: 'Check-in',
        body: 'Left today: 18:00–19:00 Two pointers practice.',
        scheduledFor: at('19:45'),
        dedupeKey: nudgeKey(user.id, 'STUDY_EVENING', day),
        inAppOnly,
      },
    });

  it('an in-app row is left alone by the push job', async () => {
    const row = await checkIn(true);
    await saveSubscription(user, {
      endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
      keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
    });
    await deliverPending(at('19:46'), async () => 201, cfg);
    expect(
      await prisma.notificationLog.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ sentAt: null, pushAttempts: 0 });
  });

  it('a rest day closes the day’s open check-in, and Undo clears the rest', async () => {
    await studyBlock();
    const row = await checkIn();
    await setRestDay(user, day, true, at('19:50'));
    const plan = () =>
      prisma.dailyPlan.findUniqueOrThrow({
        where: { userId_date: { userId: user.id, date: new Date(day) } },
      });
    expect((await plan()).restAt).toEqual(at('19:50'));
    expect(
      await prisma.notificationLog.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ readAt: at('19:50'), feedback: null });
    // Undo the rest day: an ordinary day again.
    await restore(user, 'clear-rest-day', { day });
    expect((await plan()).restAt).toBeNull();
  });

  it('the retired daily and overdue reminders are never sent (WI-153)', async () => {
    const b = await studyBlock();
    await prisma.notificationPreference.createMany({
      data: [
        {
          userId: user.id,
          type: 'DAILY_PROGRESS',
          preferredTime: '19:00',
          timezone: zone,
        },
        {
          userId: user.id,
          type: 'OVERDUE_TASK',
          offsetMinutes: 15,
          timezone: zone,
        },
      ],
    });
    // The reminder job sends neither retired kind, even with both rows switched on (WI-153).
    await processNotifications(at('19:45'));
    const all = await prisma.notificationLog.findMany({
      where: { userId: user.id },
    });
    expect(all.filter((r) => r.type === 'DAILY_PROGRESS')).toHaveLength(0);
    expect(
      all.filter(
        (r) => r.type === 'OVERDUE_TASK' && r.dedupeKey.includes(b.id),
      ),
    ).toHaveLength(0);
  });

  it('closes the check-in once its block is moved, without inventing feedback', async () => {
    const row = await checkIn();
    await closeNudges(prisma, user.id, day, at('19:50'));
    expect(
      await prisma.notificationLog.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ readAt: at('19:50'), feedback: null });
  });

  it('writes presence at most every two minutes', async () => {
    const t = at('09:00');
    await markPresent(user.id, t);
    await markPresent(user.id, new Date(+t + 60_000));
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .lastActiveAt,
    ).toEqual(t);
    await markPresent(user.id, new Date(+t + 180_000));
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .lastActiveAt,
    ).toEqual(new Date(+t + 180_000));
  });
});
