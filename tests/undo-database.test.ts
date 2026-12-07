import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { restore } from '../src/features/undo/service';
import { addNote, noteOp, openNotes } from '../src/features/notes/service';
import {
  addItems,
  applyItemOp,
  roadmapDetail,
  saveRoadmap,
} from '../src/features/roadmap/service';
import { generatePlan } from '../src/features/schedule/service';
import { saveBlock } from '../src/features/schedule/editing';
import { execute } from '../src/features/execution/service';
import { createApplication } from '../src/features/jobs/service';
import {
  itemStatePayload,
  removedItemPayload,
} from '../src/features/roadmap/undo';
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('undo restores what a one-click action removed', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `undo-${randomUUID()}`, timezone: 'America/Toronto' },
    other = { id: `undo-${randomUUID()}`, timezone: 'America/Toronto' };
  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'T' },
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });
  it('brings back a removed note', async () => {
    const note = await addNote(user, { body: 'Call the recruiter' });
    const { note: removed } = await noteOp(user, { id: note.id, op: 'remove' });
    expect(await openNotes(user.id)).toHaveLength(0);
    expect(await restore(user, 'restore-note', { body: removed.body })).toBe(
      'Note restored.',
    );
    expect((await openNotes(user.id)).map((n) => n.body)).toEqual([
      'Call the recruiter',
    ]);
  });
  it('brings back a removed roadmap item with its marks, under the owner only', async () => {
    const roadmap = await saveRoadmap(user, { title: 'Roadmap' });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'System design',
      lines: 'CAP theorem',
    });
    const item = (await roadmapDetail(user, roadmap.id))!.items[0];
    await applyItemOp(user, { id: item.id, op: 'done' });
    await applyItemOp(user, { id: item.id, op: 'asked' });
    const { item: removed } = await applyItemOp(user, {
      id: item.id,
      op: 'remove',
    });
    const payload = {
      roadmapId: removed.roadmapId,
      section: removed.section,
      kind: removed.kind,
      title: removed.title,
      status: removed.status,
      askedInInterview: removed.askedInInterview,
      ordering: removed.ordering,
    };
    await expect(
      restore(other, 'restore-roadmap-item', payload),
    ).rejects.toThrow('no longer exists');
    expect(await restore(user, 'restore-roadmap-item', payload)).toBe(
      'Item restored.',
    );
    const back = (await roadmapDetail(user, roadmap.id))!.items;
    expect(back.map((i) => [i.title, i.status, i.askedInInterview])).toEqual([
      ['CAP theorem', 'DONE', true],
    ]);
    expect(back[0].completedAt).not.toBeNull();
  });
  it('moves an application back to the stage it left, with history kept', async () => {
    const app = await createApplication(user, {
      requestId: randomUUID(),
      company: 'Undo Labs',
      role: 'Backend Engineer',
    });
    await prisma.jobApplication.update({
      where: { id: app.id },
      data: { stage: 'APPLIED' },
    });
    await expect(
      restore(other, 'restore-stage', { id: app.id, stage: 'SAVED' }),
    ).rejects.toThrow();
    expect(
      await restore(user, 'restore-stage', { id: app.id, stage: 'SAVED' }),
    ).toBe('Stage restored.');
    const back = await prisma.jobApplication.findUniqueOrThrow({
      where: { id: app.id },
      include: { activities: { where: { type: 'STAGE_CHANGED' } } },
    });
    expect(back.stage).toBe('SAVED');
    expect(back.activities.map((a) => [a.fromStage, a.toStage])).toEqual([
      ['APPLIED', 'SAVED'],
    ]);
  });
  it('puts a reopened item back with its revision schedule, under the owner only', async () => {
    // Revision is the owner's choice per roadmap (WI-159): this one revises.
    const roadmap = await saveRoadmap(user, {
      title: 'Reopen roadmap',
      revisionOn: true,
    });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Backend',
      lines: 'Idempotency keys',
    });
    const item = (await roadmapDetail(user, roadmap.id))!.items[0];
    await applyItemOp(user, { id: item.id, op: 'done' });
    const { item: before } = await applyItemOp(user, {
      id: item.id,
      op: 'reopen',
    });
    const cleared = (await roadmapDetail(user, roadmap.id))!.items[0];
    expect([
      cleared.status,
      cleared.nextRevisionAt,
      cleared.revisionStage,
    ]).toEqual(['IN_PROGRESS', null, 0]);
    const payload = {
      id: before.id,
      status: before.status,
      completedAt: before.completedAt?.toISOString() ?? null,
      nextRevisionAt: before.nextRevisionAt?.toISOString().slice(0, 10) ?? null,
      revisionStage: before.revisionStage,
    };
    await expect(
      restore(other, 'restore-roadmap-state', payload),
    ).rejects.toThrow('no longer exists');
    expect(await restore(user, 'restore-roadmap-state', payload)).toBe(
      'Item restored with its revision schedule.',
    );
    const back = (await roadmapDetail(user, roadmap.id))!.items[0];
    expect([
      back.status,
      back.nextRevisionAt?.toISOString().slice(0, 10),
      back.revisionStage,
    ]).toEqual(['DONE', payload.nextRevisionAt, before.revisionStage]);
  });
  it('resets a skipped block to planned', async () => {
    await generatePlan(user, '2030-03-04');
    await saveBlock(
      user,
      {
        title: 'Study',
        category: 'DSA',
        day: '2030-03-04',
        endDay: '2030-03-04',
        startLocal: '09:00',
        endLocal: '10:00',
        priority: 2,
        description: '',
        goalId: '',
      },
      false,
    );
    const block = await prisma.timeBlock.findFirstOrThrow({
      where: { dailyPlan: { userId: user.id }, title: 'Study' },
    });
    await execute(user, block.id, 'skip', 'Ran late');
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: block.id } }))
        .status,
    ).toBe('SKIPPED');
    expect(await restore(user, 'block-reset', { id: block.id })).toBe(
      'Goal restored.',
    );
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: block.id } }))
        .status,
    ).toBe('PLANNED');
    await expect(restore(user, 'nonsense', {})).rejects.toThrow(
      'Nothing to undo',
    );
    // WI-145: an object's own built-ins are not undo kinds either.
    for (const kind of ['toString', 'constructor', '__proto__'])
      await expect(restore(user, kind, {}), kind).rejects.toThrow(
        'Nothing to undo',
      );
  });

  it('brings a removed Practice lesson back exactly: id, role, dates, links and cards (WI-158, ARCH-4)', async () => {
    const roadmap = await saveRoadmap(user, { title: 'Exact undo roadmap' });
    const doneAt = new Date('2026-11-20T14:00:00.000Z');
    const revisedAt = new Date('2026-11-27T15:30:00.000Z');
    const createdAt = new Date('2026-10-01T12:00:00.000Z');
    const lesson = await prisma.roadmapItem.create({
      data: {
        userId: user.id,
        roadmapId: roadmap.id,
        section: 'Two pointers',
        title: 'Two pointers explained',
        kind: 'CONCEPT',
        slug: `lesson-${randomUUID().slice(0, 6)}`,
        practiceRole: 'EXPLANATION',
        status: 'DONE',
        completedAt: doneAt,
        lastRevisedAt: revisedAt,
        nextRevisionAt: new Date('2026-12-11'),
        revisionStage: 2,
        notes: 'my note',
        ordering: 4,
        createdAt,
      },
    });
    const goal = await prisma.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: new Date('2026-11-30'),
        title: lesson.title,
        ordering: 0,
        roadmapItemId: lesson.id,
      },
    });
    const plan = await prisma.dailyPlan.create({
      data: { userId: user.id, date: new Date('2026-12-02') },
    });
    const block = await prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title: lesson.title,
        category: 'DSA',
        plannedStart: new Date('2026-12-02T14:00:00Z'),
        plannedEnd: new Date('2026-12-02T15:00:00Z'),
        roadmapItemId: lesson.id,
      },
    });
    await prisma.revisionCard.create({
      data: {
        userId: user.id,
        roadmapItemId: lesson.id,
        question: 'When do two pointers beat a hash map?',
        change: 'Sorted input',
        points: ['Sorted', 'O(1) space', 'Pairs'],
      },
    });
    const done = await applyItemOp(user, { id: lesson.id, op: 'remove' });
    if (!done.removed) throw new Error('no removal snapshot');
    expect(done.removed).toMatchObject({
      weekGoalIds: [goal.id],
      blockIds: [block.id],
    });
    const payload = JSON.parse(
      JSON.stringify(removedItemPayload(done.item, done.removed)),
    );
    expect(await prisma.roadmapItem.count({ where: { id: lesson.id } })).toBe(
      0,
    );
    expect(
      await prisma.revisionCard.count({ where: { userId: user.id } }),
    ).toBe(0);
    await expect(
      restore(other, 'restore-roadmap-item', payload),
    ).rejects.toThrow('no longer exists');
    expect(await restore(user, 'restore-roadmap-item', payload)).toBe(
      'Item restored.',
    );
    const back = await prisma.roadmapItem.findUniqueOrThrow({
      where: { id: lesson.id },
      include: { revisionCards: true, weekGoals: true, timeBlocks: true },
    });
    expect(back).toMatchObject({
      practiceRole: 'EXPLANATION',
      status: 'DONE',
      completedAt: doneAt,
      lastRevisedAt: revisedAt,
      revisionStage: 2,
      notes: 'my note',
      ordering: 4,
      createdAt,
      slug: lesson.slug,
    });
    expect(back.nextRevisionAt?.toISOString().slice(0, 10)).toBe('2026-12-11');
    expect(back.weekGoals.map((g) => g.id)).toEqual([goal.id]);
    expect(back.timeBlocks.map((b) => b.id)).toEqual([block.id]);
    expect(back.revisionCards.map((c) => [c.question, c.points])).toEqual([
      [
        'When do two pointers beat a hash map?',
        ['Sorted', 'O(1) space', 'Pairs'],
      ],
    ]);
    // A second Undo finds it in place and changes nothing.
    expect(await restore(user, 'restore-roadmap-item', payload)).toBe(
      'Item restored.',
    );
    expect(
      await prisma.roadmapItem.count({ where: { roadmapId: roadmap.id } }),
    ).toBe(1);
    expect(
      await prisma.revisionCard.count({ where: { roadmapItemId: lesson.id } }),
    ).toBe(1);
  });

  it("an Undo of Done reopens the week's goal it finished, and never writes a Practice item (WI-158, ARCH-12)", async () => {
    const now = new Date();
    const roadmap = await saveRoadmap(user, { title: 'Undo done roadmap' });
    await addItems(user, {
      roadmapId: roadmap.id,
      section: 'Week 1',
      lines: 'Rate limiting',
    });
    const item = (await roadmapDetail(user, roadmap.id))!.items[0];
    const monday = (() => {
      const d = new Date(
        now.toLocaleString('en-US', { timeZone: user.timezone }),
      );
      const back = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - back);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const goal = await prisma.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: new Date(monday),
        title: item.title,
        ordering: 0,
        roadmapItemId: item.id,
      },
    });
    const done = await applyItemOp(user, { id: item.id, op: 'done' }, now);
    expect('fulfilled' in done && done.fulfilled).toEqual([goal.id]);
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: goal.id } }))
        .completedAt,
    ).not.toBeNull();
    const payload = {
      ...itemStatePayload(done.item),
      weekGoalIds: 'fulfilled' in done ? done.fulfilled : [],
    };
    expect(await restore(user, 'restore-roadmap-state', payload)).toBe(
      'Item restored with its revision schedule.',
    );
    expect(
      await prisma.roadmapItem.findUniqueOrThrow({ where: { id: item.id } }),
    ).toMatchObject({ status: 'NOT_STARTED', completedAt: null });
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: goal.id } }))
        .completedAt,
    ).toBeNull();
    // An item that follows Practice takes no status from an Undo.
    const topic = await prisma.dsaTopic.create({
      data: { name: `Undo topic ${randomUUID()}`, ordering: 99 },
    });
    const problem = await prisma.dsaProblem.create({
      data: {
        userId: user.id,
        title: 'Undo problem',
        platform: 'LeetCode',
        problemUrl: `https://leetcode.com/problems/undo-${randomUUID()}/`,
        difficulty: 'EASY',
        topicId: topic.id,
      },
    });
    await prisma.roadmapItem.update({
      where: { id: item.id },
      data: { dsaProblemId: problem.id },
    });
    await expect(
      restore(user, 'restore-roadmap-state', { ...payload, status: 'DONE' }),
    ).rejects.toThrow('follows Practice');
    await prisma.dsaProblem.delete({ where: { id: problem.id } });
    await prisma.dsaTopic.delete({ where: { id: topic.id } });
  });
});
