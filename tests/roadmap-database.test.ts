import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  addItems,
  applyItemOp,
  chainDays,
  revisionDue,
  roadmapDetail,
  roadmapList,
  saveGoal,
  saveItem,
  saveRoadmap,
} from '../src/features/roadmap/service';
import { saveLearningReminder } from '../src/features/learning/service';
import { processNotifications } from '../src/features/notifications/service';
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('roadmap and goals persistence', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `roadmap-${randomUUID()}`, timezone: 'America/Toronto' },
    other = { id: `roadmap-${randomUUID()}`, timezone: 'America/Toronto' },
    now = new Date('2026-10-21T18:00:00Z'); // Wednesday 14:00 Toronto
  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: {
          id: u.id,
          email: `${u.id}@example.com`,
          name: 'Test',
          timezone: u.timezone,
        },
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });
  it('creates a goal, a roadmap and items from pasted lines, then tracks them', async () => {
    const goal = await saveGoal(user, {
      title: 'Offer from a product company',
      category: 'Career',
      targetDate: '2027-01-15',
    });
    const roadmap = await saveRoadmap(user, {
      title: 'Technical interview roadmap',
      goalId: goal.id,
    });
    expect(
      await addItems(user, {
        roadmapId: roadmap.id,
        section: 'System design',
        lines: 'Consistent hashing\n? Design a URL shortener',
      }),
    ).toBe(2);
    expect(
      await addItems(user, {
        roadmapId: roadmap.id,
        section: 'System design',
        lines: 'CAP theorem',
      }),
    ).toBe(1);
    let detail = (await roadmapDetail(user, roadmap.id))!;
    const items = detail.sections.get('System design')!;
    expect(items.map((i) => [i.title, i.kind, i.ordering])).toEqual([
      ['Consistent hashing', 'CONCEPT', 0],
      ['Design a URL shortener', 'QUESTION', 1],
      ['CAP theorem', 'CONCEPT', 2],
    ]);
    await applyItemOp(user, { id: items[0].id, op: 'start' });
    await applyItemOp(user, { id: items[1].id, op: 'done' });
    await applyItemOp(user, { id: items[1].id, op: 'asked' });
    detail = (await roadmapDetail(user, roadmap.id))!;
    expect(detail.progress).toEqual({
      total: 3,
      done: 1,
      inProgress: 1,
      asked: 1,
    });
    const done = detail.items.find((i) => i.id === items[1].id)!;
    expect(done.completedAt).not.toBeNull();
    await applyItemOp(user, { id: items[1].id, op: 'reopen' });
    expect(
      (
        await prisma.roadmapItem.findUniqueOrThrow({
          where: { id: items[1].id },
        })
      ).completedAt,
    ).toBeNull();
    // WI-158: the Target overview is gone (its one reader took the memoized Targets); the
    // goal's roadmap still counts the same, through the roadmap list.
    const list = await roadmapList(user, now);
    expect(list.find((r) => r.goalId === goal.id)?.progress).toEqual({
      total: 3,
      done: 0,
      inProgress: 2,
      asked: 1,
    });
  });
  it("links an item to the owner's learning topic only", async () => {
    const roadmap = await prisma.roadmap.findFirstOrThrow({
      where: { userId: user.id },
    });
    const item = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: roadmap.id },
    });
    const subject = await prisma.learningSubject.create({
      data: { userId: other.id, name: 'Theirs', status: 'ACTIVE' },
    });
    const foreign = await prisma.learningTopic.create({
      data: { userId: other.id, subjectId: subject.id, title: 'Not yours' },
    });
    await expect(
      saveItem(user, {
        id: item.id,
        title: item.title,
        section: item.section,
        kind: item.kind,
        link: `learning:${foreign.id}`,
      }),
    ).rejects.toThrow('from your workspace');
    await expect(
      applyItemOp(other, { id: item.id, op: 'done' }),
    ).rejects.toThrow('no longer exists');
  });
  it('never gives a reading a revision, and reads a stored one as none (WI-155)', async () => {
    // Revision is the owner's choice per roadmap (WI-159): this one revises.
    const roadmap = await saveRoadmap(user, {
      title: 'Readings roadmap',
      revisionOn: true,
    });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Start here',
      lines: 'How to use this roadmap\nArrays explained\nOld chapter',
    });
    const [guide, explained, chapter] = (await roadmapDetail(
      user,
      roadmap.id,
    ))!.sections.get('Start here')!;
    await prisma.roadmapItem.updateMany({
      where: { id: { in: [guide.id, chapter.id] } },
      data: { practiceRole: 'RESOURCE' },
    });
    await prisma.roadmapItem.update({
      where: { id: explained.id },
      data: { practiceRole: 'EXPLANATION' },
    });
    // A reading stored done with a date before WI-155: left as stored, read as none.
    await prisma.roadmapItem.update({
      where: { id: chapter.id },
      data: {
        status: 'DONE',
        completedAt: now,
        nextRevisionAt: new Date('2026-10-01'),
      },
    });
    await applyItemOp(user, { id: guide.id, op: 'done' }, now);
    await applyItemOp(user, { id: explained.id, op: 'done' }, now);
    const row = (id: string) =>
      prisma.roadmapItem.findUniqueOrThrow({ where: { id } });
    expect(await row(guide.id)).toMatchObject({
      status: 'DONE',
      nextRevisionAt: null,
      revisionStage: 0,
    });
    // The ladder's first step, three days on (WI-159, ADR-040).
    expect((await row(explained.id)).nextRevisionAt).toEqual(
      new Date('2026-10-24'),
    );
    await expect(
      applyItemOp(user, { id: guide.id, op: 'revised' }, now),
    ).rejects.toThrow('no revision');
    // Edit never gives a reading a date, and never moves an item's ladder (WI-159).
    await saveItem(user, {
      id: guide.id,
      title: 'How to use this roadmap',
      section: 'Start here',
      kind: guide.kind,
      nextRevisionAt: '2026-11-01',
    });
    expect((await row(guide.id)).nextRevisionAt).toBeNull();
    await saveItem(user, {
      id: explained.id,
      title: 'Arrays explained',
      section: 'Start here',
      kind: explained.kind,
      nextRevisionAt: '2026-11-01',
    });
    expect((await row(explained.id)).nextRevisionAt).toEqual(
      new Date('2026-10-24'),
    );
    // A month on, only the explanation is due; the stored chapter date is never "overdue".
    const later = new Date('2026-11-20T18:00:00Z');
    expect(
      (await revisionDue(user, later))
        .map((i) => i.id)
        .filter((id) => [guide.id, explained.id, chapter.id].includes(id)),
    ).toEqual([explained.id]);
    expect(
      (await roadmapList(user, later)).find((r) => r.id === roadmap.id)?.due,
    ).toBe(1);
    expect((await row(chapter.id)).nextRevisionAt).toEqual(
      new Date('2026-10-01'),
    );
    // Leave the owner's revisions as the next case expects them.
    await applyItemOp(user, { id: explained.id, op: 'reopen' }, now);
    await prisma.roadmapItem.update({
      where: { id: chapter.id },
      data: { status: 'NOT_STARTED', nextRevisionAt: null },
    });
  });
  // WI-159 (ADR-040) replaced the 7/14/30/60 schedule with Practice's ladder, opt-in per
  // roadmap; the same journey through Done, a due day, the reminder, Revised and Reopen.
  it('starts the ladder on Done, completes a due step on Revised, clears it on Reopen and reminds', async () => {
    const roadmap = await saveRoadmap(user, {
      title: 'Revision roadmap',
      revisionOn: true,
    });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Trees',
      lines: 'Invert a tree\nMax depth',
    });
    const [invert, depth] = (await roadmapDetail(
      user,
      roadmap.id,
    ))!.sections.get('Trees')!;
    const day = (d: string) => new Date(d);
    // Wednesday 2026-10-21 in Toronto.
    await applyItemOp(user, { id: invert.id, op: 'done' }, now);
    let row = await prisma.roadmapItem.findUniqueOrThrow({
      where: { id: invert.id },
    });
    expect(row).toMatchObject({
      status: 'DONE',
      revisionStage: 0,
      revisionStartedOn: day('2026-10-21'),
      revisionOutcomes: ['', '', ''],
      nextRevisionAt: day('2026-10-24'),
    });
    // Done again does not restart it; Revised before the item is done is refused.
    await applyItemOp(user, { id: invert.id, op: 'done' }, now);
    expect(
      (await prisma.roadmapItem.findUniqueOrThrow({ where: { id: invert.id } }))
        .nextRevisionAt,
    ).toEqual(day('2026-10-24'));
    await expect(
      applyItemOp(user, { id: depth.id, op: 'revised' }, now),
    ).rejects.toThrow('done before');
    // Three days later it is due: Today lists it, the roadmap counts it, the reminder fires once.
    const later = new Date('2026-10-24T18:00:00Z');
    expect((await revisionDue(user, later)).map((i) => i.id)).toEqual([
      invert.id,
    ]);
    expect(
      (await roadmapList(user, later)).find((r) => r.id === roadmap.id)?.due,
    ).toBe(1);
    await saveLearningReminder(user, { enabled: true, preferredTime: '12:00' });
    await Promise.all([
      processNotifications(later),
      processNotifications(later),
    ]);
    const logs = await prisma.notificationLog.findMany({
      where: { userId: user.id, type: 'TECHNICAL_REVIEW' },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].body).toBe('1 item due for revision today.');
    // Revised (Rumi's card, the D key) completes the step that is due; the next is the 28th.
    await applyItemOp(user, { id: invert.id, op: 'revised' }, later);
    row = await prisma.roadmapItem.findUniqueOrThrow({
      where: { id: invert.id },
    });
    expect(row).toMatchObject({
      revisionStage: 1,
      revisionOutcomes: ['done', '', ''],
      nextRevisionAt: day('2026-10-28'),
    });
    expect(await revisionDue(user, later)).toEqual([]);
    // A second press the same day, or a double submit, moves the ladder no further.
    await Promise.all([
      applyItemOp(user, { id: invert.id, op: 'revised' }, later),
      applyItemOp(user, { id: invert.id, op: 'revised' }, later),
    ]);
    expect(
      await prisma.roadmapItem.findUniqueOrThrow({ where: { id: invert.id } }),
    ).toMatchObject({ revisionStage: 1, nextRevisionAt: day('2026-10-28') });
    await applyItemOp(user, { id: invert.id, op: 'reopen' }, later);
    expect(
      await prisma.roadmapItem.findUniqueOrThrow({ where: { id: invert.id } }),
    ).toMatchObject({
      status: 'IN_PROGRESS',
      revisionStage: 0,
      nextRevisionAt: null,
      revisionStartedOn: null,
      revisionOutcomes: [],
    });
  });
  it('marks the chain from recorded sessions and reviews only', async () => {
    const day = (offset: number) =>
      new Date(+now + offset * 86400000).toISOString().slice(0, 10);
    await prisma.actualSession.create({
      data: {
        userId: user.id,
        category: 'DSA',
        startedAt: new Date(+now - 2 * 86400000),
        endedAt: new Date(+now - 2 * 86400000 + 1800000),
      },
    });
    await prisma.dailyPlan.create({
      data: {
        userId: user.id,
        date: new Date(day(-1)),
        reviewedAt: now,
      },
    });
    const chain = await chainDays(user, now, 14);
    expect(chain).toHaveLength(14);
    expect(chain.at(-1)).toMatchObject({ day: day(0), today: true });
    expect(chain.find((d) => d.day === day(-2))).toMatchObject({
      worked: true,
      reviewed: false,
    });
    expect(chain.find((d) => d.day === day(-1))).toMatchObject({
      worked: false,
      reviewed: true,
    });
    expect(chain.filter((d) => d.worked || d.reviewed)).toHaveLength(2);
  });
});
