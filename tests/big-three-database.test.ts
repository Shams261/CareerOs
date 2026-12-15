import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addBigThree,
  addOwnGoal,
  setBigThree,
  setWeekGoalDone,
  settleGoal,
} from '../src/features/week/service';
import { ticketBook, weekGoals } from '../src/features/week/page-data';
import { bigThree, ticketFor } from '../src/features/week/domain';

/**
 * The week's Big 3 (WI-179, the owner's ask of 2026-12-14): up to three of a week's goals are
 * starred, a fourth is refused in words, a place is kept when another leaves, another owner's
 * goal is never theirs, a week that ended keeps its Big 3, and finishing one gives a ticket
 * read from the records.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('the week’s Big 3 (WI-179, PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const WEEK = '2026-11-30';
  // 10:00 in Toronto on Friday 4 December 2026.
  const now = new Date('2026-12-04T15:00:00Z');
  const owners: string[] = [];
  async function owner() {
    const u = { id: `big-${randomUUID()}`, timezone: zone };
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

  it('stars three, refuses a fourth in words, and keeps a place when another leaves', async () => {
    const u = await owner();
    const goals = [];
    for (const t of ['System Design', 'DSA', 'Apply to 5 jobs', 'Gym'])
      goals.push(await addOwnGoal(u, { title: t, weekStart: WEEK }, now));
    for (const g of goals.slice(0, 3)) await setBigThree(u, g.id, true, now);
    await expect(setBigThree(u, goals[3].id, true, now)).rejects.toThrow(
      'This week’s Big 3 are chosen. Take one off first.',
    );
    // Starring one twice changes nothing.
    await setBigThree(u, goals[0].id, true, now);
    let week = await weekGoals(u, WEEK, now);
    expect(bigThree(week).map((g) => [g.title, g.big])).toEqual([
      ['System Design', 1],
      ['DSA', 2],
      ['Apply to 5 jobs', 3],
    ]);
    // DSA leaves; Gym takes its place, the others keep theirs.
    await setBigThree(u, goals[1].id, false, now);
    await setBigThree(u, goals[3].id, true, now);
    week = await weekGoals(u, WEEK, now);
    expect(bigThree(week).map((g) => [g.title, g.big])).toEqual([
      ['System Design', 1],
      ['Gym', 2],
      ['Apply to 5 jobs', 3],
    ]);
  });

  it('gives a ticket for a Big 3 just finished, and the week’s ticket for the last of three', async () => {
    const u = await owner();
    const ids: string[] = [];
    for (const t of ['A', 'B', 'C']) {
      const g = await addOwnGoal(u, { title: t, weekStart: WEEK }, now);
      await setBigThree(u, g.id, true, now);
      ids.push(g.id);
    }
    expect(ticketFor(await weekGoals(u, WEEK, now), now, zone)).toBeNull();
    await setWeekGoalDone(u, ids[0], true, now);
    expect(ticketFor(await weekGoals(u, WEEK, now), now, zone)).toEqual({
      goalId: ids[0],
      title: 'A',
      day: 'Fri 4 Dec',
      done: 1,
      of: 3,
      week: false,
    });
    // Later visits no longer show it: a ticket is for the moment, the book keeps it.
    const later = new Date(+now + 10 * 60_000);
    expect(ticketFor(await weekGoals(u, WEEK, later), later, zone)).toBeNull();
    await setWeekGoalDone(u, ids[1], true, later);
    const last = new Date(+later + 60_000);
    await setWeekGoalDone(u, ids[2], true, last);
    expect(ticketFor(await weekGoals(u, WEEK, last), last, zone)).toMatchObject(
      { title: 'C', done: 3, of: 3, week: true },
    );
    const book = await ticketBook(u, WEEK);
    expect(book).toEqual([
      {
        week: WEEK,
        goals: [
          expect.objectContaining({ title: 'A' }),
          expect.objectContaining({ title: 'B' }),
          expect.objectContaining({ title: 'C' }),
        ],
      },
    ]);
    expect(book[0].goals.every((g) => g.completedAt)).toBe(true);
  });

  it('never stars another owner’s goal, and a week that ended keeps its Big 3', async () => {
    const a = await owner();
    const b = await owner();
    const theirs = await addOwnGoal(
      b,
      { title: 'Theirs', weekStart: WEEK },
      now,
    );
    await expect(setBigThree(a, theirs.id, true, now)).rejects.toThrow(
      'Goal not found',
    );
    const mine = await addOwnGoal(a, { title: 'Mine', weekStart: WEEK }, now);
    const nextWeek = new Date('2026-12-08T15:00:00Z');
    await expect(setBigThree(a, mine.id, true, nextWeek)).rejects.toThrow(
      'That week has ended',
    );
    // The database holds one goal a place a week, whatever writes it.
    const one = await addOwnGoal(a, { title: 'One', weekStart: WEEK }, now);
    await setBigThree(a, one.id, true, now);
    await expect(
      prisma.weekGoal.update({ where: { id: mine.id }, data: { bigRank: 1 } }),
    ).rejects.toThrow();
    await expect(
      prisma.weekGoal.update({ where: { id: mine.id }, data: { bigRank: 4 } }),
    ).rejects.toThrow();
  });

  it('gives a place back when its goal is dropped mid-week, keeps it at the week’s end, and never stars a settled goal', async () => {
    const u = await owner();
    const a = await addOwnGoal(
      u,
      { title: 'Dropped now', weekStart: WEEK },
      now,
    );
    const b = await addOwnGoal(
      u,
      { title: 'Dropped later', weekStart: WEEK },
      now,
    );
    await setBigThree(u, a.id, true, now);
    await setBigThree(u, b.id, true, now);
    // Dropped while the week runs: Done is refused on it now, so its place is given back.
    await settleGoal(u, a.id, 'drop', now);
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: a.id } }))
        .bigRank,
    ).toBeNull();
    await expect(setBigThree(u, a.id, true, now)).rejects.toThrow(
      'This goal was carried or dropped',
    );
    // Dropped once the week ended: the ticket book keeps what that week's Big 3 were.
    await settleGoal(u, b.id, 'drop', new Date('2026-12-08T15:00:00Z'));
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: b.id } }))
        .bigRank,
    ).toBe(2);
  });

  it('takes a goal typed into an empty place, and refuses a fourth (WI-181)', async () => {
    const u = await owner();
    const a = await addBigThree(
      u,
      { weekStart: WEEK, title: 'Ship the resume' },
      now,
    );
    expect(a).toMatchObject({
      title: 'Ship the resume',
      bigRank: 1,
      listed: true,
    });
    await addBigThree(u, { weekStart: WEEK, title: 'Two mocks' }, now);
    await addBigThree(u, { weekStart: WEEK, title: 'Apply to 5' }, now);
    await expect(
      addBigThree(u, { weekStart: WEEK, title: 'A fourth' }, now),
    ).rejects.toThrow('This week’s Big 3 are chosen');
    // The refused one was not added either: one transaction.
    expect(await weekGoals(u, WEEK, now)).toHaveLength(3);
  });
});
