import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addPriority,
  prepareNextWeek,
  removePriority,
  saveReview,
} from '../src/features/review/service';
import { setWeekGoalDone } from '../src/features/week/service';
import { processNotifications } from '../src/features/notifications/service';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const at = (day: string, time: string) => localInstant(day, time, zone);
const WEEK = '2026-09-21';
const NOW = at('2026-09-26', '12:00');

describe.skipIf(!url)('weekly review loop (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `wk-${randomUUID()}`, timezone: zone },
    other = { id: `wk-${randomUUID()}`, timezone: zone };
  beforeAll(async () => {
    await prisma.user.createMany({
      data: [user, other].map((u) => ({
        ...u,
        name: 'W',
        email: `${u.id}@example.com`,
      })),
    });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });
  it('keeps one written review per owner-week; completion stays editable', async () => {
    const [a, b] = await Promise.all([
      saveReview(user, { weekStart: WEEK, biggestWin: 'Shipped WI-006' }, NOW),
      saveReview(
        user,
        { weekStart: WEEK, biggestBlocker: 'Late evenings' },
        NOW,
      ),
    ]);
    expect(a.id).toBe(b.id);
    expect(
      await prisma.weeklyReview.count({ where: { userId: user.id } }),
    ).toBe(1);
    const done = await saveReview(
      user,
      { weekStart: WEEK, biggestWin: 'Shipped WI-006', intent: 'complete' },
      NOW,
    );
    expect(done.completedAt).toEqual(NOW);
    const edited = await saveReview(
      user,
      {
        weekStart: WEEK,
        biggestWin: 'Shipped WI-006 and WI-007',
        intent: 'complete',
      },
      new Date(+NOW + 3600000),
    );
    expect(edited).toMatchObject({
      biggestWin: 'Shipped WI-006 and WI-007',
      completedAt: NOW,
    });
    await expect(
      saveReview(user, { weekStart: '2026-09-22' }, NOW),
    ).rejects.toThrow();
    await expect(
      prisma.weeklyReview.create({
        data: { userId: user.id, weekStart: new Date('2026-09-23') },
      }),
    ).rejects.toThrow();
    await saveReview(other, { weekStart: WEEK, biggestWin: 'Other' }, NOW);
    expect(
      (
        await prisma.weeklyReview.findFirstOrThrow({
          where: { userId: user.id },
        })
      ).biggestWin,
    ).toBe('Shipped WI-006 and WI-007');
    expect(
      (await prisma.weeklyReview.findMany({ where: { userId: user.id } })).map(
        (h) => h.weekStart.toISOString().slice(0, 10),
      ),
    ).toEqual([WEEK]);
  });

  // Since WI-152 a review's priorities are the goals of the week after it; no limit since WI-178.
  it('takes priorities in a dense, owner-scoped order, an eighth too', async () => {
    const week = '2026-09-28';
    const titles = [
      'Sliding Window',
      'Generics',
      'Applications',
      'SD mock',
      'Gym',
      'Reading',
      'Walk',
    ];
    for (const t of titles)
      await addPriority(user, {
        weekStart: week,
        title: t,
        target: t === 'Gym' ? 4 : '',
        targetUnit: t === 'Gym' ? 'sessions' : '',
      });
    await addPriority(user, { weekStart: week, title: 'Eighth' });
    await prisma.weekGoal.deleteMany({
      where: { userId: user.id, title: 'Eighth' },
    });
    await expect(
      addPriority(user, { weekStart: week, title: 'x', goalId: 'not-mine' }),
    ).rejects.toThrow();
    const list = () =>
      prisma.weekGoal.findMany({
        // Chosen in the review of `week`, so they belong to the week after it.
        where: { userId: user.id, weekStart: new Date('2026-10-05') },
        orderBy: { ordering: 'asc' },
      });
    const items = await list();
    expect(items.find((p) => p.title === 'Gym')).toMatchObject({
      target: 4,
      targetUnit: 'sessions',
    });
    expect(items.map((p) => p.title)).toEqual(titles);
    await removePriority(user, items[1].id);
    expect((await list()).map((p) => p.ordering)).toEqual([0, 1, 2, 3, 4, 5]);
    await setWeekGoalDone(user, items[0].id, true, NOW);
    await setWeekGoalDone(user, items[0].id, true, new Date(+NOW + 1000));
    expect((await list())[0].completedAt).toEqual(NOW);
    await expect(setWeekGoalDone(other, items[0].id, false)).rejects.toThrow(
      'not found',
    );
    await expect(removePriority(other, items[0].id)).rejects.toThrow(
      'not found',
    );
    // They are the goals of the week after the review's, never of its own week.
    expect(
      await prisma.weekGoal.count({
        where: { userId: user.id, weekStart: new Date(week) },
      }),
    ).toBe(0);
    expect((await list()).map((p) => p.title)).toEqual([
      'Sliding Window',
      'Applications',
      'SD mock',
      'Gym',
      'Reading',
      'Walk',
    ]);
  });

  it('prepares next week once from routines, without touching Google', async () => {
    await prisma.routineBlock.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        title: 'DSA',
        category: 'DSA',
        weekdays: [1, 2, 3, 4, 5],
        startLocal: '07:30',
        endLocal: '09:00',
      },
    });
    await prisma.calendarConnection.create({
      data: {
        userId: user.id,
        status: 'CONNECTED',
        calendarId: 'cal',
        syncToken: 'tok-1',
      },
    });
    const next = '2026-10-12';
    expect(
      await prisma.dailyPlan.count({
        where: { userId: user.id, date: { gte: new Date(next) } },
      }),
    ).toBe(0);
    // WI-156 (ARCH-10): Prepare takes next week only, so the clock is in the week before it.
    const week = at('2026-10-05', '12:00');
    const first = await prepareNextWeek(user, next, week);
    expect(first).toEqual({ generated: 7, blocks: 5 });
    const again = await prepareNextWeek(user, next, week);
    expect(again).toEqual({ generated: 0, blocks: 5 });
    const blocks = await prisma.timeBlock.findMany({
      where: { dailyPlan: { userId: user.id, date: { gte: new Date(next) } } },
    });
    expect(
      blocks.every(
        (b) =>
          b.calendarSyncStatus === 'NOT_SYNCED' && !b.externalCalendarEventId,
      ),
    ).toBe(true);
    expect(
      await prisma.calendarConnection.findUniqueOrThrow({
        where: { userId: user.id },
      }),
    ).toMatchObject({ syncToken: 'tok-1', lastSyncAttemptAt: null });
    expect(
      await prisma.dailyPlan.count({
        where: {
          userId: user.id,
          generatedAt: { not: null },
          date: { gte: new Date(next), lte: new Date('2026-10-18') },
        },
      }),
    ).toBe(7);
    await expect(prepareNextWeek(user, '2026-10-13')).rejects.toThrow('Monday');
  });

  it('never sends the retired weekly reminder, even switched on (WI-153)', async () => {
    const u = { id: `wk-${randomUUID()}`, timezone: zone };
    await prisma.user.create({
      data: { ...u, name: 'R', email: `${u.id}@example.com` },
    });
    try {
      await prisma.notificationPreference.create({
        data: {
          userId: u.id,
          type: 'WEEKLY_REVIEW',
          enabled: true,
          preferredTime: '18:00',
          timezone: zone,
        },
      });
      const count = () =>
        prisma.notificationLog.count({
          where: { userId: u.id, type: 'WEEKLY_REVIEW' },
        });
      await processNotifications(at('2026-09-26', '19:00')); // Saturday
      await processNotifications(at('2026-09-27', '17:00')); // Sunday, before time
      // Until WI-153 one reminder came from here on, Sunday at its time.
      await Promise.all([
        processNotifications(at('2026-09-27', '19:00')),
        processNotifications(at('2026-09-27', '19:00')),
      ]);
      await processNotifications(at('2026-09-27', '21:00'));
      expect(await count()).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  });
});
