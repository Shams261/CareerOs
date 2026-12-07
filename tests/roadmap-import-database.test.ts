import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
import { importBundle } from '../scripts/lib/roadmap-import';
import type { Bundle } from '../scripts/lib/roadmap-bundle';
const url = process.env.TEST_DATABASE_URL;

const topic = `Import topic ${randomUUID().slice(0, 8)}`;
const bundle: Bundle = {
  format: 'silsila-roadmap-bundle',
  version: 1,
  builtAt: '2026-10-21T20:00:00Z',
  goal: {
    title: 'Offer from a product company',
    category: 'Career',
    targetDate: '2026-12-31',
  },
  roadmaps: [
    {
      title: 'DSA patterns (test)',
      description: 'Test roadmap',
      promptTemplate: 'Study {{topic}}: {{scope}} / {{scenario}}',
      scenarios: [{ id: 'learn', name: 'Learn', intro: 'Teach it' }],
      sections: [
        {
          name: 'Two Pointers',
          items: [
            {
              slug: 'pattern-two-pointers',
              title: 'Two Pointers: recognise it',
              kind: 'CONCEPT',
              priority: 1,
              scope: 'Sorted input',
              checkpoint: 'Template from memory',
              references: [{ label: 'NeetCode', url: 'https://neetcode.io/' }],
              notes: 'imported note',
              dsaTopic: topic,
            },
            {
              slug: 'core-15',
              title: '15. 3Sum',
              kind: 'QUESTION',
              priority: 1,
              estimateMinutes: 40,
              url: 'https://leetcode.com/problems/3sum/',
              problemUrl: 'https://leetcode.com/problems/3sum/',
            },
          ],
        },
      ],
    },
  ],
  dsa: {
    topics: [{ name: topic, description: 'Pairs', ordering: 2 }],
    problems: [
      {
        title: '3Sum',
        problemUrl: 'https://leetcode.com/problems/3sum/',
        difficulty: 'MEDIUM',
        topic,
        notes: 'LeetCode 15',
      },
    ],
  },
};

