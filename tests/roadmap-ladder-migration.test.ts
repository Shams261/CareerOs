import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const previous = '20261207000000_pattern_completion';
const target = '20261208000000_roadmap_revision';
describe.skipIf(!url)('WI-159 roadmap revision upgrade', () => {
  it('upgrades a workspace from the release before it without touching a row, and switches nothing on', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = `rr_${randomUUID().replaceAll('-', '')}`;
    try {
      await client.query(`SET TimeZone TO 'UTC'`);
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      const all = (await readdir('prisma/migrations'))
        .filter((d) => !d.endsWith('.toml'))
        .sort();
      expect(all.indexOf(target)).toBe(all.indexOf(previous) + 1);
      for (const m of all.slice(0, all.indexOf(target)))
        await client.query(
          await readFile(`prisma/migrations/${m}/migration.sql`, 'utf8'),
        );
      // A workspace as the release before WI-159 left it: a roadmap with a done item on the old
      // 7/14/30/60 schedule, a revised one and one not started.
      await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now());
        INSERT INTO "Roadmap" (id,"userId",title,curriculum,"updatedAt") VALUES ('r','u','Backend engineering',true,now());
        INSERT INTO "RoadmapItem" (id,"userId","roadmapId",section,title,status,"completedAt","nextRevisionAt","revisionStage","lastRevisedAt","updatedAt") VALUES
          ('i1','u','r','Week 1','HTTP caching','DONE','2026-11-20T17:00:00Z','2026-11-27',1,NULL,now()),
          ('i2','u','r','Week 1','ETags','DONE','2026-11-01T17:00:00Z','2026-11-29',2,'2026-11-15T17:00:00Z',now()),
          ('i3','u','r','Week 2','Idempotency','NOT_STARTED',NULL,NULL,0,NULL,now());`);
      const rows = () =>
        client.query(
          `SELECT row_to_json(i)::text AS row FROM (SELECT id,status,"completedAt","nextRevisionAt","revisionStage","lastRevisedAt",title FROM "RoadmapItem") i UNION ALL SELECT row_to_json(r)::text FROM (SELECT id,title,curriculum FROM "Roadmap") r ORDER BY 1`,
        );
      const before = (await rows()).rows;
      await client.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      // Additive: every old field as it was; the old dates are the record, never rewritten.
      expect((await rows()).rows).toEqual(before);
      // No roadmap is switched on by the migration: the owner turns it on (ADR-040).
      expect(
        (await client.query(`SELECT "revisionOn" FROM "Roadmap"`)).rows,
      ).toEqual([{ revisionOn: false }]);
      // No item has a ladder yet; the outcomes start empty, never null.
      expect(
        (
          await client.query(
            `SELECT id, "revisionStartedOn", "revisionOutcomes" FROM "RoadmapItem" ORDER BY id`,
          )
        ).rows,
      ).toEqual([
        { id: 'i1', revisionStartedOn: null, revisionOutcomes: [] },
        { id: 'i2', revisionStartedOn: null, revisionOutcomes: [] },
        { id: 'i3', revisionStartedOn: null, revisionOutcomes: [] },
      ]);
      await expect(
        client.query(
          `UPDATE "RoadmapItem" SET "revisionOutcomes" = NULL WHERE id = 'i1'`,
        ),
      ).rejects.toThrow(/null value/);
      // The release before it still writes: a new roadmap and item without the new columns.
      await client.query(`
        INSERT INTO "Roadmap" (id,"userId",title,"updatedAt") VALUES ('r2','u','Mine',now());
        INSERT INTO "RoadmapItem" (id,"userId","roadmapId",section,title,"updatedAt") VALUES ('i4','u','r2','S','New',now());`);
      expect(
        (
          await client.query(
            `SELECT r."revisionOn", i."revisionOutcomes" FROM "RoadmapItem" i JOIN "Roadmap" r ON r.id = i."roadmapId" WHERE i.id = 'i4'`,
          )
        ).rows,
      ).toEqual([{ revisionOn: false, revisionOutcomes: [] }]);
    } finally {
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      await client.end();
    }
  });
});
