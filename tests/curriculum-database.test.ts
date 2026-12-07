import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import type { Bundle } from '../src/features/curriculum/bundle';
import { copyCurriculum } from '../src/features/curriculum/copy';
import {
  addReadyRoadmap,
  readyRoadmaps,
  restoreCurriculum,
} from '../src/features/curriculum/service';
import { deleteRoadmap } from '../src/features/deletes/service';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Default curriculum (WI-064)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const tag = randomUUID().slice(0, 8);
  const topic = `Two Pointers ${tag}`;
  const bundle: Bundle = {
    format: 'silsila-roadmap-bundle',
    version: 1,
    builtAt: '2026-10-22T08:46:08.994Z',
    // A bundle may still name a goal; the curriculum never creates or links one.
    goal: { title: 'Offer from a product company', category: 'Career' },
    roadmaps: [
      {
        title: `DSA patterns ${tag}`,
        sections: [
          {
            name: 'Two pointers',
            items: [
              {
                slug: 'pattern',
                title: 'The pattern',
                kind: 'CONCEPT',
                priority: 1,
                dsaTopic: topic,
              },
              {
                slug: 'core-15',
                title: '15. 3Sum',
                kind: 'QUESTION',
                priority: 1,
                problemUrl: `https://leetcode.com/problems/3sum-${tag}/`,
              },
            ],
          },
        ],
      },
      {
        title: `System design ${tag}`,
        sections: [
          {
            name: 'Basics',
            items: [
              {
                slug: 'caching',
                title: 'Caching',
                kind: 'CONCEPT',
                priority: 2,
              },
            ],
          },
        ],
      },
    ],
    dsa: {
      topics: [{ name: topic, ordering: 1 }],
      problems: [
        {
          title: '3Sum',
          problemUrl: `https://leetcode.com/problems/3sum-${tag}/`,
          difficulty: 'MEDIUM',
          topic,
        },
      ],
    },
  };
  const user = { id: `cur-${randomUUID()}`, timezone: 'America/Toronto' };
  const copy = () =>
    prisma.$transaction((tx) => copyCurriculum(tx, user.id, bundle));

  beforeAll(async () => {
    await prisma.user.create({
      data: { id: user.id, email: `${user.id}@example.com`, name: 'C' },
    });
  });
  afterAll(async () => {
    await prisma.dsaProblem.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.dsaTopic.deleteMany({ where: { name: topic } });
    await prisma.curriculumBundle.deleteMany({ where: { id: 'default' } });
    await prisma.$disconnect();
  });

  it('copies everything once, as curriculum, with no goal', async () => {
    expect(await copy()).toMatchObject({
      topics: 1,
      problems: 1,
      roadmaps: 2,
      items: 3,
    });
    const roadmaps = await prisma.roadmap.findMany({
      where: { userId: user.id },
      include: { items: { orderBy: { ordering: 'asc' } } },
      orderBy: { ordering: 'asc' },
    });
    expect(roadmaps.map((r) => [r.curriculum, r.goalId])).toEqual([
      [true, null],
      [true, null],
    ]);
    expect(await prisma.goal.count({ where: { userId: user.id } })).toBe(0);
    const [pattern, problem] = roadmaps[0].items;
    expect(pattern.dsaTopicId).not.toBeNull();
    expect(problem.dsaProblemId).not.toBeNull();
    // A second copy finds everything in place.
    expect(await copy()).toEqual({
      topics: 0,
      problems: 0,
      roadmaps: 0,
      items: 0,
      unarchived: 0,
      unhidden: 0,
    });
  });

  it('brings back what is missing, archived or hidden, and keeps the owner’s marks', async () => {
    const design = await prisma.roadmap.findFirstOrThrow({
      where: { userId: user.id, title: `System design ${tag}` },
      include: { items: true },
    });
    await prisma.roadmapItem.update({
      where: { id: design.items[0].id },
      data: { status: 'DONE', completedAt: new Date(), notes: 'mine' },
    });
    const dsa = await prisma.roadmap.findFirstOrThrow({
      where: { userId: user.id, title: `DSA patterns ${tag}` },
      include: { items: true },
    });
    await prisma.roadmapItem.delete({
      where: { id: dsa.items.find((i) => i.slug === 'pattern')!.id },
    });
    await prisma.roadmap.update({
      where: { id: design.id },
      data: { archivedAt: new Date() },
    });
    await prisma.dsaProblem.updateMany({
      where: { userId: user.id },
      data: { hiddenAt: new Date() },
    });
    await prisma.curriculumBundle.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        builtAt: new Date(bundle.builtAt),
        payload: bundle as unknown as Prisma.InputJsonValue,
      },
      update: { payload: bundle as unknown as Prisma.InputJsonValue },
    });
    expect(await restoreCurriculum(user)).toMatchObject({
      items: 1,
      unarchived: 1,
      unhidden: 1,
    });
    const kept = await prisma.roadmapItem.findFirstOrThrow({
      where: { roadmapId: design.id, slug: 'caching' },
    });
    expect([kept.status, kept.notes]).toEqual(['DONE', 'mine']);
    // A workspace that has the curriculum is offered none of it again (WI-159).
    expect(await readyRoadmaps(user)).toEqual([]);
  });

  it('archives a default roadmap but never deletes it', async () => {
    const r = await prisma.roadmap.findFirstOrThrow({
      where: { userId: user.id, curriculum: true },
    });
    await expect(deleteRoadmap(user, r.id)).rejects.toThrow(
      /archived, not deleted/,
    );
  });

  // WI-159 (the owner's decision 5): sign-in no longer copies the curriculum. A new workspace
  // starts with no roadmaps and adds the ready ones it wants, one at a time.
  it('offers the published roadmaps to a new workspace and adds one on Add, once, for that owner only', async () => {
    const fresh = { id: `cur-${randomUUID()}`, timezone: 'America/Toronto' };
    const other = { id: `cur-${randomUUID()}`, timezone: 'America/Toronto' };
    for (const u of [fresh, other])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'F' },
      });
    try {
      expect(await prisma.roadmap.count({ where: { userId: fresh.id } })).toBe(
        0,
      );
      expect(await readyRoadmaps(fresh)).toEqual([
        {
          title: `DSA patterns ${tag}`,
          description: null,
          items: 2,
          dsa: false,
        },
        {
          title: `System design ${tag}`,
          description: null,
          items: 1,
          dsa: false,
        },
      ]);
      expect(
        await addReadyRoadmap(fresh, { title: `System design ${tag}` }),
      ).toMatchObject({ roadmaps: 1, items: 1, problems: 0 });
      // A second press, or a double submit, adds nothing.
      const twice = await Promise.all([
        addReadyRoadmap(fresh, { title: `System design ${tag}` }),
        addReadyRoadmap(fresh, { title: `System design ${tag}` }),
      ]);
      expect(twice.map((r) => [r.roadmaps, r.items])).toEqual([
        [0, 0],
        [0, 0],
      ]);
      expect(
        await prisma.roadmap.findMany({
          where: { userId: fresh.id },
          select: { title: true, curriculum: true, goalId: true },
        }),
      ).toEqual([
        { title: `System design ${tag}`, curriculum: true, goalId: null },
      ]);
      expect((await readyRoadmaps(fresh)).map((r) => r.title)).toEqual([
        `DSA patterns ${tag}`,
      ]);
      // A roadmap whose items name a problem brings the problem with it.
      expect(
        await addReadyRoadmap(fresh, { title: `DSA patterns ${tag}` }),
      ).toMatchObject({ roadmaps: 1, items: 2, problems: 1 });
      // The other owner is untouched, and still offered both.
      expect(await prisma.roadmap.count({ where: { userId: other.id } })).toBe(
        0,
      );
      expect(await readyRoadmaps(other)).toHaveLength(2);
      await expect(
        addReadyRoadmap(fresh, { title: 'Not in the bundle' }),
      ).rejects.toThrow('not in the published curriculum');
    } finally {
      for (const u of [fresh, other]) {
        await prisma.dsaProblem.deleteMany({ where: { userId: u.id } });
        await prisma.user.delete({ where: { id: u.id } });
      }
    }
  });

  it("makes the curriculum beside the owner's roadmap of the same name, never taking it (WI-158, ARCH-2)", async () => {
    const owner = { id: `cur-${randomUUID()}`, timezone: 'America/Toronto' };
    await prisma.user.create({
      data: { id: owner.id, email: `${owner.id}@example.com`, name: 'O' },
    });
    try {
      const goal = await prisma.goal.create({
        data: { userId: owner.id, title: 'My target', category: 'Career' },
      });
      // The owner's own roadmap, named like the curriculum's, tied to their Target.
      const own = await prisma.roadmap.create({
        data: {
          userId: owner.id,
          title: `System design ${tag}`,
          goalId: goal.id,
          ordering: 0,
        },
      });
      const copyFor = () =>
        prisma.$transaction((tx) => copyCurriculum(tx, owner.id, bundle));
      expect(await copyFor()).toMatchObject({ roadmaps: 2, items: 3 });
      expect(
        await prisma.roadmap.findUniqueOrThrow({ where: { id: own.id } }),
      ).toMatchObject({
        curriculum: false,
        goalId: goal.id,
        title: `System design ${tag}`,
        archivedAt: null,
      });
      expect(
        await prisma.roadmapItem.count({ where: { roadmapId: own.id } }),
      ).toBe(0);
      const beside = await prisma.roadmap.findFirstOrThrow({
        where: { userId: owner.id, title: `System design ${tag} (curriculum)` },
        include: { items: true },
      });
      expect(beside).toMatchObject({ curriculum: true, goalId: null });
      expect(beside.items.map((i) => i.slug)).toEqual(['caching']);
      // The owner's roadmap can still be deleted; Restore finds the curriculum one again.
      expect(await copyFor()).toMatchObject({ roadmaps: 0, items: 0 });
      await deleteRoadmap(owner, own.id);
      expect(await prisma.roadmap.count({ where: { id: own.id } })).toBe(0);
    } finally {
      await prisma.dsaProblem.deleteMany({ where: { userId: owner.id } });
      await prisma.user.delete({ where: { id: owner.id } });
    }
  });
});
