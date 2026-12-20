import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  bridgeStreak,
  streakFor,
  ROUTINE_DAYS_FROM,
} from '../src/features/streak/service';
import { daysCounted, streakFacts } from '../src/features/streak/domain';
import { restart } from '../src/features/streak/restart';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('the streak from the records (WI-150)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `st-${randomUUID()}`, timezone: 'America/Toronto' };
  const other = { id: `st-${randomUUID()}`, timezone: 'America/Toronto' };
  /** An instant on an owner day: 10:00 in Toronto (UTC-5 in December) plus minutes. */
  const at = (day: string, minutes = 0) =>
    new Date(+new Date(`${day}T15:00:00Z`) + minutes * 60_000);
  const session = (day: string, length: number, start = 0) =>
    prisma.actualSession.create({
      data: {
        userId: user.id,
        category: 'DSA',
        startedAt: at(day, start),
        endedAt: at(day, start + length),
      },
    });

  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'Test' },
      });
  });
  afterAll(async () => {
    for (const u of [user, other])
      await prisma.user.delete({ where: { id: u.id } });
    await prisma.$disconnect();
  });

  it('is empty for a new owner, with no commitment of sessions (WI-157)', async () => {
    const s = await streakFor(user, at('2026-12-10'));
    expect(s).toMatchObject({
      current: 0,
      points: 1,
      todayCounts: false,
      counted: [],
      runs: [],
      recordedByWeek: {},
    });
    expect(s).not.toHaveProperty('commitment');
  });

  it('counts minutes, attempts and completed items by the owner’s own day', async () => {
    // Mon 7: 30 minutes. Tue 8: two short sessions that add up to 25.
    await session('2026-12-07', 30);
    await session('2026-12-08', 10);
    await session('2026-12-08', 15, 60);
    // Wed 9: no session, one roadmap item done at 23:30 Toronto (04:30 UTC on the 10th).
    const roadmap = await prisma.roadmap.create({
      data: { userId: user.id, title: 'R' },
    });
    await prisma.roadmapItem.create({
      data: {
        userId: user.id,
        roadmapId: roadmap.id,
        section: 'S',
        title: 'Lesson',
        status: 'DONE',
        completedAt: new Date('2026-12-10T04:30:00Z'),
      },
    });
    const s = await streakFor(user, at('2026-12-10'));
    expect(s.current).toBe(3);
    expect(s.todayCounts).toBe(false);
    expect(s.week.map((d) => d.dot).slice(0, 4)).toEqual([
      'counted',
      'counted',
      'counted',
      'open',
    ]);
    // WI-157 (ADR-039): the week is its days counted by this rule, and the time recorded.
    expect(s.counted).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(daysCounted(s.week)).toBe(3);
    expect(s.recordedByWeek).toEqual({ '2026-12-07': 55 });
    expect(streakFacts(s)).toContain('3 of 7 days counted this week.');
    // 24 minutes today is not yet a day.
    await session('2026-12-10', 24);
    expect((await streakFor(user, at('2026-12-10', 30))).todayCounts).toBe(
      false,
    );
    // Another owner's records are never read.
    expect((await streakFor(other, at('2026-12-10'))).current).toBe(0);
  });

  it('takes a bridge at once on the day after a gap; it holds, and spends its point, once today counts (WI-184)', async () => {
    await expect(
      bridgeStreak(user, { reason: 'Sick' }, at('2026-12-10', 40)),
    ).rejects.toThrow('no gap');
    // Thu 10 stays at 24 minutes: the run of three ended there. On Fri 11:
    expect(await streakFor(user, at('2026-12-11'))).toMatchObject({
      current: 0,
      canBridge: true,
      asked: false,
      broke: { day: '2026-12-10', was: 3 },
    });
    await expect(
      bridgeStreak(user, { reason: ' ' }, at('2026-12-11')),
    ).rejects.toThrow();
    // Asked before today counts (the owner's report of 2026-12-20: the button was disabled and
    // Enter did nothing): taken, the run held, no point spent yet.
    expect(
      await bridgeStreak(user, { reason: 'Sick' }, at('2026-12-11')),
    ).toMatchObject({ was: 3, holds: false });
    expect(await streakFor(user, at('2026-12-11', 1))).toMatchObject({
      current: 0,
      asked: true,
      canBridge: false,
      points: 1,
      bridgedYesterday: false,
      broke: { day: '2026-12-10', was: 3 },
    });
    // A second press is told the same and writes nothing more.
    expect(
      await bridgeStreak(user, { reason: 'Again' }, at('2026-12-11', 2)),
    ).toMatchObject({ was: 3, holds: false });
    // Today counts: the run is back and the point is spent.
    await session('2026-12-11', 25);
    const after = await streakFor(user, at('2026-12-11', 31));
    expect(after).toMatchObject({
      current: 4,
      points: 0,
      broke: null,
      asked: false,
      bridgedYesterday: true,
    });
    expect(
      await prisma.streakRepair.findMany({ where: { userId: user.id } }),
    ).toMatchObject([{ reason: 'Sick' }]);
    expect(
      await bridgeStreak(user, { reason: 'Again' }, at('2026-12-11', 32)),
    ).toMatchObject({ was: 3, holds: true });
    // The next gap has no point behind it.
    await session('2026-12-13', 25);
    await expect(
      bridgeStreak(user, { reason: 'Travel' }, at('2026-12-13', 30)),
    ).rejects.toThrow('No point is saved');
  });

  it('restarts after a week away: old undecided blocks let go, old reminders read, nothing else', async () => {
    // Too early: the last counted day was 13 Dec.
    await expect(restart(user, at('2026-12-15'))).rejects.toThrow(
      'a gap of a week or more',
    );
    const plan = await prisma.dailyPlan.create({
      data: { userId: user.id, date: new Date('2026-12-16') },
    });
    const mk = (title: string, data: object = {}) =>
      prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title,
          category: 'DSA',
          plannedStart: at('2026-12-16'),
          plannedEnd: at('2026-12-16', 60),
          ...data,
        },
      });
    const open = await mk('Left open');
    const done = await mk('Done', {
      status: 'COMPLETED',
      completedAt: at('2026-12-16', 60),
    });
    await prisma.notificationLog.create({
      data: {
        userId: user.id,
        type: 'DAILY_PROGRESS',
        title: 'Old',
        body: 'Old',
        scheduledFor: at('2026-12-16'),
        dedupeKey: `${user.id}:old`,
      },
    });
    const attempts = await prisma.dsaAttempt.count({
      where: { userId: user.id },
    });
    const sessions = await prisma.actualSession.count({
      where: { userId: user.id },
    });
    const before = await streakFor(user, at('2026-12-21'));
    expect(before.idleDays).toBe(8);
    expect(await restart(user, at('2026-12-21'))).toEqual({
      blocks: 1,
      reminders: 1,
      // The day it was pressed: the offer is not shown again that day (WI-151).
      day: '2026-12-21',
    });
    expect(
      await prisma.timeBlock.findUniqueOrThrow({ where: { id: open.id } }),
    ).toMatchObject({ status: 'SKIPPED', skipReason: 'Let go' });
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: done.id } }))
        .status,
    ).toBe('COMPLETED');
    expect(
      await prisma.notificationLog.count({
        where: { userId: user.id, readAt: null },
      }),
    ).toBe(0);
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      attempts,
    );
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(sessions);
    // Another owner cannot be restarted from here, and has nothing to restart.
    await expect(restart(other, at('2026-12-21'))).rejects.toThrow();
  });

  it('records time of every kind, and counts its day by the same rule (WI-157)', async () => {
    // The owner's decision 2 of 2026-12-07: Work, Gym and Personal are recorded time too.
    const third = { id: `st-${randomUUID()}`, timezone: 'America/Toronto' };
    await prisma.user.create({
      data: { id: third.id, email: `${third.id}@example.com`, name: 'Test' },
    });
    try {
      for (const [category, start, length] of [
        ['WORK', 0, 20],
        ['GYM', 60, 10],
      ] as const)
        await prisma.actualSession.create({
          data: {
            userId: third.id,
            category,
            startedAt: at('2026-12-07', start),
            endedAt: at('2026-12-07', start + length),
          },
        });
      const s = await streakFor(third, at('2026-12-08'));
      expect(s.thisWeek.minutes).toBe(30);
      expect(s.recordedByWeek).toEqual({ '2026-12-07': 30 });
      expect(s.counted).toEqual(['2026-12-07']);
    } finally {
      await prisma.user.delete({ where: { id: third.id } });
    }
  });

  it('counts DSA lessons only under "lessons done", while any item done counts the day (WI-155)', async () => {
    const dsa = await prisma.roadmap.create({
      data: { userId: other.id, title: 'DSA patterns', key: 'dsa-patterns' },
    });
    const own = await prisma.roadmap.create({
      data: { userId: other.id, title: 'My reading list' },
    });
    const topic = await prisma.dsaTopic.upsert({
      where: { name: 'WI-155 Arrays' },
      create: { name: 'WI-155 Arrays' },
      update: {},
    });
    const problem = await prisma.dsaProblem.create({
      data: {
        userId: other.id,
        title: 'Contains Duplicate',
        platform: 'LeetCode',
        problemUrl: 'https://example.com',
        difficulty: 'EASY',
        topicId: topic.id,
      },
    });
    const done = (
      roadmapId: string,
      title: string,
      extra: { practiceRole?: 'CONCEPT' | 'QUESTION'; dsaProblemId?: string },
    ) =>
      prisma.roadmapItem.create({
        data: {
          userId: other.id,
          roadmapId,
          section: 'S',
          title,
          status: 'DONE',
          completedAt: new Date('2027-01-05T15:00:00Z'),
          ...extra,
        },
      });
    await done(dsa.id, 'Arrays explained', { practiceRole: 'CONCEPT' });
    // The item that mirrors a problem, and another roadmap's item: not lessons.
    await done(dsa.id, '217. contains duplicate', {
      practiceRole: 'QUESTION',
      dsaProblemId: problem.id,
    });
    await done(own.id, 'A chapter', {});
    const s = await streakFor(other, at('2027-01-06'));
    expect(s.thisWeek.lessons).toBe(1);
    // The day still counts for the streak, from any item done.
    expect(s.week.find((d) => d.day === '2027-01-05')?.dot).toBe('counted');
    await prisma.dsaProblem.delete({ where: { id: problem.id } });
  });

  it('counts a routine’s day marked Done with no session, on the day it was done (WI-184)', async () => {
    // Its week goal is complete only once every day is, so Monday's Done counted for nothing
    // until Friday's: a routine done after its time, without a timer, left the day empty.
    const day = '2027-02-01';
    const plan = await prisma.dailyPlan.create({
      data: { userId: other.id, date: new Date(day) },
    });
    const block = await prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title: 'DSA practice',
        category: 'DSA',
        routineKey: 'routine-wi184',
        occurrenceDate: new Date(day),
        plannedStart: new Date(`${day}T12:30:00Z`),
        plannedEnd: new Date(`${day}T14:00:00Z`),
        status: 'PLANNED',
      },
    });
    const noon = new Date(`${day}T20:00:00Z`);
    expect((await streakFor(other, noon)).todayCounts).toBe(false);
    await prisma.timeBlock.update({
      where: { id: block.id },
      data: { status: 'COMPLETED', completedAt: new Date(`${day}T19:00:00Z`) },
    });
    expect((await streakFor(other, new Date(+noon + 1000))).todayCounts).toBe(
      true,
    );
    // The same row ticked a day later counts neither day (it would have brought the earlier
    // day back with no bridge, or counted the later one with no work on it).
    await prisma.timeBlock.update({
      where: { id: block.id },
      data: { completedAt: new Date('2027-02-02T19:00:00Z') },
    });
    const next = await streakFor(other, new Date('2027-02-02T20:00:00Z'));
    expect(next.todayCounts).toBe(false);
    expect(next.counted).not.toContain(day);
    // Days before the rule began are counted as they always were: no past run changes.
    const old = '2026-12-15';
    expect(old < ROUTINE_DAYS_FROM).toBe(true);
    const before = await prisma.dailyPlan.create({
      data: { userId: other.id, date: new Date(old) },
    });
    await prisma.timeBlock.create({
      data: {
        dailyPlanId: before.id,
        title: 'DSA practice',
        category: 'DSA',
        routineKey: 'routine-wi184',
        occurrenceDate: new Date(old),
        plannedStart: new Date(`${old}T12:30:00Z`),
        plannedEnd: new Date(`${old}T14:00:00Z`),
        status: 'COMPLETED',
        completedAt: new Date(`${old}T19:00:00Z`),
      },
    });
    expect(
      (await streakFor(other, new Date(`${old}T20:00:00Z`))).todayCounts,
    ).toBe(false);
    await prisma.dailyPlan.delete({ where: { id: before.id } });
    await prisma.dailyPlan.delete({ where: { id: plan.id } });
  });
});
