import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addLinkedGoal,
  addOwnGoal,
  removeWeekGoal,
  setWeekGoalDone,
  settleGoal,
  settleWeek,
} from '../src/features/week/service';
import { weekGoals, weekHistory } from '../src/features/week/page-data';
import { practiceDay } from '../src/features/dsa/page-data';
import { weekFact, weekLine } from '../src/features/week/domain';
import {
  addDayGoal,
  finishGoal,
  moveGoal,
  scheduleGoal,
  startGoal,
} from '../src/features/quicklog/goals';
import { quickAttempt, startTarget } from '../src/features/quicklog/service';
import { execute } from '../src/features/execution/service';
import { saveBlock } from '../src/features/schedule/editing';
import { saveProblem, saveTopic } from '../src/features/dsa/service';
import { applyItemOp } from '../src/features/roadmap/service';
import { weekReview } from '../src/features/review/service';
import {
  activeTarget,
  setActiveTarget,
  targets,
} from '../src/features/goals/service';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('this week’s goals (WI-152)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const mk = () => ({ id: `wg-${randomUUID()}`, timezone: 'America/Toronto' });
  const other = mk();
  // 10:00 in Toronto on Friday 4 December 2026; the week is Monday 30 November.
  const WEEK = '2026-11-30';
  const FRI = '2026-12-04';
  const at = (minutes: number, day = FRI) =>
    new Date(+new Date(`${day}T15:00:00Z`) + minutes * 60_000);
  const owners: string[] = [];
  async function owner() {
    const u = mk();
    owners.push(u.id);
    await prisma.user.create({
      data: { id: u.id, email: `${u.id}@example.com`, name: 'Test' },
    });
    return u;
  }
  const blocksOf = (userId: string) =>
    prisma.timeBlock.findMany({
      where: { dailyPlan: { userId } },
      orderBy: { plannedStart: 'asc' },
      include: { sessions: { orderBy: { startedAt: 'asc' } }, dailyPlan: true },
    });
  async function practice(u: { id: string; timezone: string }) {
    const topic = await saveTopic(u, {
      name: `Week goals ${randomUUID().slice(0, 8)}`,
      status: 'LEARNING',
      ordering: 0,
      current: false,
    });
    const problem = await saveProblem(u, {
      title: 'Two Sum',
      platform: 'LeetCode',
      problemUrl: '',
      difficulty: 'EASY',
      topicId: topic.id,
    });
    const roadmap = await prisma.roadmap.create({
      data: { userId: u.id, title: 'Backend engineering' },
    });
    const item = (title: string, dsaProblemId?: string) =>
      prisma.roadmapItem.create({
        data: {
          userId: u.id,
          roadmapId: roadmap.id,
          section: 'Week 1',
          title,
          dsaProblemId,
        },
      });
    return {
      problemId: problem.id,
      lessonId: (await item('HTTP semantics')).id,
      questionId: (await item('Two Sum (question)', problem.id)).id,
    };
  }

  beforeAll(async () => {
    owners.push(other.id);
    await prisma.user.create({
      data: { id: other.id, email: `${other.id}@example.com`, name: 'Other' },
    });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: owners } } });
    await prisma.$disconnect();
  });

  it('a student: one goal, no target, no roadmap; two done away from the timer, the rest tomorrow', async () => {
    const student = await owner();
    // "Finish five maths questions", entered on Today and started at once. Nothing else exists:
    // no Target, no roadmap, no routine, no kind.
    const made = await addDayGoal(
      student,
      {
        title: 'Finish five maths questions',
        target: '5',
        targetUnit: 'questions',
        durationMinutes: '25',
        listed: 'true',
        start: '1',
      },
      at(0),
    );
    expect(made.started).toBe(true);
    let blocks = await blocksOf(student.id);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      id: made.blockId,
      title: 'Finish five maths questions',
      // Never classified as DSA behind the owner's back.
      category: 'OTHER',
      status: 'IN_PROGRESS',
      weekGoalId: made.goalId,
    });
    expect(blocks[0].sessions).toHaveLength(1);
    expect(blocks[0].sessions[0].endedAt).toBeNull();

    // A double tap, a refresh or a second tab: the same occurrence and the same timer.
    const again = await startGoal(student, { goalId: made.goalId }, at(1));
    expect(again.blockId).toBe(made.blockId);
    blocks = await blocksOf(student.id);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].sessions).toHaveLength(1);

    let week = await weekGoals(student, WEEK, at(2));
    expect(week).toHaveLength(1);
    expect(week[0]).toMatchObject({
      title: 'Finish five maths questions',
      kind: 'own',
      source: 'Your own',
      listed: true,
      done: false,
      progress: { done: 0, target: 5, left: 5 },
      unit: 'questions',
    });
    expect(week[0].occurrences.map((o) => o.day)).toEqual([FRI]);
    expect(weekLine(weekFact(week, WEEK, FRI))).toBe(
      '0 of 1 goal · 3 days left',
    );

    // Two questions done on paper. The timer is stopped with it; today's work is recorded.
    const req = randomUUID();
    const two = await finishGoal(
      student,
      { goalId: made.goalId, requestId: req, count: '2' },
      at(20),
    );
    expect(two).toMatchObject({
      done: false,
      added: 2,
      progress: { done: 2, target: 5, left: 3 },
    });
    // The same press again writes nothing.
    expect(
      await finishGoal(
        student,
        { goalId: made.goalId, requestId: req, count: '2' },
        at(21),
      ),
    ).toMatchObject({ added: 0, progress: { done: 2, left: 3 } });
    blocks = await blocksOf(student.id);
    expect(blocks[0].status).toBe('COMPLETED');
    expect(blocks[0].sessions[0].endedAt).toEqual(at(20));
    expect(
      await prisma.weekGoalEntry.count({ where: { userId: student.id } }),
    ).toBe(1);

    // The remaining three move to tomorrow: today stays as recorded, the goal stays open.
    const moved = await moveGoal(
      student,
      { goalId: made.goalId, day: '2026-12-05' },
      at(25),
    );
    expect(moved).toMatchObject({ day: '2026-12-05', carried: false });
    week = await weekGoals(student, WEEK, at(26));
    expect(week[0]).toMatchObject({
      done: false,
      day: '2026-12-05',
      loggedToday: 2,
      progress: { done: 2, target: 5, left: 3 },
    });
    expect((await blocksOf(student.id))[0].status).toBe('COMPLETED');
    expect(weekLine(weekFact(week, WEEK, FRI))).toBe(
      '0 of 1 goal · 3 days left',
    );

    // Saturday: the three are done, with 20 minutes that ended at 09:40.
    const sat = at(0, '2026-12-05');
    const rest = await finishGoal(
      student,
      {
        goalId: made.goalId,
        requestId: randomUUID(),
        count: '3',
        minutes: '20',
        endLocal: '09:40',
      },
      sat,
    );
    expect(rest).toMatchObject({
      done: true,
      added: 3,
      progress: { done: 5, target: 5, left: 0 },
    });
    week = await weekGoals(student, WEEK, sat);
    expect(week[0]).toMatchObject({ done: true, loggedToday: 3 });
    expect(week[0].completedAt).toEqual(sat);
    expect(weekLine(weekFact(week, WEEK, '2026-12-05'))).toBe('1 of 1 goal');
    blocks = await blocksOf(student.id);
    expect(blocks).toHaveLength(2);
    // The logged time ended when the student said, not when it was typed in.
    expect(blocks[1]).toMatchObject({
      status: 'COMPLETED',
      weekGoalId: made.goalId,
    });
    expect(blocks[1].sessions[0].endedAt).toEqual(
      new Date('2026-12-05T14:40:00Z'),
    );
    // Friday's two and Saturday's three are separate records of the days they were done.
    expect(
      (
        await prisma.weekGoalEntry.findMany({
          where: { weekGoalId: made.goalId! },
          orderBy: { day: 'asc' },
        })
      ).map((e) => [e.day.toISOString().slice(0, 10), e.count]),
    ).toEqual([
      [FRI, 2],
      ['2026-12-05', 3],
    ]);
    // More than what is left is never logged, and a finished goal takes no more.
    await expect(
      finishGoal(
        student,
        { goalId: made.goalId, requestId: randomUUID(), count: '1' },
        sat,
      ),
    ).rejects.toThrow('already done');
  });

  it('a simple goal: a title, one tap to finish, no time and no number asked', async () => {
    const u = await owner();
    const made = await addDayGoal(
      u,
      { title: 'Practise English for 15 minutes', listed: 'true' },
      at(0),
    );
    expect(made.blockId).toBeUndefined();
    let [g] = await weekGoals(u, WEEK, at(1));
    // No time: it waits on its day, with no block and nothing on the calendar.
    expect(g).toMatchObject({
      day: FRI,
      category: null,
      progress: null,
      done: false,
    });
    expect(g.occurrences).toEqual([]);
    expect(await blocksOf(u.id)).toEqual([]);
    const done = await finishGoal(
      u,
      { goalId: made.goalId, requestId: randomUUID() },
      at(30),
    );
    expect(done).toMatchObject({ done: true, progress: null });
    [g] = await weekGoals(u, WEEK, at(31));
    expect(g.done).toBe(true);
    // No block was invented for work nobody timed.
    expect(await blocksOf(u.id)).toEqual([]);
    // With a time it gets its occurrence, and completing that occurrence completes the goal.
    const timed = await addDayGoal(
      u,
      {
        title: 'Read chapter 4',
        category: 'Reading',
        startLocal: '19:00',
        durationMinutes: '45',
        listed: 'true',
      },
      at(40),
    );
    const [block] = await blocksOf(u.id);
    expect(block).toMatchObject({
      id: timed.blockId,
      category: 'Reading',
      status: 'PLANNED',
      plannedStart: new Date('2026-12-05T00:00:00Z'),
      plannedEnd: new Date('2026-12-05T00:45:00Z'),
    });
    await execute(u, block.id, 'complete', '', at(600));
    expect(
      (await weekGoals(u, WEEK, at(601))).find((x) => x.id === timed.goalId),
    ).toMatchObject({ done: true, day: null });
    // Resetting that occurrence reopens the goal.
    await execute(u, block.id, 'reset', '', at(602));
    expect(
      (await weekGoals(u, WEEK, at(603))).find((x) => x.id === timed.goalId)
        ?.done,
    ).toBe(false);
  });

  it('keeps the week’s list to seven, and still takes a goal for the day', async () => {
    const u = await owner();
    for (let i = 1; i <= 7; i++)
      await addOwnGoal(u, { title: `Goal ${i}`, weekStart: WEEK }, at(0));
    await expect(
      addOwnGoal(u, { title: 'Eighth', weekStart: WEEK }, at(0)),
    ).rejects.toThrow('Keep it to 7 goals a week');
    // Daily planning still works: a goal for today only is not one of the seven.
    const extra = await addDayGoal(
      u,
      { title: 'Buy a notebook', listed: 'false' },
      at(0),
    );
    const week = await weekGoals(u, WEEK, at(1));
    expect(week).toHaveLength(8);
    expect(week.find((g) => g.id === extra.goalId)).toMatchObject({
      listed: false,
      day: FRI,
    });
    expect(weekFact(week, WEEK, FRI)).toMatchObject({ total: 7, done: 0 });
    // Another week has its own seven.
    await addOwnGoal(u, { title: 'Next week', weekStart: '2026-12-07' }, at(0));
    await expect(
      addOwnGoal(u, { title: 'x', weekStart: '2026-12-01' }, at(0)),
    ).rejects.toThrow('Monday');
    await expect(
      addOwnGoal(u, { title: 'x', weekStart: WEEK, day: '2026-12-07' }, at(0)),
    ).rejects.toThrow('day in that week');
  });

  it('fulfils a problem’s goal from the attempt, and tells Practise from Solve independently', async () => {
    const a = await owner();
    const b = await owner();
    const pa = await practice(a);
    const pb = await practice(b);
    const practise = await addLinkedGoal(
      a,
      { target: `problem:${pa.problemId}` },
      at(0),
    );
    const solve = await addLinkedGoal(
      b,
      { target: `problem:${pb.problemId}`, independent: 'true' },
      at(0),
    );
    expect((await weekGoals(a, WEEK, at(1)))[0]).toMatchObject({
      title: 'Practise Two Sum',
      kind: 'problem',
      source: 'Practice',
      target: `problem:${pa.problemId}`,
      done: false,
    });
    expect((await weekGoals(b, WEEK, at(1)))[0].title).toBe(
      'Solve Two Sum independently',
    );
    // The same problem is one goal a week, however it is named.
    await expect(
      addLinkedGoal(a, { target: `lesson:${pa.questionId}` }, at(1)),
    ).rejects.toThrow('already one of this week’s goals');
    // WI-158 (UX-7): the item's own button asks for an answer, not a refusal; nothing is added.
    const again = await addLinkedGoal(
      a,
      { target: `lesson:${pa.questionId}` },
      at(1),
      'answer',
    );
    expect(again).toMatchObject({ id: practise.id, already: true });
    expect(await weekGoals(a, WEEK, at(1))).toHaveLength(1);
    // Needed the solution: "Practise" is met, "Solve independently" is not.
    for (const [u, p] of [
      [a, pa],
      [b, pb],
    ] as const)
      await quickAttempt(
        u,
        { problemId: p.problemId, requestId: randomUUID(), result: 'NO' },
        at(30),
      );
    expect((await weekGoals(a, WEEK, at(31)))[0]).toMatchObject({ done: true });
    expect((await weekGoals(b, WEEK, at(31)))[0]).toMatchObject({
      done: false,
    });
    // With hints: still not independent.
    await quickAttempt(
      b,
      { problemId: pb.problemId, requestId: randomUUID(), result: 'PARTIAL' },
      at(40),
    );
    expect((await weekGoals(b, WEEK, at(41)))[0].done).toBe(false);
    // On the owner's own: fulfilled, at that moment.
    await quickAttempt(
      b,
      { problemId: pb.problemId, requestId: randomUUID(), result: 'YES' },
      at(50),
    );
    const done = (await weekGoals(b, WEEK, at(51)))[0];
    expect(done.done).toBe(true);
    expect(done.completedAt).toEqual(at(50));
    // The attempts are exactly what was recorded.
    expect(
      (
        await prisma.dsaAttempt.findMany({
          where: { userId: b.id },
          orderBy: { attemptedAt: 'asc' },
        })
      ).map((x) => x.solvedIndependently),
    ).toEqual(['NO', 'PARTIAL', 'YES']);
    // Neither goal can be ticked or removed by another owner; a linked one is not ticked at all.
    await expect(setWeekGoalDone(a, practise.id, false)).rejects.toThrow(
      'follows its problem or topic',
    );
    await expect(setWeekGoalDone(other, solve.id, true)).rejects.toThrow(
      'not found',
    );
  });

  it('counts a goal once however many days it is scheduled on, and starts it through one occurrence', async () => {
    const eng = await owner();
    const p = await practice(eng);
    const goal = await addLinkedGoal(
      eng,
      { target: `lesson:${p.lessonId}` },
      at(0),
    );
    // The lesson is scheduled on three days of the week.
    for (const day of ['2026-12-04', '2026-12-05', '2026-12-06'])
      await saveBlock(
        eng,
        {
          title: 'HTTP semantics',
          category: 'TECHNICAL',
          priority: 2,
          description: '',
          day,
          endDay: day,
          startLocal: '19:00',
          endLocal: '20:00',
          target: `lesson:${p.lessonId}`,
        },
        false,
      );
    let week = await weekGoals(eng, WEEK, at(1));
    expect(week).toHaveLength(1);
    expect(week[0].occurrences.map((o) => o.day)).toEqual([
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(weekFact(week, WEEK, FRI)).toMatchObject({ total: 1, done: 0 });
    // Start, from the goal or from the lesson's own page: today's scheduled occurrence is the
    // one that runs, and nothing new is planned.
    const first = await startGoal(eng, { goalId: goal.id }, at(2));
    const second = await startTarget(
      eng,
      { target: `lesson:${p.lessonId}`, minutes: 25 },
      at(3),
    );
    expect(second.blockId).toBe(first.blockId);
    const blocks = await blocksOf(eng.id);
    expect(blocks).toHaveLength(3);
    expect(blocks[0].id).toBe(first.blockId);
    expect(blocks.flatMap((b) => b.sessions)).toHaveLength(1);
    await execute(eng, first.blockId, 'complete', '', at(40));
    // A finished session is not a finished topic: the item's own mark fulfils the goal.
    expect((await weekGoals(eng, WEEK, at(41)))[0].done).toBe(false);
    await applyItemOp(eng, { id: p.lessonId, op: 'done' }, at(45));
    week = await weekGoals(eng, WEEK, at(46));
    expect(week[0]).toMatchObject({ done: true });
    expect(weekFact(week, WEEK, FRI)).toMatchObject({ total: 1, done: 1 });
    // Reopened later for revision: the week it was done in stays as recorded.
    await applyItemOp(
      eng,
      { id: p.lessonId, op: 'reopen' },
      at(60, '2026-12-09'),
    );
    const kept = (await weekGoals(eng, WEEK, at(61, '2026-12-09')))[0];
    expect(kept.done).toBe(true);
    expect(kept.completedAt).toEqual(at(45));
    // A topic already done is not added again until it is reopened; now it can be.
    await applyItemOp(
      eng,
      { id: p.lessonId, op: 'done' },
      at(62, '2026-12-09'),
    );
    await expect(
      addLinkedGoal(
        eng,
        { target: `lesson:${p.lessonId}` },
        at(63, '2026-12-09'),
      ),
    ).rejects.toThrow('already done');
  });

  it('carries or drops at the week’s end without changing the week that ended', async () => {
    const u = await owner();
    const counted = await addOwnGoal(
      u,
      { title: 'Finish five maths questions', target: 5, weekStart: WEEK },
      at(0),
    );
    const plain = await addOwnGoal(
      u,
      { title: 'Call the bank', weekStart: WEEK },
      at(0),
    );
    const finished = await addOwnGoal(
      u,
      { title: 'Done one', weekStart: WEEK },
      at(0),
    );
    await setWeekGoalDone(u, finished.id, true, at(5));
    await finishGoal(
      u,
      { goalId: counted.id, requestId: randomUUID(), count: '2' },
      at(10),
    );
    // Nothing is carried while its week is still on.
    await expect(settleGoal(u, counted.id, 'carry', at(20))).rejects.toThrow(
      'not over yet',
    );
    // Monday 7 December: one is carried, one is dropped.
    const mon = at(0, '2026-12-07');
    const carried = await settleGoal(u, counted.id, 'carry', mon);
    expect(carried).toMatchObject({
      title: 'Finish five maths questions',
      target: 5,
      startCount: 2,
      carriedFromId: counted.id,
    });
    // Asked again, the same row answers: nothing is carried twice.
    expect((await settleGoal(u, counted.id, 'carry', mon)).id).toBe(carried.id);
    expect(await settleWeek(u, WEEK, 'drop', mon)).toBe(1);
    const last = await weekGoals(u, WEEK, mon);
    // The week that ended reads as it ended: one done, 2 of 5 on the counted one.
    expect(last.map((g) => [g.title, g.done, !!g.settledAt])).toEqual([
      ['Finish five maths questions', false, true],
      ['Call the bank', false, true],
      ['Done one', true, false],
    ]);
    expect(last[0].progress).toEqual({ done: 2, target: 5, left: 3 });
    expect(weekFact(last, WEEK, '2026-12-07')).toMatchObject({
      total: 3,
      done: 1,
    });
    void plain;
    // This week continues from two.
    const now = await weekGoals(u, '2026-12-07', mon);
    expect(now).toHaveLength(1);
    expect(now[0]).toMatchObject({
      carried: true,
      done: false,
      progress: { done: 2, target: 5, left: 3 },
    });
    const end = await finishGoal(
      u,
      { goalId: carried.id, requestId: randomUUID(), count: '9' },
      mon,
    );
    // Asked for nine, three were left.
    expect(end).toMatchObject({ done: true, added: 3 });
    expect((await weekGoals(u, WEEK, mon))[0].progress?.done).toBe(2);
    // Sunday to Monday by Move is the same carry.
    const late = await addOwnGoal(
      u,
      { title: 'Late one', weekStart: '2026-12-07' },
      mon,
    );
    const sun = at(0, '2026-12-13');
    const next = await moveGoal(u, { goalId: late.id, day: '2026-12-14' }, sun);
    expect(next.carried).toBe(true);
    expect(
      (await weekGoals(u, '2026-12-14', sun)).map((g) => [g.title, g.day]),
    ).toEqual([['Late one', '2026-12-14']]);
    // Progress reads the earlier weeks as they were recorded: the carry changed neither.
    expect(await weekHistory(u, '2026-12-14')).toEqual([
      { weekStart: '2026-12-07', total: 2, done: 1, carried: 1 },
      { weekStart: WEEK, total: 3, done: 1, carried: 1 },
    ]);
    // Another owner's weeks are their own.
    expect(await weekHistory(other, '2026-12-14')).toEqual([]);
  });

  it('a past day takes a goal at the time it was for, and is never one of a week’s goals', async () => {
    const u = await owner();
    // The day's review and Log time need a past day's goal; it has to say when it was.
    await expect(
      addDayGoal(u, { title: 'Heaps reading', day: '2026-12-03' }, at(0)),
    ).rejects.toThrow('A past day needs the time the goal was for.');
    const made = await addDayGoal(
      u,
      {
        title: 'Heaps reading',
        day: '2026-12-03',
        startLocal: '09:00',
        durationMinutes: '25',
        listed: 'true',
      },
      at(0),
    );
    expect(made).toMatchObject({ goalId: null, started: false });
    const [block] = await blocksOf(u.id);
    expect(block).toMatchObject({
      id: made.blockId,
      title: 'Heaps reading',
      category: 'OTHER',
      weekGoalId: null,
    });
    expect(block.dailyPlan.date.toISOString().slice(0, 10)).toBe('2026-12-03');
    expect(await weekGoals(u, WEEK, at(0))).toEqual([]);
    // It cannot be started "now": a session belongs to today.
    await expect(
      addDayGoal(
        u,
        { title: 'Late', day: '2026-12-03', startLocal: '10:00', start: '1' },
        at(0),
      ),
    ).rejects.toThrow('only start now when it is for today');
  });

  it('gives Practice today’s work in order: what is running, what is planned, what has no time', async () => {
    const u = await owner();
    const p = await practice(u);
    // Nothing planned: nothing to offer from the day.
    expect(await practiceDay(u, at(0))).toEqual({ blocks: [], untimed: [] });
    // One of the week's goals for a problem, set for today with no time.
    const g = await addLinkedGoal(
      u,
      { target: `problem:${p.problemId}`, day: FRI },
      at(0),
    );
    expect((await practiceDay(u, at(0))).untimed).toEqual([
      { kind: 'problem', id: p.problemId, title: 'Two Sum' },
    ]);
    // Start gives it its place on today's list: it is on the list, not offered twice.
    const run = await startGoal(u, { goalId: g.id }, at(5));
    let day = await practiceDay(u, at(6));
    expect(day.untimed).toEqual([]);
    expect(day.blocks).toMatchObject([
      { kind: 'problem', id: p.problemId, blockId: run.blockId, running: true },
    ]);
    // Paused after twelve minutes: an unfinished session, with what it recorded.
    await execute(u, run.blockId, 'stop', undefined, at(17));
    day = await practiceDay(u, at(18));
    expect(day.blocks).toMatchObject([{ running: false, recorded: 12 }]);
    // A goal that names no problem or lesson is not Practice's to offer.
    await addDayGoal(u, { title: 'Practise English', day: FRI }, at(20));
    expect((await practiceDay(u, at(21))).untimed).toEqual([]);
    expect(await practiceDay(other, at(21))).toEqual({
      blocks: [],
      untimed: [],
    });
  });

  it('keeps recorded work and every owner’s goals to themselves', async () => {
    const u = await owner();
    const p = await practice(u);
    const mine = await addOwnGoal(
      u,
      { title: 'Mine', target: 3, weekStart: WEEK },
      at(0),
    );
    // Another owner's ids are not found, whatever is tried.
    for (const run of [
      () => startGoal(other, { goalId: mine.id }, at(1)),
      () =>
        finishGoal(
          other,
          { goalId: mine.id, requestId: randomUUID(), count: 1 },
          at(1),
        ),
      () => moveGoal(other, { goalId: mine.id, day: '2026-12-05' }, at(1)),
      () => removeWeekGoal(other, mine.id),
      () => settleGoal(other, mine.id, 'drop', at(1)),
      () => addLinkedGoal(other, { target: `problem:${p.problemId}` }, at(1)),
      () => addLinkedGoal(other, { target: `lesson:${p.lessonId}` }, at(1)),
    ])
      await expect(run()).rejects.toThrow(/not found in your workspace/);
    expect(await weekGoals(other, WEEK, at(2))).toEqual([]);
    // A goal with logged work is not removed: the week never loses what was recorded.
    await finishGoal(
      u,
      { goalId: mine.id, requestId: randomUUID(), count: 1 },
      at(3),
    );
    await expect(removeWeekGoal(u, mine.id)).rejects.toThrow('Work is logged');
    const spare = await addOwnGoal(
      u,
      { title: 'Spare', weekStart: WEEK },
      at(4),
    );
    expect((await removeWeekGoal(u, spare.id)).week).toBe(WEEK);
    // One more unit on a counted goal leaves a later time of today planned.
    const counted = await addOwnGoal(
      u,
      { title: 'Counted', target: 3, weekStart: WEEK },
      at(4),
    );
    await scheduleGoal(
      u,
      {
        goalId: counted.id,
        day: FRI,
        startLocal: '23:30',
        minutes: 15,
        allowOverlap: true,
      },
      at(4),
    );
    await finishGoal(
      u,
      { goalId: counted.id, requestId: randomUUID(), count: 1 },
      at(5),
    );
    expect(
      (
        await prisma.timeBlock.findFirstOrThrow({
          where: { weekGoalId: counted.id },
        })
      ).status,
    ).toBe('PLANNED');
    // A removed goal takes its planned time with it (2026-12-05: "Removed" left the goal on
    // its day and on Home as a row with no actions).
    const timed = await addOwnGoal(
      u,
      { title: 'Timed', weekStart: WEEK },
      at(4),
    );
    await scheduleGoal(
      u,
      {
        goalId: timed.id,
        day: FRI,
        startLocal: '23:00',
        minutes: 25,
        allowOverlap: true,
      },
      at(4),
    );
    const slot = await prisma.timeBlock.findFirstOrThrow({
      where: { weekGoalId: timed.id },
    });
    expect(slot.status).toBe('PLANNED');
    await removeWeekGoal(u, timed.id);
    expect(
      await prisma.timeBlock.findUniqueOrThrow({ where: { id: slot.id } }),
    ).toMatchObject({
      status: 'CANCELLED',
      skipReason: 'Deleted',
      weekGoalId: null,
    });
    // Work is never logged for a day that has not come.
    await expect(
      finishGoal(
        u,
        {
          goalId: mine.id,
          requestId: randomUUID(),
          count: 1,
          minutes: 30,
          endLocal: '23:30',
        },
        at(5),
      ),
    ).rejects.toThrow('later than now');
  });

  it('names one active Target for Today, Goal and Rumi: the owner’s choice, else the nearest to come', async () => {
    const u = await owner();
    // No Target at all: nothing leads, and a goal for the day is still added and started.
    expect((await targets(u, at(0))).lead).toBeNull();
    expect(await activeTarget(u, at(0))).toBeNull();
    const free = await addDayGoal(
      u,
      { title: 'Revise notes', start: '1' },
      at(0),
    );
    expect(free.started).toBe(true);
    const goal = (
      title: string,
      targetDate: string | null,
      status = 'ACTIVE',
    ) =>
      prisma.goal.create({
        data: {
          userId: u.id,
          title,
          category: 'Career',
          status: status as 'ACTIVE',
          targetDate: targetDate ? new Date(targetDate) : null,
        },
      });
    const passed = await goal('Finish the theory portion', '2026-11-15');
    const offer = await goal('Offer from a product company', '2026-12-31');
    const later = await goal('Move teams', '2027-06-30');
    const closed = await goal('Old one', '2026-12-10', 'ARCHIVED');
    // The nearest still to come, not the one whose date has passed.
    expect((await targets(u, at(1))).lead?.id).toBe(offer.id);
    expect(await activeTarget(u, at(1))).toEqual({
      title: 'Offer from a product company',
      targetDate: '2026-12-31',
      targetRole: null,
    });
    // The owner's choice wins, for Rumi as for the pages.
    await setActiveTarget(u, later.id);
    expect((await targets(u, at(2))).lead?.id).toBe(later.id);
    expect((await activeTarget(u, at(2)))?.title).toBe('Move teams');
    // Only an active Target of the owner's own can be chosen.
    await expect(setActiveTarget(u, closed.id)).rejects.toThrow(
      'active target',
    );
    await expect(setActiveTarget(other, later.id)).rejects.toThrow('not found');
    // Deleting the chosen one goes back to the rule; clearing the choice does too.
    await prisma.goal.delete({ where: { id: later.id } });
    expect((await targets(u, at(3))).lead?.id).toBe(offer.id);
    await setActiveTarget(u, passed.id);
    expect((await targets(u, at(4))).lead?.id).toBe(passed.id);
    await setActiveTarget(u, '');
    expect((await targets(u, at(5))).lead?.id).toBe(offer.id);
  });

  it('is the same list the Weekly Review shows: one source for goals and priorities', async () => {
    const u = await owner();
    await addOwnGoal(
      u,
      { title: 'From the Goal page', weekStart: WEEK },
      at(0),
    );
    // The review of the week before chose its priorities for this week: the same rows.
    const review = await weekReview(u, '2026-11-23', at(1));
    expect(review.priorities.map((p) => p.title)).toEqual([
      'From the Goal page',
    ]);
    expect(
      (await weekReview(u, WEEK, at(1))).commitments.map((p) => p.title),
    ).toEqual(['From the Goal page']);
    // A row an earlier release wrote through a review (no week of its own) is in the week
    // after that review's.
    const old = await prisma.weeklyReview.create({
      data: { userId: u.id, weekStart: new Date('2026-11-23') },
    });
    await prisma.weekGoal.create({
      data: {
        userId: u.id,
        reviewId: old.id,
        title: 'Written before WI-152',
        ordering: 1,
      },
    });
    expect((await weekGoals(u, WEEK, at(2))).map((g) => g.title)).toEqual([
      'From the Goal page',
      'Written before WI-152',
    ]);
  });
});
