import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/features/calendar/background', () => ({ syncSoon: vi.fn() }));
const { client, signedIn } = vi.hoisted(() => ({
  client: { value: null as unknown },
  signedIn: { id: '' },
}));
vi.mock('@/server/db', () => ({
  db: () => client.value,
  owner: async () =>
    (client.value as PrismaClient).user.findUniqueOrThrow({
      where: { id: signedIn.id },
    }),
}));
import {
  addLinkedGoal,
  addOwnGoal,
  removeWeekGoal,
  restoreRemovedGoal,
  settleGoal,
} from '../src/features/week/service';
import { settleAction, weekGoalAction } from '../src/features/week/actions';
import { weekGoals } from '../src/features/week/page-data';
import { untimedGoals } from '../src/features/week/day-goals';
import { weekBoard } from '../src/features/week/board';
import { addDayGoal, scheduleGoal } from '../src/features/quicklog/goals';
import {
  PreviewRequired,
  saveBlock,
  saveRoutine,
} from '../src/features/schedule/editing';
import { generatePlan } from '../src/features/schedule/service';
import { dayKey, hhmm, localInstant, weekdayDate } from '../src/lib/time';
import { shiftDay, weekDays, weekOf } from '../src/lib/day';

/**
 * WI-167, the rest of the final audit on the week, Home and Goal, against PostgreSQL: Home's
 * Move takes a goal's day with its time (T1-5), a settled goal is never settled the other way
 * (T1-6), Goal's Remove can be put back (T1-9), Move to says it moved (T1-15), the routine
 * preview speaks the app's words (T1-12), and a time is on one day on both pages after a
 * timezone change (T2-9).
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('the week, Home and Goal (WI-167)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const WEEK = '2026-12-07';
  const SAT = '2026-12-12';
  const SUN = '2026-12-13';
  const at = (day: string, time: string) => localInstant(day, time, zone);
  const owners: string[] = [];
  async function owner() {
    const u = { id: `w167-${randomUUID()}`, timezone: zone };
    owners.push(u.id);
    await prisma.user.create({
      data: {
        id: u.id,
        email: `${u.id}@example.com`,
        name: 'Test',
        timezone: zone,
      },
    });
    return u;
  }
  async function roadmapItem(userId: string, title: string) {
    const roadmap = await prisma.roadmap.create({
      data: { userId, title: 'Backend engineering' },
    });
    return prisma.roadmapItem.create({
      data: { userId, roadmapId: roadmap.id, section: 'Week 1', title },
    });
  }
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: owners } } });
    await prisma.$disconnect();
  });

  it('T1-5: Home’s Move takes a roadmap goal to the new day on Home and Goal alike', async () => {
    const u = await owner();
    const item = await roadmapItem(u.id, 'Business rules');
    const now = at(SAT, '08:00');
    // Roadmap > Add to this week, Saturday at 09:00: the goal is set for Saturday with a time.
    const goal = await addLinkedGoal(
      u,
      { target: `lesson:${item.id}`, day: SAT },
      now,
    );
    const { blockId } = await scheduleGoal(
      u,
      { goalId: goal.id, day: SAT, startLocal: '09:00', allowOverlap: true },
      now,
    );
    const block = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: blockId! },
    });
    // Home > Move > Day: the edit panel saves the time on Sunday.
    await saveBlock(
      u,
      {
        id: block.id,
        title: block.title,
        category: block.category,
        description: '',
        goalId: '',
        priority: block.priority,
        day: SUN,
        endDay: SUN,
        startLocal: '09:00',
        endLocal: '09:30',
      },
      true,
      block.updatedAt.toISOString(),
    );
    const week = await weekGoals(u, WEEK, now);
    expect(week.map((g) => [g.title, g.day])).toEqual([
      ['Business rules', SUN],
    ]);
    // Home on Saturday no longer lists it for any time today; Goal lists it on Sunday at 09:00.
    expect(untimedGoals(week, SAT, zone, true)).toEqual([]);
    const board = weekBoard({
      goals: week,
      blocks: [],
      days: weekDays(WEEK),
      today: SAT,
    });
    const sunday = board.groups.find((g) => g.day === SUN)!;
    expect(sunday.rows.map((r) => r.type === 'goal' && r.goal.title)).toEqual([
      'Business rules',
    ]);
    expect(hhmm(sunday.rows[0].at!, zone)).toBe('09:00');
  });

  it('T1-5: a goal with another time still on the old day keeps that day', async () => {
    const u = await owner();
    const now = at(SAT, '07:00');
    const g = await addOwnGoal(
      u,
      { title: 'Two runs', weekStart: WEEK, day: SAT },
      now,
    );
    const times: string[] = [];
    for (const start of ['08:00', '18:00'])
      times.push(
        (
          await scheduleGoal(
            u,
            { goalId: g.id, day: SAT, startLocal: start, allowOverlap: true },
            now,
          )
        ).blockId!,
      );
    const first = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: times[0] },
    });
    await saveBlock(
      u,
      {
        id: first.id,
        title: first.title,
        category: first.category,
        description: '',
        goalId: '',
        priority: first.priority,
        day: SUN,
        endDay: SUN,
        startLocal: '08:00',
        endLocal: '08:30',
      },
      true,
      first.updatedAt.toISOString(),
    );
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: g.id } })).day,
    ).toEqual(new Date(SAT));
  });

  it('T1-6: once carried or dropped, the other answer from a stale tab is refused in words', async () => {
    const u = await owner();
    const make = (title: string) =>
      addOwnGoal(
        u,
        { title, weekStart: '2026-11-30' },
        at('2026-12-01', '09:00'),
      );
    const doc = await make('Write the design doc');
    const run = await make('Run 3 times');
    const mon = at(WEEK, '09:00');
    // Carry, then Drop from the old tab: refused, still carried, nothing else changed.
    const carried = await settleGoal(u, doc.id, 'carry', mon);
    const before = await prisma.weekGoal.findMany({
      where: { userId: u.id },
      orderBy: { createdAt: 'asc' },
    });
    await expect(
      settleGoal(u, doc.id, 'drop', at(WEEK, '09:05')),
    ).rejects.toThrow('Already carried to this week, so it is not dropped.');
    // Drop, then Carry from the old tab: refused, nothing carried.
    await settleGoal(u, run.id, 'drop', mon);
    await expect(
      settleGoal(u, run.id, 'carry', at(WEEK, '09:05')),
    ).rejects.toThrow('Already dropped, so it is not carried.');
    const after = await prisma.weekGoal.findMany({
      where: { userId: u.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(after.filter((g) => g.title === 'Run 3 times')).toHaveLength(1);
    expect(after.find((g) => g.id === doc.id)?.settledAt?.toISOString()).toBe(
      before.find((g) => g.id === doc.id)?.settledAt?.toISOString(),
    );
    // The same answer again is told so and changes nothing.
    const again = await settleGoal(u, doc.id, 'carry', at(WEEK, '09:10'));
    expect(again).toMatchObject({ id: carried.id, already: true });
    expect(
      await settleGoal(u, run.id, 'drop', at(WEEK, '09:10')),
    ).toMatchObject({ id: run.id, already: true });
    expect(await prisma.weekGoal.count({ where: { userId: u.id } })).toBe(
      after.length,
    );
  });

  it('T1-6: a goal settled because its topic was already next week’s reads as carried', async () => {
    const u = await owner();
    const item = await roadmapItem(u.id, 'State transitions');
    const old = await addLinkedGoal(
      u,
      { target: `lesson:${item.id}`, weekStart: '2026-11-30' },
      at('2026-12-01', '09:00'),
    );
    const next = await addLinkedGoal(
      u,
      { target: `lesson:${item.id}`, weekStart: WEEK },
      at(WEEK, '08:00'),
    );
    // Written before the carry, as it would be on the owner's clock.
    await prisma.weekGoal.update({
      where: { id: next.id },
      data: { createdAt: at(WEEK, '08:00') },
    });
    expect((await settleGoal(u, old.id, 'carry', at(WEEK, '09:00'))).id).toBe(
      next.id,
    );
    await expect(
      settleGoal(u, old.id, 'drop', at(WEEK, '09:05')),
    ).rejects.toThrow('Already carried to this week');
  });

  it('T1-6: the Carry and Drop buttons say what already happened', async () => {
    const u = await owner();
    signedIn.id = u.id;
    const thisWeek = weekOf(dayKey(new Date(), zone));
    const last = shiftDay(thisWeek, -7);
    const g = await addOwnGoal(
      u,
      { title: 'Old goal', weekStart: last },
      at(last, '09:00'),
    );
    const carry = form({ id: g.id, decision: 'carry' });
    const drop = form({ id: g.id, decision: 'drop' });
    expect((await settleAction({ message: '' }, carry)).message).toMatch(
      /^Carried to (this|next) week\.$/,
    );
    expect((await settleAction({ message: '' }, carry)).message).toMatch(
      /^Already carried to (this|next) week\.$/,
    );
    const refused = await settleAction({ message: '' }, drop);
    expect(refused.ok).not.toBe(true);
    expect(refused.message).toMatch(/^Already carried to (this|next) week/);
  });

  it('T1-9: Remove on Goal hands back what its Undo puts back, exactly and once', async () => {
    const u = await owner();
    const other = await owner();
    const now = at(SAT, '07:00');
    await addOwnGoal(u, { title: 'First', weekStart: WEEK }, now);
    const g = await addOwnGoal(
      u,
      {
        title: 'Remove me',
        weekStart: WEEK,
        day: SAT,
        durationMinutes: '45',
        target: '3',
        targetUnit: 'pages',
      },
      now,
    );
    await addOwnGoal(u, { title: 'Last', weekStart: WEEK }, now);
    const { blockId } = await scheduleGoal(
      u,
      { goalId: g.id, day: SAT, startLocal: '10:00', allowOverlap: true },
      now,
    );
    const removed = await removeWeekGoal(u, g.id, now);
    expect(removed.undo).toMatchObject({
      id: g.id,
      weekStart: WEEK,
      day: SAT,
      ordering: 1,
      blockIds: [blockId],
    });
    expect(await prisma.weekGoal.count({ where: { id: g.id } })).toBe(0);
    // A payload from the browser brings back only the owner's own: another owner's Undo with
    // this goal's id, once the goal is back, is refused.
    expect(await restoreRemovedGoal(u, removed.undo)).toBe('Goal restored.');
    await expect(restoreRemovedGoal(other, removed.undo)).rejects.toThrow(
      'Nothing to undo.',
    );
    // A second Undo changes nothing.
    expect(await restoreRemovedGoal(u, removed.undo)).toBe('Goal restored.');
    const back = await prisma.weekGoal.findUniqueOrThrow({
      where: { id: g.id },
    });
    expect(back).toMatchObject({
      title: 'Remove me',
      day: new Date(SAT),
      durationMinutes: 45,
      target: 3,
      targetUnit: 'pages',
      listed: true,
      ordering: 1,
    });
    expect(
      (await weekGoals(u, WEEK, now)).map((w) => [
        w.title,
        w.occurrences.length,
      ]),
    ).toEqual([
      ['First', 0],
      ['Remove me', 1],
      ['Last', 0],
    ]);
    expect(
      await prisma.timeBlock.findUniqueOrThrow({ where: { id: blockId! } }),
    ).toMatchObject({ status: 'PLANNED', skipReason: null, weekGoalId: g.id });
  });

  it('T1-9: a roadmap goal comes back linked, and not when its item is gone or not the owner’s', async () => {
    const u = await owner();
    const other = await owner();
    const now = at(SAT, '07:00');
    const item = await roadmapItem(u.id, 'HTTP semantics');
    const theirs = await roadmapItem(other.id, 'Not mine');
    const g = await addLinkedGoal(u, { target: `lesson:${item.id}` }, now);
    const removed = await removeWeekGoal(u, g.id, now);
    // Pointed at another owner's item, the payload restores nothing.
    await expect(
      restoreRemovedGoal(u, {
        ...removed.undo,
        id: undefined,
        roadmapItemId: theirs.id,
      }),
    ).rejects.toThrow('What this goal was for is gone');
    expect(await restoreRemovedGoal(u, removed.undo)).toBe('Goal restored.');
    expect(
      (await weekGoals(u, WEEK, now)).map((w) => [w.title, w.target]),
    ).toEqual([['HTTP semantics', `lesson:${item.id}`]]);
  });

  it('T1-15: Move to on Goal says it moved, with the day', async () => {
    const u = await owner();
    signedIn.id = u.id;
    const today = dayKey(new Date(), zone);
    const week = weekOf(today);
    const sunday = shiftDay(week, 6);
    const g = await addOwnGoal(u, { title: 'Read', weekStart: week });
    const answer = await weekGoalAction(
      { message: '' },
      form({ id: g.id, op: 'day', day: sunday }),
    );
    expect(answer).toMatchObject({
      ok: true,
      message: `Moved to ${weekdayDate(sunday)}.`,
    });
  });

  it('T1-12: the routine preview names the day as the app does, in plain words', async () => {
    const u = await owner();
    const r = await prisma.routineBlock.create({
      data: {
        userId: u.id,
        weekdays: [6],
        title: 'Night read',
        category: 'Reading',
        startLocal: '20:00',
        endLocal: '20:30',
      },
    });
    await generatePlan(u, '2026-09-26');
    let preview: PreviewRequired | undefined;
    try {
      await saveRoutine(
        u,
        {
          ...r,
          goalId: '',
          description: '',
          startLocal: '21:00',
          endLocal: '21:30',
        },
        { sync: true, version: r.updatedAt.toISOString() },
        new Date('2026-09-20T12:00Z'),
      );
    } catch (error) {
      if (error instanceof PreviewRequired) preview = error;
      else throw error;
    }
    expect(preview?.lines).toEqual([
      'Sat 26 Sep: Night read moves to 9:00 PM–9:30 PM',
    ]);
  });

  it('T2-9: after a timezone change a goal near midnight is on one day on Home and Goal', async () => {
    const u = await owner();
    const FRI = '2026-12-11';
    const made = await addDayGoal(
      u,
      {
        title: 'System design reading',
        day: FRI,
        startLocal: '22:55',
        durationMinutes: '30',
        allowOverlap: 'on',
      },
      at(FRI, '20:00'),
    );
    expect(made.blockId).toBeTruthy();
    // The owner moves to Kolkata: 22:55 in Toronto is 09:25 on Saturday there.
    const kolkata = { ...u, timezone: 'Asia/Kolkata' };
    await prisma.user.update({
      where: { id: u.id },
      data: { timezone: 'Asia/Kolkata' },
    });
    const now = localInstant(SAT, '12:00', 'Asia/Kolkata');
    const week = await weekGoals(kolkata, WEEK, now);
    expect(week[0].occurrences.map((o) => o.day)).toEqual([FRI]);
    // Goal does not list it under today; Home lists it on Friday, where its plan is.
    const board = weekBoard({
      goals: week,
      blocks: [],
      days: weekDays(WEEK),
      today: SAT,
    });
    expect(
      board.groups
        .find((g) => g.kind === 'today')!
        .rows.some((r) => r.type === 'goal'),
    ).toBe(false);
    const plan = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: made.blockId! },
      include: { dailyPlan: true },
    });
    expect(plan.dailyPlan.date).toEqual(new Date(FRI));
  });

  it('T1-9: Goal’s Remove answers with a sealed Undo that puts the goal back once', async () => {
    const u = await owner();
    signedIn.id = u.id;
    const today = dayKey(new Date(), zone);
    const g = await addOwnGoal(u, {
      title: 'Bring me back',
      weekStart: weekOf(today),
    });
    const answer = await weekGoalAction(
      { message: '' },
      form({ id: g.id, op: 'remove' }),
    );
    expect(answer.undo).toMatchObject({ kind: 'restore-week-goal' });
    expect(answer.undo?.seal).toBeTruthy();
    const { undoAction } = await import('../src/features/undo/actions');
    const undo = answer.undo!;
    // The payload as the browser sends it back: plain JSON.
    const payload = JSON.parse(JSON.stringify(undo.payload));
    expect(await undoAction(undo.kind, payload, undo.seal)).toMatchObject({
      ok: true,
    });
    expect(
      await prisma.weekGoal.findUnique({ where: { id: g.id } }),
    ).toMatchObject({ title: 'Bring me back' });
    expect(await undoAction(undo.kind, payload, undo.seal)).toMatchObject({
      ok: false,
    });
  });
});
