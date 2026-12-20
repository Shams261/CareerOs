import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { currentStudy, partKey } from '../src/features/roadmap/domain';
import {
  partMarks,
  setPartComplete,
  startPart,
} from '../src/features/roadmap/service';

/**
 * WI-184 (the owner's ask of 2026-12-20): a roadmap part has Practice's Start and Mark done.
 * Start makes it the current study; Mark done is the owner's mark and changes no item.
 */
const at = (n: number) => new Date(`2026-12-0${n}T12:00:00Z`);
const item = (id: string, section: string, status = 'NOT_STARTED', n = 1) => ({
  id,
  title: id,
  section,
  status: status as 'NOT_STARTED' | 'DONE',
  priority: 2,
  ordering: n,
  createdAt: at(n),
  completedAt: null,
  lastRevisedAt: null,
});
const roadmap = () => {
  const items = [
    item('a1', 'A', 'DONE', 1),
    item('a2', 'A', 'NOT_STARTED', 2),
    item('b1', 'B', 'NOT_STARTED', 3),
    item('c1', 'C', 'NOT_STARTED', 4),
  ];
  return {
    id: 'r',
    title: 'Backend',
    archivedAt: null,
    key: null,
    surface: 'ROADMAP',
    next: { id: 'a2', title: 'a2', section: 'A' },
    items,
    sections: [
      { name: 'A', total: 2, done: 1 },
      { name: 'B', total: 1, done: 0 },
      { name: 'C', total: 1, done: 0 },
    ],
  };
};