describe.skipIf(!url)('roadmap bundle import', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  const userId = `import-${randomUUID()}`;
  beforeAll(async () => {
    await prisma.user.create({
      data: { id: userId, email: `${userId}@example.com`, name: 'Test' },
    });
  });
  afterAll(async () => {
    await prisma.dsaProblem.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.dsaTopic.deleteMany({ where: { name: topic } });
    await prisma.$disconnect();
  });
  it('creates everything once, then updates without touching marks or notes', async () => {
    const first = await importBundle(prisma, bundle, { userId });
    expect(first.roadmaps[0]).toMatchObject({
      created: true,
      items: { created: 2, updated: 0, notesKept: 0 },
    });
    expect(first.topics).toEqual({ created: 1, updated: 0 });
    expect(first.problems).toEqual({ created: 1, updated: 0 });
    const roadmap = await prisma.roadmap.findFirstOrThrow({
      where: { userId, title: 'DSA patterns (test)' },
      include: { items: { orderBy: { ordering: 'asc' } }, goal: true },
    });
    // WI-064: the curriculum is never tied to a goal, even when the bundle names one.
    expect(roadmap.goal).toBeNull();
    expect(roadmap.curriculum).toBe(true);
    expect(await prisma.goal.count({ where: { userId } })).toBe(0);
    expect(roadmap.promptTemplate).toContain('{{scenario}}');
    expect(roadmap.scenarios).toEqual([
      { id: 'learn', name: 'Learn', intro: 'Teach it' },
    ]);
    const [pattern, problem] = roadmap.items;
    expect(pattern).toMatchObject({
      slug: 'pattern-two-pointers',
      notes: 'imported note',
      priority: 1,
      references: [{ label: 'NeetCode', url: 'https://neetcode.io/' }],
    });
    expect(pattern.dsaTopicId).not.toBeNull();
    expect(problem.dsaProblemId).not.toBeNull();
    expect(problem.estimateMinutes).toBe(40);
    const dsaProblem = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: problem.dsaProblemId! },
    });
    expect(dsaProblem).toMatchObject({
      userId,
      platform: 'LeetCode',
      difficulty: 'MEDIUM',
    });

    // The owner works: marks an item done, writes notes, records confidence on the problem.
    await prisma.roadmapItem.update({
      where: { id: pattern.id },
      data: {
        status: 'DONE',
        completedAt: new Date(),
        notes: 'my own revision note',
        askedInInterview: true,
      },
    });
    await prisma.dsaProblem.update({
      where: { id: dsaProblem.id },
      data: { confidence: 'GREEN', notes: 'solved twice' },
    });

    // The bundle changes: new scope, new note text, one more item, a renamed problem title.
    // WI-158 (ARCH-3): a field that already holds text keeps it, so the changed scope of the
    // first item does not replace "Sorted input"; an empty field (the problem item's scope)
    // takes the bundle's.
    const next: Bundle = JSON.parse(JSON.stringify(bundle));
    next.roadmaps[0].sections[0].items[0].scope =
      'Sorted input, pairs, palindromes';
    next.roadmaps[0].sections[0].items[1].scope = 'Sort, then two pointers';
    next.roadmaps[0].sections[0].items[0].notes =
      'replacement note that must not win';
    next.roadmaps[0].sections[0].items.push({
      slug: 'core-11',
      title: '11. Container With Most Water',
      kind: 'QUESTION',
      priority: 2,
    });
    next.dsa.problems[0].title = '3Sum (renamed)';
    const second = await importBundle(prisma, next, { userId });
    expect(second.roadmaps[0]).toMatchObject({
      created: false,
      items: { created: 1, updated: 2, notesKept: 1 },
    });
    expect(second.problems).toEqual({ created: 0, updated: 1 });
    const again = await prisma.roadmapItem.findUniqueOrThrow({
      where: { id: pattern.id },
    });
    expect(again).toMatchObject({
      status: 'DONE',
      askedInInterview: true,
      notes: 'my own revision note',
      scope: 'Sorted input',
    });
    expect(second.ownerTextKept).toBeGreaterThanOrEqual(1);
    expect(
      (
        await prisma.roadmapItem.findUniqueOrThrow({
          where: { id: problem.id },
        })
      ).scope,
    ).toBe('Sort, then two pointers');
    expect(again.completedAt).not.toBeNull();
    const problemAgain = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: dsaProblem.id },
    });
    expect(problemAgain).toMatchObject({
      title: '3Sum (renamed)',
      confidence: 'GREEN',
      notes: 'solved twice',
    });
    expect(await prisma.roadmap.count({ where: { userId } })).toBe(1);
    expect(
      await prisma.roadmapItem.count({ where: { roadmapId: roadmap.id } }),
    ).toBe(3);
  });
  it('refuses a bundle with a broken link or a bad format', async () => {
    await expect(
      importBundle(prisma, { ...bundle, version: 2 as 1 }, { userId }),
    ).rejects.toThrow('version 1');
    const broken: Bundle = JSON.parse(JSON.stringify(bundle));
    broken.roadmaps[0].sections[0].items[1].problemUrl =
      'https://leetcode.com/problems/nope/';
    await expect(importBundle(prisma, broken, { userId })).rejects.toThrow(
      'unknown problem',
    );
  });

  it('keeps a link the owner removed and the Done they set (WI-158, ARCH-1)', async () => {
    const roadmap = await prisma.roadmap.findFirstOrThrow({
      where: { userId, title: 'DSA patterns (test)' },
    });
    const problemItem = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: roadmap.id, slug: 'core-15' },
    });
    const pattern = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: roadmap.id, slug: 'pattern-two-pointers' },
    });
    expect(problemItem.dsaProblemId).not.toBeNull();
    // The owner unlinks the problem, marks the item done by hand, and moves the pattern's
    // DSA topic away.
    const doneAt = new Date('2026-12-01T15:00:00.000Z');
    await prisma.roadmapItem.update({
      where: { id: problemItem.id },
      data: { dsaProblemId: null, status: 'DONE', completedAt: doneAt },
    });
    await prisma.roadmapItem.update({
      where: { id: pattern.id },
      data: { dsaTopicId: null },
    });
    const report = await importBundle(prisma, bundle, { userId });
    expect(report.roadmaps[0].created).toBe(false);
    const after = await prisma.roadmapItem.findUniqueOrThrow({
      where: { id: problemItem.id },
    });
    expect(after).toMatchObject({
      status: 'DONE',
      completedAt: doneAt,
      dsaProblemId: null,
    });
    expect(
      (
        await prisma.roadmapItem.findUniqueOrThrow({
          where: { id: pattern.id },
        })
      ).dsaTopicId,
    ).toBeNull();
  });

  it("keeps the owner's own words on an item and a roadmap (WI-158, ARCH-3)", async () => {
    const roadmap = await prisma.roadmap.findFirstOrThrow({
      where: { userId, title: 'DSA patterns (test)' },
    });
    const item = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: roadmap.id, slug: 'pattern-two-pointers' },
    });
    await prisma.roadmapItem.update({
      where: { id: item.id },
      data: {
        title: 'Two pointers, my way',
        section: 'My own week',
        priority: 3,
        checkpoint: 'I can teach it',
      },
    });
    await prisma.roadmap.update({
      where: { id: roadmap.id },
      data: {
        description: 'Owner description',
        promptTemplate: 'OWNER TEMPLATE {{topic}}',
        scenarios: [{ id: 'mine', name: 'Mine', intro: 'My way' }],
      },
    });
    const report = await importBundle(prisma, bundle, { userId });
    expect(report.ownerTextKept).toBeGreaterThanOrEqual(5);
    expect(
      await prisma.roadmapItem.findUniqueOrThrow({ where: { id: item.id } }),
    ).toMatchObject({
      title: 'Two pointers, my way',
      section: 'My own week',
      priority: 3,
      checkpoint: 'I can teach it',
    });
    expect(
      await prisma.roadmap.findUniqueOrThrow({ where: { id: roadmap.id } }),
    ).toMatchObject({
      description: 'Owner description',
      promptTemplate: 'OWNER TEMPLATE {{topic}}',
      scenarios: [{ id: 'mine', name: 'Mine', intro: 'My way' }],
    });
    // A field the owner cleared takes the bundle's text again.
    await prisma.roadmap.update({
      where: { id: roadmap.id },
      data: { promptTemplate: null },
    });
    await importBundle(prisma, bundle, { userId });
    expect(
      (await prisma.roadmap.findUniqueOrThrow({ where: { id: roadmap.id } }))
        .promptTemplate,
    ).toBe(bundle.roadmaps[0].promptTemplate);
  });

  it('never takes over a roadmap the owner made with the same name (WI-158, ARCH-2)', async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: 'My target', category: 'Career' },
    });
    const own = await prisma.roadmap.create({
      data: {
        userId,
        title: 'Owner roadmap (test)',
        description: 'Mine',
        goalId: goal.id,
        ordering: 5,
      },
    });
    const clash: Bundle = JSON.parse(JSON.stringify(bundle));
    clash.roadmaps[0].title = 'Owner roadmap (test)';
    for (const s of clash.roadmaps[0].sections)
      for (const i of s.items) i.slug = `clash-${i.slug}`;
    const first = await importBundle(prisma, clash, { userId });
    expect(first.roadmaps[0].created).toBe(true);
    expect(
      await prisma.roadmap.findUniqueOrThrow({ where: { id: own.id } }),
    ).toMatchObject({
      curriculum: false,
      goalId: goal.id,
      description: 'Mine',
      title: 'Owner roadmap (test)',
    });
    expect(
      await prisma.roadmapItem.count({ where: { roadmapId: own.id } }),
    ).toBe(0);
    const beside = await prisma.roadmap.findFirstOrThrow({
      where: { userId, title: 'Owner roadmap (test) (curriculum)' },
    });
    expect(beside).toMatchObject({ curriculum: true, goalId: null });
    // The next import finds the curriculum roadmap beside it, and makes no third.
    const second = await importBundle(prisma, clash, { userId });
    expect(second.roadmaps[0].created).toBe(false);
    expect(
      await prisma.roadmap.count({
        where: { userId, title: { startsWith: 'Owner roadmap (test)' } },
      }),
    ).toBe(2);
    await prisma.roadmap.deleteMany({
      where: { id: { in: [own.id, beside.id] } },
    });
    await prisma.goal.delete({ where: { id: goal.id } });
  });

  it("waits for the owner's row lock (WI-158, ARCH-11)", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const lockTaken = new Promise<void>((r) => (locked = r));
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
        locked();
        await held;
      },
      { timeout: 20000 },
    );
    await lockTaken;
    let finished = false;
    const run = importBundle(prisma, bundle, { userId }).then(() => {
      finished = true;
    });
    await new Promise((r) => setTimeout(r, 400));
    expect(finished).toBe(false);
    release();
    await holder;
    await run;
    expect(finished).toBe(true);
  });
});
