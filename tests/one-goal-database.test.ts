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
  removeWeekGoal,
  setBigThree,
} from '../src/features/week/service';
import { weekGoals } from '../src/features/week/page-data';
import { weekFact } from '../src/features/week/domain';
import { generatePlan } from '../src/features/schedule/service';
import { deleteRoutine, overlapNote } from '../src/features/schedule/editing';
import { EXTRA_WORK, isExtraWork } from '../src/features/schedule/row';
import { logWork } from '../src/features/quicklog/service';
import { saveHorizonGoal } from '../src/features/roadmap/service';
import {
  adjustLength,
  execute,
  logSession,
} from '../src/features/execution/service';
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

  it('opens Done on its own day once its time is over, and adjusts a goal’s time (WI-182)', async () => {
    const u = await owner();
    const r = await routine(u);
    await ensureRoutineGoals(u, WEEK, MON);
    const [mon, tue] = await prisma.timeBlock.findMany({
      where: { routineKey: r.id },
      orderBy: { plannedStart: 'asc' },
    });
    // Monday at 08:00, inside 07:30–09:00 with nothing recorded: not yet.
    await expect(execute(u, mon.id, 'complete', '', MON)).rejects.toThrow(
      'Done opens at 9:00 AM, when its time is over. Finishing early? Adjust its time.',
    );
    // Tuesday's day on Monday: never.
    await expect(
      execute(u, tue.id, 'complete', '', new Date('2026-11-30T20:00:00Z')),
    ).rejects.toThrow('It is for Tue 1 Dec');
    // Started and running, it is still not done before its end (WI-182, the owner's rule of
    // 2026-12-16: Start then Done finished a ninety-minute goal in seconds).
    await execute(u, mon.id, 'start', '', MON);
    const soon = new Date(+MON + 20 * 60_000);
    const timer =
      'Done opens when its timer ends. Stopping here? Adjust its time.';
    await expect(execute(u, mon.id, 'complete', '', soon)).rejects.toThrow(
      timer,
    );
    // Once started, only its timer opens Done: its planned end passing does not (after a
    // pause most of the work could be undone).
    await expect(
      execute(u, mon.id, 'complete', '', new Date('2026-11-30T14:10:00Z')),
    ).rejects.toThrow(timer);
    // Its time adjusted: never under what is recorded; to fifty minutes it is still running;
    // to the twenty worked, the change is noted on the session and Done opens.
    await expect(
      adjustLength(u, { id: mon.id, minutes: 10 }, soon),
    ).rejects.toThrow('20 min are already recorded');
    await adjustLength(u, { id: mon.id, minutes: 50 }, soon);
    await expect(execute(u, mon.id, 'complete', '', soon)).rejects.toThrow(
      timer,
    );
    await adjustLength(u, { id: mon.id, minutes: 20 }, soon);
    const session = await prisma.actualSession.findFirstOrThrow({
      where: { taskId: mon.id },
    });
    expect(session.notes).toBe('Time: 1h 30m → 50 min\nTime: 50 min → 20 min');
    await execute(u, mon.id, 'complete', '', soon);
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: mon.id } }))
        .status,
    ).toBe('COMPLETED');
    // A goal started before its planned time is done when its whole length is worked, not at
    // its planned end (WI-182 review): Wednesday's 07:30–09:00, worked 05:00–06:30.
    const [, , wed] = await prisma.timeBlock.findMany({
      where: { routineKey: r.id },
      orderBy: { plannedStart: 'asc' },
    });
    const early = new Date('2026-12-02T10:00:00Z');
    await execute(u, wed.id, 'start', '', early);
    await expect(
      execute(u, wed.id, 'complete', '', new Date(+early + 60 * 60_000)),
    ).rejects.toThrow('Done opens when its timer ends');
    await execute(u, wed.id, 'complete', '', new Date(+early + 90 * 60_000));
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: wed.id } }))
        .status,
    ).toBe('COMPLETED');
    // Longer works too, on a goal still open; another owner's goal is not found.
    await adjustLength(u, { id: tue.id, minutes: 120 }, soon);
    expect(
      +(await prisma.timeBlock.findUniqueOrThrow({ where: { id: tue.id } }))
        .plannedEnd,
    ).toBe(+tue.plannedStart + 120 * 60_000);
    const stranger = await owner();
    await expect(
      adjustLength(stranger, { id: tue.id, minutes: 30 }, soon),
    ).rejects.toThrow();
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

  it('closes the ways round Done that the walk-through found (WI-182)', async () => {
    const u = await owner();
    // An own goal with a time later today.
    const g = await addOwnGoal(
      u,
      { title: 'Late goal', weekStart: WEEK, day: '2026-11-30' },
      MON,
    );
    await scheduleGoal(
      u,
      {
        goalId: g.id,
        day: '2026-11-30',
        startLocal: '22:00',
        allowOverlap: true,
      },
      MON,
    );
    const [late] = await prisma.timeBlock.findMany({
      where: { weekGoalId: g.id },
    });
    // In session, it is not removed: Pause comes first, as for Move.
    await execute(u, late.id, 'start', '', MON);
    await expect(removeWeekGoal(u, g.id, MON)).rejects.toThrow(
      'Pause the running session before removing the goal.',
    );
    await execute(u, late.id, 'stop', '', new Date(+MON + 60_000));
    // Let go for today, its goal is still not ticked: it is started again or moved.
    await execute(u, late.id, 'skip', 'Let go', new Date(+MON + 120_000));
    await expect(
      finishGoal(
        u,
        { goalId: g.id, requestId: randomUUID() },
        new Date(+MON + 180_000),
      ),
    ).rejects.toThrow('Its time today was let go.');
    // A goal with a time on a later day moves from that day (it used to say Moved and stay).
    const fri = await addOwnGoal(
      u,
      { title: 'Friday goal', weekStart: WEEK },
      MON,
    );
    await scheduleGoal(
      u,
      {
        goalId: fri.id,
        day: '2026-12-04',
        startLocal: '15:00',
        allowOverlap: true,
      },
      MON,
    );
    await moveGoal(
      u,
      { goalId: fri.id, day: '2026-12-05', from: '2026-12-04' },
      MON,
    );
    const [moved] = await prisma.timeBlock.findMany({
      where: { weekGoalId: fri.id },
      include: { dailyPlan: true },
    });
    expect(moved.dailyPlan.date.toISOString().slice(0, 10)).toBe('2026-12-05');
    // A deleted routine's goal of the week goes with its days.
    const v = await owner();
    const r = await routine(v);
    await ensureRoutineGoals(v, WEEK, MON);
    expect(await weekGoals(v, WEEK, MON)).toHaveLength(1);
    await deleteRoutine(v, r.id, new Date('2026-11-30T09:00:00Z'));
    expect(await weekGoals(v, WEEK, MON)).toHaveLength(0);
  });

  it('keeps logged extra work out of the day’s goals, refuses a past target date, and says what a time overlaps (WI-182)', async () => {
    const u = await owner();
    // Did something else: on the day, marked as extra, no goal of it.
    const logged = await logWork(
      u,
      { title: 'Side work', minutes: 15, requestId: randomUUID() },
      MON,
    );
    const block = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: logged.blockId },
    });
    expect(block.description).toBe(EXTRA_WORK);
    expect(isExtraWork(block)).toBe(true);
    // A long-term goal is aimed at a day still to come.
    await expect(
      saveHorizonGoal(
        u,
        { title: 'Old goal', category: 'Career', targetDate: '2020-01-01' },
        'long',
      ),
    ).rejects.toThrow('Choose a date from today on.');
    // A time laid over another says so.
    const a = await addOwnGoal(u, { title: 'First', weekStart: WEEK }, MON);
    const b = await addOwnGoal(u, { title: 'Second', weekStart: WEEK }, MON);
    await scheduleGoal(
      u,
      {
        goalId: a.id,
        day: '2026-12-01',
        startLocal: '10:00',
        allowOverlap: true,
      },
      MON,
    );
    const second = await scheduleGoal(
      u,
      {
        goalId: b.id,
        day: '2026-12-01',
        startLocal: '10:10',
        allowOverlap: true,
      },
      MON,
    );
    expect(await overlapNote(u.id, second.blockId, zone)).toBe(
      ' It overlaps First (10:00 AM).',
    );
    expect(await overlapNote(u.id, logged.blockId, zone)).toBe('');
  });

  it('opens Done when the time is adjusted to what was worked, and takes logged time with Done (WI-182 review)', async () => {
    const u = await owner();
    const TUE = new Date('2026-12-01T15:00:00Z'); // 10:00 in Toronto
    const g = await addOwnGoal(u, { title: 'Paused', weekStart: WEEK }, MON);
    const made = await scheduleGoal(
      u,
      { goalId: g.id, day: '2026-12-01', startLocal: '10:00' },
      MON,
    );
    // Paused at 20 min 30 s: twenty whole minutes are recorded, and a length of twenty is done.
    await execute(u, made.blockId!, 'start', '', TUE);
    const paused = new Date(+TUE + 20.5 * 60_000);
    await execute(u, made.blockId!, 'stop', '', paused);
    await expect(
      execute(u, made.blockId!, 'complete', '', paused),
    ).rejects.toThrow('Done opens when its timer ends');
    await expect(
      adjustLength(u, { id: made.blockId!, minutes: 19 }, paused),
    ).rejects.toThrow('20 min are already recorded');
    await adjustLength(u, { id: made.blockId!, minutes: 20 }, paused);
    await execute(u, made.blockId!, 'complete', '', paused);
    // Save time and mark done: an hour logged on a longer goal finishes it and keeps the hour.
    const h = await addOwnGoal(u, { title: 'Logged', weekStart: WEEK }, MON);
    const later = await scheduleGoal(
      u,
      { goalId: h.id, day: '2026-12-01', startLocal: '12:00', minutes: 90 },
      MON,
    );
    await logSession(
      u,
      {
        id: later.blockId!,
        day: '2026-12-01',
        startLocal: '12:00',
        endDay: '2026-12-01',
        endLocal: '13:00',
        done: '1',
      },
      new Date('2026-12-01T18:30:00Z'),
    );
    const block = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: later.blockId! },
      include: { sessions: true },
    });
    expect(block.status).toBe('COMPLETED');
    expect(block.sessions).toHaveLength(1);
  });
});