describe('the current study on Roadmap, with the owner’s marks (WI-184)', () => {
  const none = new Set<string>();
  it('is the roadmap’s next item when nothing was chosen or marked', () => {
    expect(currentStudy([roadmap()])).toMatchObject({
      part: 'A',
      partIndex: 0,
      done: 1,
      total: 2,
      next: { id: 'a2' },
    });
  });
  it('is the part Start was pressed on, at that part’s next item', () => {
    const s = currentStudy([roadmap()], new Map(), {
      marked: none,
      current: { roadmapId: 'r', part: 'C' },
    });
    expect(s).toMatchObject({ part: 'C', partIndex: 2, next: { id: 'c1' } });
    expect(s?.href).toContain('#item-c1');
  });
  it('passes over a part marked done, and a chosen part once it is marked', () => {
    const marked = new Set([partKey('r', 'A')]);
    expect(
      currentStudy([roadmap()], new Map(), { marked, current: null }),
    ).toMatchObject({ part: 'B', next: { id: 'b1' } });
    expect(
      currentStudy([roadmap()], new Map(), {
        marked,
        current: { roadmapId: 'r', part: 'A' },
      }),
    ).toMatchObject({ part: 'B' });
    // A chosen part of another, archived or unknown roadmap is not followed.
    expect(
      currentStudy([roadmap()], new Map(), {
        marked: none,
        current: { roadmapId: 'gone', part: 'C' },
      }),
    ).toMatchObject({ part: 'A' });
  });
  it('keeps the next item when every part left is marked done', () => {
    const marked = new Set(['A', 'B', 'C'].map((s) => partKey('r', s)));
    expect(
      currentStudy([roadmap()], new Map(), { marked, current: null }),
    ).toMatchObject({ part: 'A', next: { id: 'a2' } });
  });
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)(
  'a roadmap part’s Start and Mark done (PostgreSQL)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const owners: string[] = [];
    async function owner() {
      const u = { id: `part-${randomUUID()}`, timezone: 'America/Toronto' };
      owners.push(u.id);
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'Asha' },
      });
      const r = await prisma.roadmap.create({
        data: {
          userId: u.id,
          title: 'Backend',
          items: {
            create: [
              { userId: u.id, title: 'Indexes', section: '01 · Storage' },
              { userId: u.id, title: 'Queues', section: '02 · Messaging' },
            ],
          },
        },
      });
      return { u, r };
    }
    afterAll(async () => {
      await prisma.user.deleteMany({ where: { id: { in: owners } } });
      await prisma.$disconnect();
    });

    it('Start sets the part in study; Mark done is a mark that changes no item and can be taken back', async () => {
      const { u, r } = await owner();
      const before = JSON.stringify(
        await prisma.roadmapItem.findMany({ where: { roadmapId: r.id } }),
      );
      await startPart(u, { id: r.id, part: '02 · Messaging' });
      expect((await partMarks(u)).current).toEqual({
        roadmapId: r.id,
        part: '02 · Messaging',
      });
      // Marked done twice is one mark; the part in study is no longer the one marked.
      await setPartComplete(u, {
        id: r.id,
        part: '02 · Messaging',
        complete: true,
      });
      await setPartComplete(u, {
        id: r.id,
        part: '02 · Messaging',
        complete: true,
      });
      const marks = await partMarks(u);
      expect([...marks.marked]).toEqual([partKey(r.id, '02 · Messaging')]);
      expect(marks.current).toBeNull();
      expect(
        JSON.stringify(
          await prisma.roadmapItem.findMany({ where: { roadmapId: r.id } }),
        ),
      ).toBe(before);
      await setPartComplete(u, {
        id: r.id,
        part: '02 · Messaging',
        complete: false,
      });
      expect((await partMarks(u)).marked.size).toBe(0);
    });

    it('refuses another owner’s roadmap and a part that is not one of its parts', async () => {
      const { u } = await owner();
      const other = await owner();
      await expect(
        startPart(u, { id: other.r.id, part: '01 · Storage' }),
      ).rejects.toThrow('Roadmap no longer exists');
      await expect(
        setPartComplete(u, {
          id: other.r.id,
          part: '01 · Storage',
          complete: true,
        }),
      ).rejects.toThrow('Roadmap no longer exists');
      await expect(
        startPart(other.u, { id: other.r.id, part: 'No such part' }),
      ).rejects.toThrow('That part no longer exists');
      expect(await prisma.roadmapPartCompletion.count()).toBe(
        await prisma.roadmapPartCompletion.count({
          where: { userId: { notIn: [u.id, other.u.id] } },
        }),
      );
    });

    it('the migration is additive: the release before it runs on, and a deleted roadmap takes its marks', async () => {
      const pg = new Client({ connectionString: url });
      await pg.connect();
      const schema = `pm_${randomUUID().replaceAll('-', '')}`;
      const target = '20261220000000_roadmap_part_marks';
      try {
        await pg.query(`SET TimeZone TO 'UTC'`);
        await pg.query(`CREATE SCHEMA "${schema}"`);
        await pg.query(`SET search_path TO "${schema}"`);
        const all = (await readdir('prisma/migrations'))
          .filter((d) => !d.endsWith('.toml'))
          .sort();
        expect(all.at(-1)).toBe(target);
        expect(all.at(-2)).toBe('20261216000000_one_goal');
        for (const m of all.slice(0, -1))
          await pg.query(
            await readFile(`prisma/migrations/${m}/migration.sql`, 'utf8'),
          );
        await pg.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now());
        INSERT INTO "Roadmap" (id,"userId",title,"updatedAt") VALUES ('r','u','Backend',now());`);
        const before = (
          await pg.query(`SELECT row_to_json(u)::text AS row FROM "User" u`)
        ).rows[0].row as string;
        await pg.query(
          await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
        );
        const after = JSON.parse(
          (await pg.query(`SELECT row_to_json(u)::text AS row FROM "User" u`))
            .rows[0].row,
        );
        expect(after.currentRoadmapId).toBeNull();
        expect(after.currentRoadmapPart).toBeNull();
        delete after.currentRoadmapId;
        delete after.currentRoadmapPart;
        expect(after).toEqual(JSON.parse(before));
        await pg.query(
          `INSERT INTO "RoadmapPartCompletion" ("userId","roadmapId",section) VALUES ('u','r','01')`,
        );
        await expect(
          pg.query(
            `INSERT INTO "RoadmapPartCompletion" ("userId","roadmapId",section) VALUES ('u','r','01')`,
          ),
        ).rejects.toThrow();
        await pg.query(`DELETE FROM "Roadmap" WHERE id = 'r'`);
        expect(
          (
            await pg.query(
              `SELECT count(*)::int AS n FROM "RoadmapPartCompletion"`,
            )
          ).rows[0].n,
        ).toBe(0);
      } finally {
        await pg.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        await pg.end();
      }
    });
  },
);
