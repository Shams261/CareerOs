import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addOwnGoal,
  ensureRoutineGoals,
  setBigThree,
} from '../src/features/week/service';
import { weekGoals } from '../src/features/week/page-data';
import { weekFact } from '../src/features/week/domain';
import { generatePlan } from '../src/features/schedule/service';
import { execute } from '../src/features/execution/service';
import {
  finishGoal,
  moveGoal,
  moveRoutineDay,
  scheduleGoal,
} from '../src/features/quicklog/goals';

/**
 * One kind of goal (WI-180, the owner's rules of 2026-12-15): a routine is one goal of its week
 * with its days linked, done once all of them are; Done opens on its own day, once its time is
 * over or work was recorded; a goal moves to a later day once a week.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('one kind of goal (WI-180, PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const WEEK = '2026-11-30';
  // Monday 30 November 2026, 08:00 in Toronto.
  const MON = new Date('2026-11-30T13:00:00Z');
  const owners: string[] = [];
  async function owner() {
    const u = { id: `one-${randomUUID()}`, timezone: zone };
    owners.push(u.id);
    await prisma.user.create({
      data: { id: u.id, email: `${u.id}@example.com`, name: 'Asha' },
    });
    return u;
  }
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: owners } } });
    await prisma.$disconnect();
  });
  async function routine(u: { id: string; timezone: string }) {
    const r = await prisma.routineBlock.create({
      data: {
        userId: u.id,
        weekdays: [1, 2, 3],
        title: 'DSA practice',
        category: 'DSA',
        startLocal: '07:30',
        endLocal: '09:00',
      },
    });
    for (const day of ['2026-11-30', '2026-12-01', '2026-12-02'])
      await generatePlan(u, day);
    return r;
  }

  it('makes a routine one goal of its week, done once all its days are', async () => {
    const u = await owner();
    const r = await routine(u);
    expect(await ensureRoutineGoals(u, WEEK, MON)).toBe(3);
    // Idempotent: nothing left to link.
    expect(await ensureRoutineGoals(u, WEEK, MON)).toBe(0);
    let week = await weekGoals(u, WEEK, MON);
    expect(week).toHaveLength(1);
    expect(week[0]).toMatchObject({
      title: 'DSA practice',
      routine: true,
      done: false,
    });
    expect(week[0].occurrences).toHaveLength(3);
    expect(weekFact(week, WEEK, '2026-11-30').total).toBe(1);
    // It can be one of the Big 3, like any goal.
    await setBigThree(u, week[0].id, true, MON);
    const days = await prisma.timeBlock.findMany({
      where: { routineKey: r.id },
      orderBy: { plannedStart: 'asc' },
    });
    // Each day after its time: the first two are not enough, the third finishes the goal.
    await execute(
      u,
      days[0].id,
      'complete',
      '',
      new Date('2026-11-30T15:00:00Z'),
    );
    await execute(
      u,
      days[1].id,
      'complete',
      '',
      new Date('2026-12-01T15:00:00Z'),
    );
    week = await weekGoals(u, WEEK, MON);
    expect(week[0].done).toBe(false);
    await execute(
      u,
      days[2].id,
      'complete',
      '',
      new Date('2026-12-02T15:00:00Z'),
    );
    week = await weekGoals(u, WEEK, MON);
    expect(week[0]).toMatchObject({ done: true, big: 1 });
    // A routine is done a day at a time, never as a whole.
    const other = await owner();
    await routine(other);
    await ensureRoutineGoals(other, WEEK, MON);
    const [g] = await weekGoals(other, WEEK, MON);
    await expect(
      finishGoal(other, { goalId: g.id, requestId: randomUUID() }, MON),
    ).rejects.toThrow('A routine is done a day at a time');
  });

  it('opens Done on its own day, once its time is over or work was recorded', async () => {
    const u = await owner();
    const r = await routine(u);
    await ensureRoutineGoals(u, WEEK, MON);
    const [mon, tue] = await prisma.timeBlock.findMany({
      where: { routineKey: r.id },
      orderBy: { plannedStart: 'asc' },
    });
    // Monday at 08:00, inside 07:30–09:00 with nothing recorded: not yet.
    await expect(execute(u, mon.id, 'complete', '', MON)).rejects.toThrow(
      'Done opens at 9:00 AM, or once you start it.',
    );
    // Tuesday's day on Monday: never.
    await expect(
      execute(u, tue.id, 'complete', '', new Date('2026-11-30T20:00:00Z')),
    ).rejects.toThrow('It is for Tue 1 Dec');
    // Started and worked on, it is done before its end.
    await execute(u, mon.id, 'start', '', MON);
    await execute(u, mon.id, 'complete', '', new Date(+MON + 20 * 60_000));
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: mon.id } }))
        .status,
    ).toBe('COMPLETED');
    // An own goal for a later day is not done today either.
    const later = await addOwnGoal(
      u,
      { title: 'Read chapter 4', weekStart: WEEK, day: '2026-12-03' },
      MON,
    );
    await expect(
      finishGoal(u, { goalId: later.id, requestId: randomUUID() }, MON),
    ).rejects.toThrow('It is for Thu 3 Dec');
  });

  it('moves a goal to a later day once a week, and says so', async () => {
    const u = await owner();
    const g = await addOwnGoal(
      u,
      { title: 'System design', weekStart: WEEK, day: '2026-11-30' },
      MON,
    );
    await scheduleGoal(
      u,
      {
        goalId: g.id,
        day: '2026-11-30',
        startLocal: '18:00',
        allowOverlap: true,
      },
      MON,
    );
    await moveGoal(u, { goalId: g.id, day: '2026-12-02' }, MON);
    const [moved] = await weekGoals(u, WEEK, MON);
    expect(moved.movedFrom).toBe('2026-11-30');
    await expect(
      moveGoal(
        u,
        { goalId: g.id, day: '2026-12-04' },
        new Date('2026-12-02T13:00:00Z'),
      ),
    ).rejects.toThrow('moved once already this week');
    // A routine's day moves once too, through its own Move.
    const v = await owner();
    const r = await routine(v);
    await ensureRoutineGoals(v, WEEK, MON);
    const [, tue, wed] = await prisma.timeBlock.findMany({
      where: { routineKey: r.id },
      orderBy: { plannedStart: 'asc' },
    });
    await moveRoutineDay(v, { blockId: tue.id, day: '2026-12-04' }, MON);
    await expect(
      moveRoutineDay(v, { blockId: wed.id, day: '2026-12-05' }, MON),
    ).rejects.toThrow('moved once already this week');
  });

  it('never makes a week that ended into goals, and a routine whose days are all done is done', async () => {
    const u = await owner();
    const r = await routine(u);
    // Viewed a week later, the routine's rows stay rows: the past week is never rewritten.
    expect(
      await ensureRoutineGoals(u, WEEK, new Date('2026-12-08T13:00:00Z')),
    ).toBe(0);
    // Its days done before they were linked: linking finds it done.
    await prisma.timeBlock.updateMany({
      where: { routineKey: r.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date('2026-12-02T15:00:00Z'),
      },
    });
    await ensureRoutineGoals(u, WEEK, MON);
    const [g] = await weekGoals(u, WEEK, MON);
    expect(g).toMatchObject({ routine: true, done: true });
  });

  it('reopens a routine goal when one of its days is reset, on a later day too (WI-181)', async () => {
    const u = await owner();
    const r = await routine(u);
    // Every day marked done on Monday (before WI-180 a later day took Done), then linked.
    await prisma.timeBlock.updateMany({
      where: { routineKey: r.id },
      data: { status: 'COMPLETED', completedAt: MON },
    });
    await ensureRoutineGoals(u, WEEK, MON);
    expect((await weekGoals(u, WEEK, MON))[0].done).toBe(true);
    const wed = await prisma.timeBlock.findFirstOrThrow({
      where: { routineKey: r.id, occurrenceDate: new Date('2026-12-02') },
    });
    // On Tuesday, Wednesday's day is set back to Not done: the goal opens again.
    const tue = new Date('2026-12-01T15:00:00Z');
    await execute(u, wed.id, 'reset', '', tue);
    expect((await weekGoals(u, WEEK, tue))[0].done).toBe(false);
  });
});
