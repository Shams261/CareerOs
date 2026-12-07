import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
// Every model the services reach through `db()` is noted, so a test can say a read never ran.
const { client, reached } = vi.hoisted(() => ({
  client: { value: null as unknown },
  reached: new Set<string>(),
}));
vi.mock('@/server/db', () => ({
  db: () =>
    new Proxy(client.value as object, {
      get(target, name) {
        reached.add(String(name));
        const value = Reflect.get(target, name);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }),
}));
import {
  addOwnGoal,
  removeWeekGoal,
  setWeekGoalDone,
  settleGoal,
} from '../src/features/week/service';
import { weekGoals, weekHistory } from '../src/features/week/page-data';
import { finishGoal } from '../src/features/quicklog/goals';
import { execute } from '../src/features/execution/service';
import { deleteBlock } from '../src/features/deletes/service';
import { saveBlock } from '../src/features/schedule/editing';
import {
  bridgeStreak,
  readStreak,
  streakFor,
} from '../src/features/streak/service';
import { restart } from '../src/features/streak/restart';
import { lookBack, seasonFor } from '../src/features/look-back/service';
import {
  plannedDays,
  prepareNextWeek,
  reviewHistory,
  weekReview,
} from '../src/features/review/service';
import {
  progressHistory,
  progressPage,
} from '../src/features/progress/page-data';
import { forgetAll } from '../src/server/memo';

/**
 * WI-156: the Progress and Weekly review bugs of the review of 2026-12-07, each reproduced on
 * PostgreSQL. The probes P1, P1b, P2 and P3 are the architect's (output/review-5/arch); they
 * passed against the bugs and now hold the fixes.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Progress and the Weekly review (WI-156)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const owners: string[] = [];
  async function owner(flags: { practiceOn?: boolean; jobsOn?: boolean } = {}) {
    const u = { id: `pb-${randomUUID()}`, timezone: zone };
    owners.push(u.id);
    await prisma.user.create({
      data: { ...u, email: `${u.id}@example.com`, name: 'Test', ...flags },
    });
    return {
      ...u,
      practiceOn: flags.practiceOn ?? true,
      jobsOn: flags.jobsOn ?? true,
    };
  }
  /** 10:00 in Toronto (UTC-5 in December) on a day, plus minutes. */
  const at = (day: string, min = 0) =>
    new Date(+new Date(`${day}T15:00:00Z`) + min * 60_000);
  const session = (u: { id: string }, day: string, len: number) =>
    prisma.actualSession.create({
      data: {
        userId: u.id,
        category: 'DSA',
        startedAt: at(day),
        endedAt: at(day, len),
      },
    });
  afterAll(async () => {
    for (const id of owners) await prisma.user.delete({ where: { id } });
    await prisma.$disconnect();
  });

  it('B, P1: a goal finished on an earlier day is never removed; the run and the week stay', async () => {
    const u = await owner();
    // Mon 7 to Sat 12 December: 30 minutes a day, except Wed 9, which counts only because
    // a goal of the owner's own was finished that day.
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11'])
      await session(u, d, 30);
    await session(u, '2026-12-12', 30);
    const g = await addOwnGoal(
      u,
      { title: 'Apply to two roles', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    await setWeekGoalDone(u, g.id, true, at('2026-12-09'));
    const before = await streakFor(u, at('2026-12-12', 60));
    expect(before.current).toBe(6);
    await expect(removeWeekGoal(u, g.id, at('2026-12-12'))).rejects.toThrow(
      'A finished goal can’t be removed.',
    );
    // Not even on the day it was finished.
    await expect(removeWeekGoal(u, g.id, at('2026-12-09', 60))).rejects.toThrow(
      'can’t be removed',
    );
    const after = await streakFor(u, at('2026-12-12', 60));
    expect(after.current).toBe(6);
    expect(after.week.find((d) => d.day === '2026-12-09')?.dot).toBe('counted');
    expect(await weekHistory(u, '2026-12-14')).toEqual([
      { weekStart: '2026-12-07', total: 1, done: 1, carried: 0 },
    ]);
    // A goal nobody finished is still removed as before.
    const open = await addOwnGoal(
      u,
      { title: 'Spare', weekStart: '2026-12-07' },
      at('2026-12-12'),
    );
    expect((await removeWeekGoal(u, open.id, at('2026-12-12'))).week).toBe(
      '2026-12-07',
    );
  });

  it('B, P1b: Not done only on the day the goal was finished, in the owner’s zone', async () => {
    const u = await owner();
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-10'])
      await session(u, d, 30);
    const g = await addOwnGoal(
      u,
      { title: 'Own', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    await setWeekGoalDone(u, g.id, true, at('2026-12-09'));
    const before = await streakFor(u, at('2026-12-10', 60));
    expect(before.current).toBe(4);
    // Sunday: refused, with the day it was finished, day first.
    await expect(
      setWeekGoalDone(u, g.id, false, at('2026-12-13')),
    ).rejects.toThrow('This goal was finished on Wed 9 Dec; it stays done.');
    // 23:30 the same Wednesday in Toronto is 04:30 UTC on Thursday: still that day.
    const late = new Date('2026-12-10T04:30:00Z');
    expect((await streakFor(u, at('2026-12-10', 60))).current).toBe(4);
    const undone = await setWeekGoalDone(u, g.id, false, late);
    expect(undone.completedAt).toBeNull();
    // Ticked again, it is a new finish on the day it is ticked.
    await setWeekGoalDone(u, g.id, true, at('2026-12-10'));
    await expect(
      setWeekGoalDone(u, g.id, false, at('2026-12-11')),
    ).rejects.toThrow('finished on Thu 10 Dec');
  });

  it('B: the Not done of a finishing time and its Delete keep a goal finished on an earlier day', async () => {
    const u = await owner();
    const made = await saveBlock(
      u,
      {
        title: 'Read chapter 4',
        category: 'Reading',
        priority: 2,
        description: '',
        day: '2026-12-08',
        startLocal: '19:00',
        endDay: '2026-12-08',
        endLocal: '19:45',
      },
      true,
    );
    const g = await addOwnGoal(
      u,
      { title: 'Read chapter 4', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    await prisma.timeBlock.update({
      where: { id: made.id },
      data: { weekGoalId: g.id },
    });
    await execute(u, made.id, 'complete', '', at('2026-12-08', 600));
    const done = await prisma.weekGoal.findUniqueOrThrow({
      where: { id: g.id },
    });
    expect(done.completedAt).not.toBeNull();
    // The next day Home's Not done on that time is refused, and nothing changes.
    await expect(
      execute(u, made.id, 'reset', '', at('2026-12-09')),
    ).rejects.toThrow('This goal was finished on Tue 8 Dec; it stays done.');
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: made.id } }))
        .status,
    ).toBe('COMPLETED');
    // A finished goal keeps its time (the owner's rule of 2026-12-07): Delete is refused, the
    // time and its recorded minutes stay, and Home and Goal keep telling the same story.
    const sessionsBefore = await prisma.actualSession.count({
      where: { taskId: made.id },
    });
    await expect(deleteBlock(u, made.id)).rejects.toThrow(
      'A finished goal keeps its time. It can’t be deleted.',
    );
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: made.id } }))
        .status,
    ).toBe('COMPLETED');
    expect(
      await prisma.actualSession.count({ where: { taskId: made.id } }),
    ).toBe(sessionsBefore);
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: g.id } }))
        .completedAt,
    ).toEqual(done.completedAt);
  });

  it('a goal that is not done can still be deleted with its time', async () => {
    const u = await owner();
    const made = await saveBlock(
      u,
      {
        title: 'Plan the talk',
        category: 'Work',
        priority: 2,
        description: '',
        day: '2026-12-08',
        startLocal: '10:00',
        endDay: '2026-12-08',
        endLocal: '10:30',
      },
      true,
    );
    await deleteBlock(u, made.id);
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: made.id } }))
        .status,
    ).toBe('CANCELLED');
  });

  it('D, P2: Done and Not done are refused on a week that ended and on a goal carried or dropped', async () => {
    const u = await owner();
    const old = await addOwnGoal(
      u,
      { title: 'Old', weekStart: '2026-11-30' },
      at('2026-11-30'),
    );
    const dropped = await addOwnGoal(
      u,
      { title: 'Old 2', weekStart: '2026-11-30' },
      at('2026-11-30'),
    );
    const counted = await addOwnGoal(
      u,
      { title: 'Five questions', target: 5, weekStart: '2026-11-30' },
      at('2026-11-30'),
    );
    await settleGoal(u, dropped.id, 'drop', at('2026-12-07'));
    const h0 = await weekHistory(u, '2026-12-07');
    expect(h0).toEqual([
      { weekStart: '2026-11-30', total: 3, done: 0, carried: 0 },
    ]);
    const thu = at('2026-12-10');
    await expect(setWeekGoalDone(u, old.id, true, thu)).rejects.toThrow(
      'That week is over. Carry the goal to this week to finish it there.',
    );
    for (const id of [dropped.id, old.id])
      await expect(
        finishGoal(u, { goalId: id, requestId: randomUUID() }, thu),
      ).rejects.toThrow(/week is over|carried or dropped/);
    await expect(
      finishGoal(
        u,
        { goalId: counted.id, requestId: randomUUID(), count: 1 },
        thu,
      ),
    ).rejects.toThrow('That week is over');
    expect(await weekHistory(u, '2026-12-07')).toEqual(h0);
    // Nothing counted for the streak either.
    expect((await streakFor(u, thu)).todayCounts).toBe(false);
    // A goal of this week carried or dropped keeps what it recorded too.
    const now = await addOwnGoal(
      u,
      { title: 'This week', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    await settleGoal(u, now.id, 'drop', at('2026-12-08'));
    await expect(setWeekGoalDone(u, now.id, true, thu)).rejects.toThrow(
      'This goal was carried or dropped; it stays as it was.',
    );
    // Completing a time of a week that ended records the time, never the goal.
    const made = await saveBlock(
      u,
      {
        title: 'Old',
        category: 'Reading',
        priority: 2,
        description: '',
        day: '2026-12-03',
        startLocal: '19:00',
        endDay: '2026-12-03',
        endLocal: '19:30',
      },
      true,
    );
    await prisma.timeBlock.update({
      where: { id: made.id },
      data: { weekGoalId: old.id },
    });
    await execute(u, made.id, 'complete', '', thu);
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: made.id } }))
        .status,
    ).toBe('COMPLETED');
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: old.id } }))
        .completedAt,
    ).toBeNull();
  });

  it('D: a time moved past Sunday finishes the goal it was carried to, not the week that ended', async () => {
    const u = await owner();
    const g = await addOwnGoal(
      u,
      { title: 'Write the essay', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    const made = await saveBlock(
      u,
      {
        title: 'Write the essay',
        category: 'Writing',
        priority: 2,
        description: '',
        day: '2026-12-15',
        startLocal: '19:00',
        endDay: '2026-12-15',
        endLocal: '19:30',
      },
      true,
    );
    await prisma.timeBlock.update({
      where: { id: made.id },
      data: { weekGoalId: g.id },
    });
    const carried = await settleGoal(u, g.id, 'carry', at('2026-12-14'));
    await execute(u, made.id, 'complete', '', at('2026-12-15', 600));
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: g.id } }))
        .completedAt,
    ).toBeNull();
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: carried.id } }))
        .completedAt,
    ).not.toBeNull();
  });

  it('H: a goal settled because its problem was already next week’s goal reads as carried', async () => {
    const u = await owner();
    const topic = await prisma.dsaTopic.upsert({
      where: { name: 'Arrays & Hashing' },
      create: { name: 'Arrays & Hashing' },
      update: {},
    });
    const problem = await prisma.dsaProblem.create({
      data: {
        userId: u.id,
        title: 'Two Sum',
        platform: 'LeetCode',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: 'EASY',
        topicId: topic.id,
      },
    });
    const old = await prisma.weekGoal.create({
      data: {
        userId: u.id,
        weekStart: new Date('2026-11-30'),
        title: 'Two Sum',
        dsaProblemId: problem.id,
        ordering: 0,
      },
    });
    await prisma.weekGoal.create({
      data: {
        userId: u.id,
        weekStart: new Date('2026-12-07'),
        title: 'Two Sum',
        dsaProblemId: problem.id,
        ordering: 0,
        createdAt: at('2026-12-07'),
      },
    });
    const kept = await settleGoal(u, old.id, 'carry', at('2026-12-07', 30));
    expect(kept.id).not.toBe(old.id);
    expect(await weekHistory(u, '2026-12-07')).toEqual([
      { weekStart: '2026-11-30', total: 1, done: 0, carried: 1 },
    ]);
  });

  it('L, P3: two bridges at once give one bridge and one refusal', async () => {
    const u = await owner();
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-10'])
      await session(u, d, 30);
    const now = at('2026-12-10', 60);
    const r = await Promise.allSettled([
      bridgeStreak(u, { reason: 'Sick' }, now),
      bridgeStreak(u, { reason: 'Travel' }, now),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = r.find(
      (x) => x.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(String(refused.reason)).toMatch('There is no gap to bring back.');
    expect(await prisma.streakRepair.count({ where: { userId: u.id } })).toBe(
      1,
    );
  });

  it('N: Restart checks the gap from the records under the lock, never a snapshot', async () => {
    const u = await owner();
    await session(u, '2026-12-01', 30);
    const now = at('2026-12-10');
    const was = process.env.SNAPSHOT_CACHE;
    process.env.SNAPSHOT_CACHE = 'on';
    try {
      // A snapshot taken while the owner had been away nine days.
      expect((await streakFor(u, now)).idleDays).toBe(9);
      // Work recorded since, by a path that drops no snapshot.
      await session(u, '2026-12-10', 30);
      expect((await streakFor(u, now)).idleDays).toBe(9);
      await expect(restart(u, at('2026-12-10', 60))).rejects.toThrow(
        'a gap of a week or more',
      );
    } finally {
      forgetAll();
      if (was === undefined) delete process.env.SNAPSHOT_CACHE;
      else process.env.SNAPSHOT_CACHE = was;
    }
    expect((await readStreak(u, at('2026-12-10', 60))).idleDays).toBe(0);
  });

  it('H: a running session is told on the open day, never counted', async () => {
    const u = await owner();
    await prisma.actualSession.create({
      data: { userId: u.id, category: 'DSA', startedAt: at('2026-12-10') },
    });
    const s = await readStreak(u, at('2026-12-10', 12));
    expect(s).toMatchObject({
      todayCounts: false,
      todayMinutes: 0,
      runningSince: at('2026-12-10'),
    });
    const v = await progressPage(
      { ...u, name: 'Test' } as never,
      at('2026-12-10', 12),
    );
    expect(v.openLine).toBe(
      'Today is open: 12 of 25 min with a session running, or one goal, problem or lesson done or logged.',
    );
  });

  it('K: a new workspace has no zero bests and no row of zeros', async () => {
    const u = await owner();
    const v = await progressPage(u as never, at('2026-12-07', -595));
    // WI-157: the week is one line, and an empty one says so.
    expect(v.recorded).toBe('Nothing recorded yet this week');
    expect(v.number.line).toBe('0 of 7 days counted');
    expect(v.headline).toBe('No streak yet');
    const none = await progressHistory(u as never, at('2026-12-07', -595));
    expect(none).toMatchObject({ rows: [], bests: [], since: null });
    await session(u, '2026-12-07', 30);
    const after = await progressPage(u as never, at('2026-12-07', 60));
    expect(after.recorded).toBe('30 min recorded');
    expect(after.number.line).toBe('1 of 7 days counted');
    // The bests show only once they are more than zero, with what they cover.
    const history = await progressHistory(u as never, at('2026-12-07', 60));
    expect(history).toMatchObject({
      since: '2026-12-07',
      bests: ['1 day in a row', '1 day counted in one week'],
    });
  });

  it('G: with Practice and Jobs off, the season has neither’s moments and runs neither’s reads', async () => {
    const u = await owner({ practiceOn: false, jobsOn: false });
    await session(u, '2026-12-01', 30);
    const topic = await prisma.dsaTopic.upsert({
      where: { name: 'Arrays & Hashing' },
      create: { name: 'Arrays & Hashing' },
      update: {},
    });
    const problem = await prisma.dsaProblem.create({
      data: {
        userId: u.id,
        title: 'Two Sum',
        platform: 'LeetCode',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: 'EASY',
        topicId: topic.id,
      },
    });
    await prisma.dsaAttempt.create({
      data: {
        userId: u.id,
        problemId: problem.id,
        requestId: randomUUID(),
        attemptedAt: at('2026-12-02'),
        confidenceAfter: 'GREEN',
        solvedIndependently: 'YES',
      },
    });
    const app = await prisma.jobApplication.create({
      data: { userId: u.id, company: 'Acme Payments', role: 'Engineer' },
    });
    await prisma.interviewRound.create({
      data: {
        userId: u.id,
        applicationId: app.id,
        title: 'Recruiter screen',
        type: 'RECRUITER',
        scheduledStart: at('2026-12-03'),
        timezone: zone,
      },
    });
    const curriculum = await prisma.roadmap.create({
      data: { userId: u.id, title: 'DSA', surface: 'PRACTICE' },
    });
    await prisma.roadmapItem.create({
      data: {
        userId: u.id,
        roadmapId: curriculum.id,
        section: 'Arrays',
        title: 'Arrays',
        status: 'DONE',
        completedAt: at('2026-12-04'),
      },
    });
    reached.clear();
    const season = (await seasonFor(u, at('2026-12-06')))!;
    expect(season.moments.map((m) => m.key)).toEqual(['first-session']);
    for (const model of ['dsaAttempt', 'interviewRound', 'jobActivity'])
      expect(reached.has(model), model).toBe(false);
    // Progress reads no month facts; Look back keeps them, without the areas that are off.
    expect(season).not.toHaveProperty('month');
    const page = (await lookBack(u, at('2026-12-06')))!;
    expect(page.moments.map((m) => m.key)).toEqual(['first-session']);
    expect(page.month.lines.some((l) => /practice|interview/.test(l))).toBe(
      false,
    );
    // Switched on, they come back.
    const on = { ...u, practiceOn: true, jobsOn: true };
    expect(
      (await seasonFor(on, at('2026-12-06')))!.moments.map((m) => m.key).sort(),
    ).toEqual(
      [
        'first-interview',
        'first-own-solve',
        'first-roadmap-done',
        'first-session',
      ].sort(),
    );
  });

  it('C: a review’s week and its goals agree, and "already planned" needs planned days', async () => {
    const u = await owner();
    // 23 – 29 Nov: five goals, three done; 30 Nov – 6 Dec: six goals, four done.
    for (const [week, total, done] of [
      ['2026-11-23', 5, 3],
      ['2026-11-30', 6, 4],
    ] as const)
      for (let i = 0; i < total; i++)
        await prisma.weekGoal.create({
          data: {
            userId: u.id,
            weekStart: new Date(week),
            title: `${week} ${i}`,
            ordering: i,
            completedAt: i < done ? at(week) : null,
          },
        });
    for (const week of ['2026-11-23', '2026-11-30'])
      await prisma.weeklyReview.create({
        data: {
          userId: u.id,
          weekStart: new Date(week),
          completedAt: at(week),
        },
      });
    const history = await reviewHistory(u.id);
    expect(
      history.map((h) => [h.weekStart.toISOString().slice(0, 10), h.goals]),
    ).toEqual([
      ['2026-11-30', { total: 6, done: 4 }],
      ['2026-11-23', { total: 5, done: 3 }],
    ]);
    // Monday 7 December, reviewing 30 Nov – 6 Dec: the card of the review before names
    // 23 – 29 Nov and counts that week's goals, as Progress does.
    const w = await weekReview(u, '2026-11-30', at('2026-12-07'), {
      step: 'plan',
      practice: true,
      jobs: true,
    });
    expect(w.lastReview).toMatchObject({ week: '2026-11-23' });
    expect(w.lastReview!.goals.filter((g) => g.completedAt)).toHaveLength(3);
    expect(w.lastReview!.goals).toHaveLength(5);
    expect(
      (await weekHistory(u, '2026-12-07')).find(
        (h) => h.weekStart === '2026-11-23',
      ),
    ).toMatchObject({ total: 5, done: 3 });
    // Nothing is planned for 7 – 13 Dec yet.
    expect(await plannedDays(u.id, '2026-12-07')).toBe(0);
  });

  it('J: the review reads only its step’s and its areas’ records', async () => {
    const u = await owner({ practiceOn: false, jobsOn: false });
    reached.clear();
    await weekReview(u, '2026-11-30', at('2026-12-06'), {
      step: 'week',
      practice: false,
      jobs: false,
    });
    expect([...reached].filter((m) => !m.startsWith('$')).sort()).toEqual([
      'actualSession',
      'dailyPlan',
      'weeklyReview',
    ]);
    reached.clear();
    await weekReview(u, '2026-11-30', at('2026-12-06'), {
      step: 'details',
      practice: false,
      jobs: false,
    });
    for (const model of [
      'dsaAttempt',
      'dsaProblem',
      'jobApplication',
      'interviewRound',
      'jobActivity',
    ])
      expect(reached.has(model), model).toBe(false);
  });

  it('M: Prepare next week takes next Monday only', async () => {
    const u = await owner();
    const sun = at('2026-12-06');
    for (const monday of ['2026-11-30', '2026-12-14', '2027-03-01'])
      await expect(prepareNextWeek(u, monday, sun)).rejects.toThrow(
        'Prepare is for next week only, the week from Mon 7 Dec.',
      );
    expect(await prepareNextWeek(u, '2026-12-07', sun)).toEqual({
      generated: 7,
      blocks: 0,
    });
    expect(await plannedDays(u.id, '2026-12-07')).toBe(7);
  });

  it('keeps this week’s goals readable for Progress', async () => {
    const u = await owner();
    await addOwnGoal(
      u,
      { title: 'Read', weekStart: '2026-12-07' },
      at('2026-12-07'),
    );
    expect(
      (await weekGoals(u, '2026-12-07', at('2026-12-07'))).map((g) => g.title),
    ).toEqual(['Read']);
  });
});
