import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
  addItems,
  applyItemOp,
  revisionDue,
  roadmapList,
  saveRoadmap,
  setItemRevisionStep,
  setRoadmapRevision,
} from '../src/features/roadmap/service';
import { startTarget } from '../src/features/quicklog/service';
import { addToWeekAction } from '../src/features/quicklog/actions';
import { itemWeekGoals } from '../src/features/roadmap/rows';
import { saveLearningReminder } from '../src/features/learning/service';
import { processNotifications } from '../src/features/notifications/service';
import { dayKey, weekdayDate } from '../src/lib/time';
import { weekDays } from '../src/lib/day';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';

/**
 * WI-159 against PostgreSQL: the switch that makes a roadmap revise (ADR-040), its owner-only
 * writes, Start on an item, and Add to this week with a day and a time.
 */
describe.skipIf(!url)('the Roadmap redesign (WI-159, PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `wi159-${randomUUID()}`, timezone: zone },
    other = { id: `wi159-${randomUUID()}`, timezone: zone };
  // Tuesday 1 Dec 2026, 12:00 in Toronto.
  const now = new Date('2026-12-01T17:00:00Z');
  const day = (d: string) => new Date(d);
  const row = (id: string) =>
    prisma.roadmapItem.findUniqueOrThrow({ where: { id } });
  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: {
          id: u.id,
          email: `${u.id}@example.com`,
          name: 'WI-159',
          timezone: zone,
        },
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });

  it('with revision off nothing is due anywhere; turned on, done items get a ladder from their day', async () => {
    const roadmap = await saveRoadmap(user, { title: 'Technical mastery' });
    expect(roadmap.revisionOn).toBe(false);
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Part one',
      lines: 'Event loop\nStreams\nWorkers',
    });
    const items = await prisma.roadmapItem.findMany({
      where: { roadmapId: roadmap.id },
      orderBy: { ordering: 'asc' },
    });
    const [loop, streams] = items;
    // Done with revision off: no ladder, no date.
    await applyItemOp(user, { id: loop.id, op: 'done' }, now);
    expect(await row(loop.id)).toMatchObject({
      status: 'DONE',
      revisionStartedOn: null,
      nextRevisionAt: null,
    });
    // An old schedule's date stored on a done item (before WI-159) is not due while off.
    await prisma.roadmapItem.update({
      where: { id: streams.id },
      data: {
        status: 'DONE',
        completedAt: new Date('2026-11-20T17:00:00Z'),
        nextRevisionAt: day('2026-11-27'),
      },
    });
    const later = new Date('2026-12-09T17:00:00Z');
    expect(
      (await revisionDue(user, later)).filter(
        (i) => i.roadmap.id === roadmap.id,
      ),
    ).toEqual([]);
    expect(
      (await roadmapList(user, later)).find((r) => r.id === roadmap.id)?.due,
    ).toBe(0);
    await saveLearningReminder(user, { enabled: true, preferredTime: '08:00' });
    await processNotifications(later);
    expect(
      await prisma.notificationLog.count({
        where: { userId: user.id, type: 'TECHNICAL_REVIEW' },
      }),
    ).toBe(0);

    // On: each done item gets a ladder from the day it was done; a step past is simply due.
    expect(
      await setRoadmapRevision(user, { id: roadmap.id, on: true }, later),
    ).toEqual({ on: true, started: 2 });
    expect(await row(loop.id)).toMatchObject({
      revisionStartedOn: day('2026-12-01'),
      revisionOutcomes: ['', '', ''],
      nextRevisionAt: day('2026-12-04'),
    });
    expect(await row(streams.id)).toMatchObject({
      revisionStartedOn: day('2026-11-20'),
      nextRevisionAt: day('2026-11-23'),
    });
    expect(
      (await revisionDue(user, later))
        .filter((i) => i.roadmap.id === roadmap.id)
        .map((i) => i.id),
    ).toEqual([streams.id, loop.id]);
    expect(
      (await roadmapList(user, later)).find((r) => r.id === roadmap.id)?.due,
    ).toBe(2);
    await processNotifications(later);
    expect(
      (
        await prisma.notificationLog.findMany({
          where: { userId: user.id, type: 'TECHNICAL_REVIEW' },
        })
      ).map((l) => l.body),
    ).toEqual(['2 items due for revision today.']);

    // Steps in any order, and back; the stored date follows the earliest open step.
    await setItemRevisionStep(user, { id: loop.id, step: 2, status: 'done' });
    await setItemRevisionStep(user, { id: loop.id, step: 1, status: 'done' });
    expect(await row(loop.id)).toMatchObject({
      revisionOutcomes: ['done', 'done', ''],
      nextRevisionAt: day('2026-12-15'),
    });
    await setItemRevisionStep(user, { id: loop.id, step: 2, status: 'open' });
    expect((await row(loop.id)).nextRevisionAt).toEqual(day('2026-12-08'));

    // Off again: nothing is written to the items, and nothing is due.
    expect(
      await setRoadmapRevision(user, { id: roadmap.id, on: false }, later),
    ).toEqual({ on: false, started: 0 });
    expect((await row(loop.id)).revisionStartedOn).toEqual(day('2026-12-01'));
    expect(
      (await revisionDue(user, later)).filter(
        (i) => i.roadmap.id === roadmap.id,
      ),
    ).toEqual([]);
    await expect(
      setItemRevisionStep(user, { id: loop.id, step: 3, status: 'done' }),
    ).rejects.toThrow('Revise items after Done');
    // The Edit form's switch is the same switch.
    await saveRoadmap(user, {
      id: roadmap.id,
      title: 'Technical mastery',
      revisionOn: true,
    });
    expect(
      (await prisma.roadmap.findUniqueOrThrow({ where: { id: roadmap.id } }))
        .revisionOn,
    ).toBe(true);
  });

  it('turns revision on and sets a step for the owner only', async () => {
    const roadmap = await saveRoadmap(user, {
      title: 'Mine',
      revisionOn: true,
    });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'S',
      lines: 'Caching',
    });
    const [item] = await prisma.roadmapItem.findMany({
      where: { roadmapId: roadmap.id },
    });
    await applyItemOp(user, { id: item.id, op: 'done' }, now);
    await expect(
      setRoadmapRevision(other, { id: roadmap.id, on: false }),
    ).rejects.toThrow('no longer exists');
    await expect(
      setItemRevisionStep(other, { id: item.id, step: 1, status: 'done' }),
    ).rejects.toThrow('no longer exists');
    await expect(
      saveRoadmap(other, { id: roadmap.id, title: 'Taken', revisionOn: false }),
    ).rejects.toThrow('no longer exists');
    expect(
      await prisma.roadmap.findUniqueOrThrow({ where: { id: roadmap.id } }),
    ).toMatchObject({ title: 'Mine', revisionOn: true });
    expect((await row(item.id)).revisionOutcomes).toEqual(['', '', '']);
  });

  it('Start on an item makes its goal and the session together, one running at a time', async () => {
    const roadmap = await saveRoadmap(user, { title: 'Backend engineering' });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Week 1',
      lines: 'PSE-03 · Read a failing test\nIdempotency',
    });
    const [first, second] = await prisma.roadmapItem.findMany({
      where: { roadmapId: roadmap.id },
      orderBy: { ordering: 'asc' },
    });
    const at = new Date('2026-12-02T15:00:00Z');
    const run = await startTarget(
      user,
      { target: `lesson:${first.id}`, minutes: '45' },
      at,
    );
    expect(run.minutes).toBe(45);
    const block = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: run.blockId },
      include: { sessions: true },
    });
    // The goal is named as the screen names the item (X), and is the item's.
    expect(block).toMatchObject({
      roadmapItemId: first.id,
      title: 'Read a failing test',
      category: 'TECHNICAL',
    });
    expect(block.sessions.filter((s) => !s.endedAt)).toHaveLength(1);
    // Pressed again: the same session, nothing new.
    expect(
      (await startTarget(user, { target: `lesson:${first.id}` }, at)).blockId,
    ).toBe(run.blockId);
    // Another item while one runs: refused, one running session per owner.
    await expect(
      startTarget(user, { target: `lesson:${second.id}` }, at),
    ).rejects.toThrow();
    expect(
      await prisma.actualSession.count({
        where: { userId: user.id, endedAt: null },
      }),
    ).toBe(1);
    // Starting marks nothing: Done stays the owner's press.
    expect((await row(first.id)).status).toBe('NOT_STARTED');
    await prisma.actualSession.updateMany({
      where: { userId: user.id, endedAt: null },
      data: { endedAt: new Date(+at + 30 * 60000) },
    });
  });

  it('Add to this week takes a day and a time, says a second press plainly, and the row says so', async () => {
    signedIn.id = user.id;
    const today = dayKey(new Date(), zone);
    const sunday = weekDays(today)[6];
    const roadmap = await saveRoadmap(user, { title: 'System design' });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Part one',
      lines: 'Consistent hashing\nRate limiter\nQueues',
    });
    const [hashing, limiter, queues] = await prisma.roadmapItem.findMany({
      where: { roadmapId: roadmap.id },
      orderBy: { ordering: 'asc' },
    });
    const form = (fields: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(fields)) f.set(k, v);
      return f;
    };
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${hashing.id}`, day: '', startLocal: '' }),
      ),
    ).toMatchObject({ ok: true, message: 'Added to this week.' });
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${limiter.id}`, day: sunday, startLocal: '' }),
      ),
    ).toMatchObject({
      ok: true,
      message: `Added to this week, on ${weekdayDate(sunday)}.`,
    });
    expect(
      await addToWeekAction(
        { message: '' },
        form({
          target: `lesson:${queues.id}`,
          day: sunday,
          startLocal: '23:00',
          minutes: '45',
        }),
      ),
    ).toMatchObject({
      ok: true,
      message: `Added to this week, on ${weekdayDate(sunday)} at 11:00 PM.`,
    });
    // The timed one is the goal's occurrence on that day, of that length: a block that names
    // the item (ADR-036), and the goal keeps its day.
    const goal = await prisma.weekGoal.findFirstOrThrow({
      where: { userId: user.id, roadmapItemId: queues.id },
    });
    expect(goal.day).toEqual(new Date(sunday));
    const blocks = await prisma.timeBlock.findMany({
      where: { roadmapItemId: queues.id, dailyPlan: { userId: user.id } },
      include: { dailyPlan: true },
    });
    expect(blocks).toHaveLength(1);
    expect(blocks[0].dailyPlan.date).toEqual(new Date(sunday));
    expect(+blocks[0].plannedEnd - +blocks[0].plannedStart).toBe(45 * 60000);
    // A second press says so, and adds nothing.
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${hashing.id}`, day: '', startLocal: '' }),
      ),
    ).toMatchObject({ ok: true, message: 'Already in this week.' });
    expect(
      await prisma.weekGoal.count({
        where: { userId: user.id, roadmapItemId: hashing.id },
      }),
    ).toBe(1);
    // A time needs a day.
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${hashing.id}`, day: '', startLocal: '18:00' }),
      ),
    ).toMatchObject({ message: 'Choose a day for that time.' });
    // The row's words.
    const sun = new Date(`${sunday}T12:00:00Z`).toLocaleDateString('en-GB', {
      weekday: 'short',
      timeZone: 'UTC',
    });
    const week = await itemWeekGoals(user, [hashing.id, limiter.id, queues.id]);
    expect([...week.entries()].sort()).toEqual(
      [
        // WI-167 (T1-13): the words lost their tick.
        [hashing.id, { label: 'This week' }],
        [limiter.id, { label: `This week · ${sun}` }],
        [queues.id, { label: `This week · ${sun}` }],
      ].sort(),
    );
    // A full week (seven listed): without a day it is refused; with a day the goal is that
    // day's alone, as on Goal's add box.
    const monday = weekDays(today)[0];
    const listed = await prisma.weekGoal.count({
      where: { userId: user.id, weekStart: new Date(monday), listed: true },
    });
    await prisma.weekGoal.createMany({
      data: Array.from({ length: 7 - listed }, (_, i) => ({
        userId: user.id,
        weekStart: new Date(monday),
        title: `Own goal ${i}`,
        ordering: 10 + i,
      })),
    });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Part one',
      lines: 'Sharding',
    });
    const sharding = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: roadmap.id, title: 'Sharding' },
    });
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${sharding.id}`, day: '', startLocal: '' }),
      ),
    ).toEqual({ message: 'Keep it to 7 goals a week; remove one first.' });
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${sharding.id}`, day: sunday, startLocal: '' }),
      ),
    ).toMatchObject({ ok: true });
    expect(
      await prisma.weekGoal.findFirstOrThrow({
        where: { userId: user.id, roadmapItemId: sharding.id },
      }),
    ).toMatchObject({ listed: false, day: new Date(sunday) });
    // Another owner's item is never theirs to add.
    signedIn.id = other.id;
    expect(
      await addToWeekAction(
        { message: '' },
        form({ target: `lesson:${hashing.id}`, day: '', startLocal: '' }),
      ),
    ).toEqual({ message: 'Lesson not found in your workspace.' });
    expect(
      await prisma.weekGoal.count({
        where: { userId: other.id, roadmapItemId: hashing.id },
      }),
    ).toBe(0);
  });
});
