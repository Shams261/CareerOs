import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));
import {
  addOwnGoal,
  settleGoal,
  settleWeek,
} from '../src/features/week/service';
import { weekGoals } from '../src/features/week/page-data';
import { completeReview, saveReview } from '../src/features/review/service';
import {
  progressHistory,
  progressPage,
} from '../src/features/progress/page-data';
import { reviewWeekPage } from '../src/features/review/page-data';

/**
 * WI-157 (ADR-039): Progress closes the week, on PostgreSQL. Carry and Drop from the card touch
 * only the owner's rows, Close the week completes the review once, and the next week's goals
 * are the rows Goal lists.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Close the week on Progress (WI-157)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const owners: string[] = [];
  async function owner() {
    const u = { id: `cw-${randomUUID()}`, timezone: zone };
    owners.push(u.id);
    await prisma.user.create({
      data: { ...u, email: `${u.id}@example.com`, name: 'Test' },
    });
    return { ...u, practiceOn: true, jobsOn: true };
  }
  /** A wall time in Toronto in December (UTC-5). */
  const at = (day: string, time = '10:00') =>
    new Date(`${day}T${time}:00-05:00`);
  /** Week of 30 Nov – 6 Dec: six goals, four done; Sunday 6 Dec is its last day. */
  async function lastWeek(u: { id: string }) {
    const ids: string[] = [];
    for (let i = 0; i < 6; i++)
      ids.push(
        (
          await prisma.weekGoal.create({
            data: {
              userId: u.id,
              weekStart: new Date('2026-11-30'),
              title: `Goal ${i + 1}`,
              ordering: i,
              completedAt: i < 4 ? at('2026-12-02') : null,
            },
          })
        ).id,
      );
    return ids;
  }
  afterAll(async () => {
    for (const id of owners) await prisma.user.delete({ where: { id } });
    await prisma.$disconnect();
  });

  it('Carry and Drop from the card change only the owner’s own rows', async () => {
    const [a, b] = [await owner(), await owner()];
    const mine = await lastWeek(a);
    const theirs = await lastWeek(b);
    const before = await prisma.weekGoal.findMany({
      where: { userId: b.id },
      orderBy: { ordering: 'asc' },
    });
    const monday = at('2026-12-07', '09:00');
    // Another owner's goal is never found, for either decision.
    for (const decision of ['carry', 'drop'] as const)
      await expect(settleGoal(a, theirs[4], decision, monday)).rejects.toThrow(
        'Goal not found in your workspace.',
      );
    await settleGoal(a, mine[4], 'carry', monday);
    await settleGoal(a, mine[5], 'drop', monday);
    expect(
      await prisma.weekGoal.findMany({
        where: { userId: b.id },
        orderBy: { ordering: 'asc' },
      }),
    ).toEqual(before);
    // The carried goal is a new row of this week; the week that ended keeps its own count.
    expect(
      (await weekGoals(a, '2026-12-07', monday)).map((g) => [
        g.title,
        g.carried,
      ]),
    ).toEqual([['Goal 5', true]]);
    const card = await progressPage(a, monday);
    expect(card.close).toEqual({
      kind: 'close',
      week: '2026-11-30',
      next: '2026-12-07',
      evening: false,
    });
    expect(card.card!.goals.map((g) => [g.title, g.outcome]).slice(3)).toEqual([
      ['Goal 4', 'done'],
      ['Goal 5', 'carried'],
      ['Goal 6', 'dropped'],
    ]);
  });

  it('on the week’s own Sunday evening, Carry takes a goal to next week; before 17:00 it stays', async () => {
    const u = await owner();
    const ids = await lastWeek(u);
    await expect(
      settleGoal(u, ids[4], 'carry', at('2026-12-06', '16:30')),
    ).rejects.toThrow('This goal’s week is not over yet. It stays here.');
    const made = await settleGoal(
      u,
      ids[4],
      'carry',
      at('2026-12-06', '20:00'),
    );
    expect(made.weekStart?.toISOString().slice(0, 10)).toBe('2026-12-07');
    // Carry all does the same for what is left, and touches nothing done.
    expect(
      await settleWeek(u, '2026-11-30', 'carry', at('2026-12-06', '20:05')),
    ).toBe(1);
    expect(
      (await weekGoals(u, '2026-12-07', at('2026-12-06', '20:10'))).map(
        (g) => g.title,
      ),
    ).toEqual(['Goal 5', 'Goal 6']);
    expect(
      await prisma.weekGoal.count({
        where: { userId: u.id, completedAt: { not: null } },
      }),
    ).toBe(4);
  });

  it('Close the week completes the review once, keeps the other answers, and is the owner’s own', async () => {
    const [a, b] = [await owner(), await owner()];
    await lastWeek(a);
    // An answer written before WI-157, in a field the card does not ask.
    await prisma.weeklyReview.create({
      data: {
        userId: a.id,
        weekStart: new Date('2026-11-30'),
        lessons: 'Mornings work',
      },
    });
    const first = at('2026-12-07', '09:00');
    const closed = await saveReview(
      a,
      {
        weekStart: '2026-11-30',
        biggestWin: 'Four mornings',
        nextWeekChange: 'Start at eight',
        intent: 'complete',
      },
      first,
    );
    expect(closed).toMatchObject({
      completedAt: first,
      biggestWin: 'Four mornings',
      nextWeekChange: 'Start at eight',
      lessons: 'Mornings work',
      biggestBlocker: null,
    });
    // A second press, by either path, keeps the first completion.
    const again = await saveReview(
      a,
      { weekStart: '2026-11-30', intent: 'complete' },
      at('2026-12-07', '10:00'),
    );
    expect(again.completedAt).toEqual(first);
    expect(again.biggestWin).toBe('Four mornings');
    expect(
      (await completeReview(a, '2026-11-30', at('2026-12-08'))).completedAt,
    ).toEqual(first);
    expect(await prisma.weeklyReview.count({ where: { userId: a.id } })).toBe(
      1,
    );
    // The other owner's week is untouched and still open.
    expect(await prisma.weeklyReview.count({ where: { userId: b.id } })).toBe(
      0,
    );
    // Progress then leads to this week's goals while there are none, and once there are,
    // says the week was closed, on the Monday only.
    expect((await progressPage(a, first)).close).toEqual({
      kind: 'choose',
      week: '2026-12-07',
    });
    await addOwnGoal(a, { title: 'Ship it', weekStart: '2026-12-07' }, first);
    expect((await progressPage(a, first)).close).toEqual({
      kind: 'closed',
      week: '2026-11-30',
      done: 4,
      total: 6,
    });
    expect((await progressPage(a, at('2026-12-08'))).close).toBeNull();
    // The read-only review shows the week as it was.
    const read = await reviewWeekPage(
      a,
      { week: '2026-11-30' },
      at('2026-12-08'),
    );
    expect(read).toMatchObject({
      closedAt: first,
      closable: false,
      numbers: { done: 4, total: 6 },
    });
    expect(read.answers.map((x) => x.question)).toEqual([
      'What went well?',
      'What will you change?',
      'What did you learn?',
    ]);
  });

  it('the next week’s goals are the same rows Goal lists, seven at most', async () => {
    const u = await owner();
    await lastWeek(u);
    const sunday = at('2026-12-06', '20:00');
    // The card's add box sends a goal for next week, the same call Goal's add box makes.
    await addOwnGoal(
      u,
      { title: 'Read two chapters', weekStart: '2026-12-07' },
      sunday,
    );
    const v = await progressPage(u, sunday);
    expect(v.close).toMatchObject({
      kind: 'close',
      week: '2026-11-30',
      next: '2026-12-07',
      evening: true,
    });
    const goal = await weekGoals(u, '2026-12-07', sunday);
    expect(v.card!.next.map((g) => g.id)).toEqual(goal.map((g) => g.id));
    expect(v.card!.nextRoom).toBe(true);
    for (let i = 0; i < 6; i++)
      await addOwnGoal(
        u,
        { title: `More ${i}`, weekStart: '2026-12-07' },
        sunday,
      );
    expect((await progressPage(u, sunday)).card!.nextRoom).toBe(false);
    await expect(
      addOwnGoal(u, { title: 'An eighth', weekStart: '2026-12-07' }, sunday),
    ).rejects.toThrow('Keep it to 7 goals a week');
  });

  it('an earlier week is one row with its goals’ outcomes and its days counted', async () => {
    const u = await owner();
    const ids = await lastWeek(u);
    for (const day of ['2026-12-01', '2026-12-02'])
      await prisma.actualSession.create({
        data: {
          userId: u.id,
          category: 'WORK',
          startedAt: at(day),
          endedAt: at(day, '10:30'),
        },
      });
    const monday = at('2026-12-07', '09:00');
    await settleGoal(u, ids[4], 'carry', monday);
    await settleGoal(u, ids[5], 'drop', monday);
    const h = await progressHistory(u, monday);
    expect(h.rows.map((r) => r.line)).toEqual([
      '30 Nov – 6 Dec · 4 of 6 goals · 1 carried · 1 dropped · 2 of 7 days',
    ]);
    expect(h.rows[0].goals.at(-1)).toMatchObject({
      title: 'Goal 6',
      outcome: 'dropped',
    });
    expect(h.bests).toEqual([
      '2 days in a row',
      '2 days counted in one week',
      '4 goals done in one week',
    ]);
  });
});
