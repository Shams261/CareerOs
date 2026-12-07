import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { importBundle } from '../scripts/lib/roadmap-import';
import type { Bundle } from '../scripts/lib/roadmap-bundle';
import { PSE_KEY, PSE_ROADMAP } from '../scripts/lib/pse-curriculum';
import { setDsaSurface } from '../src/features/dsa/classify';
import { copyCurriculum } from '../src/features/curriculum/copy';
import {
  applyItemOp,
  saveItemNotes,
  setRoadmapRevision,
} from '../src/features/roadmap/service';
import { saveBlock } from '../src/features/schedule/editing';
import { blockTargets } from '../src/features/schedule/page-data';
import { practiceBundle } from '../e2e/practice-bundle';

const url = process.env.TEST_DATABASE_URL;
const pse: Bundle = {
  format: 'silsila-roadmap-bundle',
  version: 1,
  builtAt: '2026-12-02T00:00:00.000Z',
  roadmaps: [PSE_ROADMAP],
  dsa: { topics: [], problems: [] },
};

describe.skipIf(!url)(
  'Practical Software Engineering in a workspace (WI-148)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const user = { id: `pse-${randomUUID()}`, timezone: 'America/Toronto' };
    const other = { id: `pse-${randomUUID()}`, timezone: 'America/Toronto' };
    const fresh = { id: `pse-${randomUUID()}`, timezone: 'America/Toronto' };
    const now = new Date('2026-12-02T15:00:00Z');
    /** Every row of the workspace that is not the new roadmap. */
    const rest = async () => ({
      roadmaps: await prisma.roadmap.findMany({
        where: { userId: user.id, NOT: { key: PSE_KEY } },
        orderBy: { id: 'asc' },
      }),
      items: await prisma.roadmapItem.findMany({
        where: { userId: user.id, roadmap: { NOT: { key: PSE_KEY } } },
        orderBy: { id: 'asc' },
      }),
      problems: await prisma.dsaProblem.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
      }),
      topics: await prisma.dsaTopic.count(),
    });
    const pseRoadmap = (userId = user.id) =>
      prisma.roadmap.findFirstOrThrow({
        where: { userId, key: PSE_KEY },
        include: { items: { orderBy: { ordering: 'asc' } } },
      });

    beforeAll(async () => {
      for (const u of [user, other, fresh])
        await prisma.user.create({
          data: { id: u.id, email: `${u.id}@example.com`, name: 'Test' },
        });
      // A populated workspace: the default curriculum with DSA cut over to Practice, a
      // roadmap of the owner's own, and progress on an existing item.
      await importBundle(prisma, practiceBundle, { userId: user.id });
      await prisma.$transaction((tx) => setDsaSurface(tx, user.id, 'PRACTICE'));
      await prisma.roadmap.create({
        data: { userId: user.id, title: 'My own roadmap', ordering: 9 },
      });
      const caching = await prisma.roadmapItem.findFirstOrThrow({
        where: { userId: user.id, slug: 'caching' },
      });
      await applyItemOp(user, { id: caching.id, op: 'done' }, now);
      await saveItemNotes(user, { id: caching.id, notes: 'my caching note' });
    }, 120_000);
    afterAll(async () => {
      for (const u of [user, other, fresh]) {
        await prisma.dsaProblem.deleteMany({ where: { userId: u.id } });
        await prisma.user.delete({ where: { id: u.id } });
      }
      await prisma.$disconnect();
    });

    it('adds exactly one roadmap of forty items and touches nothing else', async () => {
      const before = await rest();
      const report = await importBundle(prisma, pse, { userId: user.id });
      expect(report.roadmaps).toEqual([
        {
          title: 'Practical Software Engineering',
          created: true,
          items: { created: 40, updated: 0, notesKept: 0 },
        },
      ]);
      expect(await rest()).toEqual(before);
      const roadmap = await pseRoadmap();
      expect(roadmap).toMatchObject({
        title: 'Practical Software Engineering',
        key: PSE_KEY,
        surface: 'ROADMAP',
        curriculum: true,
        studyAi: true,
        goalId: null,
        archivedAt: null,
      });
      expect(roadmap.items).toHaveLength(40);
      expect(roadmap.items.map((i) => i.slug)).toEqual(
        PSE_ROADMAP.sections.flatMap((s) => s.items.map((i) => i.slug)),
      );
      // Opening or installing it marks nothing and plans nothing.
      expect(roadmap.items.every((i) => i.status === 'NOT_STARTED')).toBe(true);
      expect(roadmap.items.every((i) => !i.notes && !i.nextRevisionAt)).toBe(
        true,
      );
      expect(
        roadmap.items.every((i) => !i.practiceRole && !i.dsaProblemId),
      ).toBe(true);
      expect(new Set(roadmap.items.map((i) => i.section)).size).toBe(10);
      expect(
        await prisma.timeBlock.count({
          where: { dailyPlan: { userId: user.id } },
        }),
      ).toBe(0);
      // The DSA curriculum stays where the owner put it.
      expect(
        await prisma.roadmap.findFirstOrThrow({
          where: { userId: user.id, key: 'dsa-patterns' },
        }),
      ).toMatchObject({ surface: 'PRACTICE' });
    }, 120_000);

    it('a second import, even after a rename, keeps progress and makes no copy', async () => {
      const roadmap = await pseRoadmap();
      const item = roadmap.items[11];
      expect(item.slug).toBe('pse-12');
      // Revision is the owner's choice per roadmap (WI-159): turned on here, so the import
      // is seen keeping a ladder too.
      await setRoadmapRevision(user, { id: roadmap.id, on: true }, now);
      await applyItemOp(user, { id: item.id, op: 'done' }, now);
      await saveItemNotes(user, {
        id: item.id,
        notes: 'Takeaway: reproduce before reading.',
      });
      await prisma.roadmap.update({
        where: { id: roadmap.id },
        data: { title: 'Practical engineering (mine)' },
      });
      const done = await prisma.roadmapItem.findUniqueOrThrow({
        where: { id: item.id },
      });
      expect(done.nextRevisionAt).not.toBeNull();
      const before = await rest();

      const report = await importBundle(prisma, pse, { userId: user.id });
      expect(report.roadmaps[0]).toMatchObject({
        created: false,
        items: { created: 0, updated: 40 },
      });
      expect(await rest()).toEqual(before);
      expect(
        await prisma.roadmap.count({
          where: { userId: user.id, key: PSE_KEY },
        }),
      ).toBe(1);
      expect(
        await prisma.roadmap.count({
          where: { userId: user.id, title: 'Practical Software Engineering' },
        }),
      ).toBe(0);
      expect(
        await prisma.roadmapItem.findUniqueOrThrow({ where: { id: item.id } }),
      ).toMatchObject({
        status: 'DONE',
        completedAt: done.completedAt,
        notes: 'Takeaway: reproduce before reading.',
        nextRevisionAt: done.nextRevisionAt,
        revisionStage: done.revisionStage,
      });
      expect(
        await prisma.roadmapItem.count({ where: { roadmapId: roadmap.id } }),
      ).toBe(40);
    }, 120_000);

    it('a new workspace gets it with the default curriculum, once', async () => {
      const full: Bundle = {
        ...practiceBundle,
        roadmaps: [...practiceBundle.roadmaps, PSE_ROADMAP],
      };
      await prisma.$transaction((tx) => copyCurriculum(tx, fresh.id, full), {
        timeout: 120_000,
      });
      const roadmaps = await prisma.roadmap.findMany({
        where: { userId: fresh.id },
        orderBy: { ordering: 'asc' },
      });
      expect(roadmaps.map((r) => [r.title, r.key, r.surface])).toEqual([
        ['DSA patterns', 'dsa-patterns', 'PRACTICE'],
        ['Backend engineering', null, 'ROADMAP'],
        ['Practical Software Engineering', PSE_KEY, 'ROADMAP'],
      ]);
      expect((await pseRoadmap(fresh.id)).items).toHaveLength(40);
      const second = await prisma.$transaction(
        (tx) => copyCurriculum(tx, fresh.id, full),
        { timeout: 120_000 },
      );
      expect(second).toMatchObject({ roadmaps: 0, items: 0 });
      // An existing workspace gets a roadmap published later through the same copy (Restore).
      await prisma.$transaction(
        (tx) => copyCurriculum(tx, other.id, practiceBundle),
        {
          timeout: 120_000,
        },
      );
      const added = await prisma.$transaction(
        (tx) => copyCurriculum(tx, other.id, full),
        { timeout: 120_000 },
      );
      expect(added).toMatchObject({ roadmaps: 1, items: 40 });
    }, 120_000);

    it('an item is scheduled through the plan, and the block leads back to it', async () => {
      const roadmap = await pseRoadmap();
      const item = roadmap.items[11];
      const input = {
        title: item.title,
        category: 'TECHNICAL',
        priority: 2,
        day: '2026-12-04',
        endDay: '2026-12-04',
        startLocal: '09:00',
        endLocal: '10:30',
        target: `lesson:${item.id}`,
      };
      const saved = await saveBlock(user, input, false);
      const block = await prisma.timeBlock.findUniqueOrThrow({
        where: { id: saved.id },
      });
      expect(block).toMatchObject({
        roadmapItemId: item.id,
        dsaProblemId: null,
        category: 'TECHNICAL',
      });
      expect(await blockTargets(user, [block])).toEqual({
        [block.id]: {
          href: `/roadmap/${roadmap.id}?section=${encodeURIComponent(item.section)}#item-${item.id}`,
          label: 'Open the item',
          // Named as the screen names it, without "PSE-12 · " (WI-159, X).
          title: 'Unfamiliar repository bug squash',
        },
      });
      expect(item.title).toBe('PSE-12 · Unfamiliar repository bug squash');
      // Scheduling changes nothing on the item, and another owner cannot use it.
      expect(
        (await prisma.roadmapItem.findUniqueOrThrow({ where: { id: item.id } }))
          .status,
      ).toBe('DONE');
      await expect(saveBlock(other, input, false)).rejects.toThrow(
        'Lesson not found',
      );
      expect(await blockTargets(other, [block])).toEqual({});
    });
  },
);
