import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const previous = '20261209000000_rumi_agent';
const target = '20261212000000_practice_phase_marks';
const rows = async (client: Client, sql: string) =>
  (await client.query(sql)).rows;
describe.skipIf(!url)('WI-168 Practice marks per phase upgrade', () => {
  it('expands every mark into the phases its pattern is shown in, keeping its date, and keeps the old release writing', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = `pp_${randomUUID().replaceAll('-', '')}`;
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
      // A workspace as the release before WI-168 left it. Owner u marked:
      // - Two Pointers (tP): problems in Essentials and Variations, a hidden one in Advanced
      //   and an unclassified one: Essentials and Variations;
      // - Sliding Window (tS): problems in Variations only: Variations, no Essentials;
      // - Foundations (tF): lessons alone in the DSA curriculum: Essentials;
      // - Practical Coding (tC): lessons alone, shown in Advanced: Advanced;
      // - an owner's own topic (tO) with no problem or lesson: Essentials.
      // Owner v marked Two Pointers too, with no problem of their own: Essentials.
      await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now()), ('v','v@example.com','V',now());
        INSERT INTO "DsaTopic" (id,name,"updatedAt") VALUES
          ('tP','Two Pointers',now()), ('tS','Sliding Window',now()), ('tF','Foundations',now()),
          ('tC','Practical Coding',now()), ('tO','My own topic',now()), ('tX','Unmarked',now());
        UPDATE "User" SET "currentDsaTopicId" = 'tP' WHERE id = 'u';
        INSERT INTO "DsaProblem" (id,"userId",title,platform,"problemUrl",difficulty,"topicId",phase,"hiddenAt","updatedAt") VALUES
          ('p1','u','A','LeetCode','','EASY','tP','ESSENTIALS',NULL,now()),
          ('p2','u','B','LeetCode','','EASY','tP','ESSENTIALS',NULL,now()),
          ('p3','u','C','LeetCode','','MEDIUM','tP','VARIATIONS',NULL,now()),
          ('p4','u','D','LeetCode','','HARD','tP','ADVANCED',now(),now()),
          ('p5','u','E','LeetCode','','HARD','tP',NULL,NULL,now()),
          ('s1','u','F','LeetCode','','MEDIUM','tS','VARIATIONS',NULL,now()),
          ('x1','u','G','LeetCode','','EASY','tX','ADVANCED',NULL,now());
        INSERT INTO "Roadmap" (id,"userId",title,key,"updatedAt") VALUES ('r','u','DSA','dsa-patterns',now()), ('r2','u','Other',NULL,now());
        INSERT INTO "RoadmapItem" (id,"userId","roadmapId",section,title,"dsaTopicId","practiceRole","updatedAt") VALUES
          ('i1','u','r','Foundations','Complexity','tF','CONCEPT',now()),
          ('i2','u','r','Practical','Rate limiter','tC','EXERCISE',now()),
          ('i3','u','r','Two Pointers','Reference','tO','QUESTION',now()),
          ('i4','u','r2','Elsewhere','Not the curriculum','tO','CONCEPT',now());
        INSERT INTO "PatternCompletion" ("userId","topicId","completedAt") VALUES
          ('u','tP','2026-12-01T10:00:00Z'), ('u','tS','2026-12-02T10:00:00Z'),
          ('u','tF','2026-12-03T10:00:00Z'), ('u','tC','2026-12-04T10:00:00Z'),
          ('u','tO','2026-12-05T10:00:00Z'), ('v','tP','2026-12-06T10:00:00Z');`);
      const keep = `SELECT row_to_json(p)::text AS row FROM "DsaProblem" p UNION ALL SELECT row_to_json(i)::text FROM "RoadmapItem" i UNION ALL SELECT row_to_json(t)::text FROM "DsaTopic" t ORDER BY 1`;
      const before = await rows(client, keep);
      const users = await rows(
        client,
        `SELECT id, "currentDsaTopicId" FROM "User" ORDER BY id`,
      );
      await client.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      // Nothing else is touched; the current pattern stays, with no phase (where it is worked).
      expect(await rows(client, keep)).toEqual(before);
      expect(
        await rows(
          client,
          `SELECT id, "currentDsaTopicId" FROM "User" ORDER BY id`,
        ),
      ).toEqual(users);
      expect(
        await rows(
          client,
          `SELECT count(*)::int AS n FROM "User" WHERE "currentDsaPhase" IS NOT NULL`,
        ),
      ).toEqual([{ n: 0 }]);
      const marks = async () =>
        (
          await rows(
            client,
            `SELECT "userId", "topicId", phase::text, "completedAt" FROM "PatternCompletion" ORDER BY 1, 2, 3`,
          )
        ).map((r) => ({ ...r, completedAt: r.completedAt.toISOString() }));
      expect(await marks()).toEqual([
        {
          userId: 'u',
          topicId: 'tC',
          phase: 'ADVANCED',
          completedAt: '2026-12-04T10:00:00.000Z',
        },
        {
          userId: 'u',
          topicId: 'tF',
          phase: 'ESSENTIALS',
          completedAt: '2026-12-03T10:00:00.000Z',
        },
        {
          userId: 'u',
          topicId: 'tO',
          phase: 'ESSENTIALS',
          completedAt: '2026-12-05T10:00:00.000Z',
        },
        {
          userId: 'u',
          topicId: 'tP',
          phase: 'ESSENTIALS',
          completedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          userId: 'u',
          topicId: 'tP',
          phase: 'VARIATIONS',
          completedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          userId: 'u',
          topicId: 'tS',
          phase: 'VARIATIONS',
          completedAt: '2026-12-02T10:00:00.000Z',
        },
        {
          userId: 'v',
          topicId: 'tP',
          phase: 'ESSENTIALS',
          completedAt: '2026-12-06T10:00:00.000Z',
        },
      ]);
      // The temporary table is gone.
      expect(
        await rows(
          client,
          `SELECT count(*)::int AS n FROM pg_class WHERE relname = 'wi168_shown'`,
        ),
      ).toEqual([{ n: 0 }]);
      // The release before WI-168 inserts a mark without a phase: it reads Essentials.
      await client.query(
        `INSERT INTO "PatternCompletion" ("userId","topicId") VALUES ('u','tX')`,
      );
      expect(
        await rows(
          client,
          `SELECT phase::text FROM "PatternCompletion" WHERE "topicId" = 'tX'`,
        ),
      ).toEqual([{ phase: 'ESSENTIALS' }]);
      // One mark per owner, pattern and phase; a phase is never null.
      await client.query(
        `INSERT INTO "PatternCompletion" ("userId","topicId",phase) VALUES ('u','tX','ADVANCED')`,
      );
      await expect(
        client.query(
          `INSERT INTO "PatternCompletion" ("userId","topicId",phase) VALUES ('u','tX','ADVANCED')`,
        ),
      ).rejects.toThrow(/duplicate key/);
      await expect(
        client.query(
          `INSERT INTO "PatternCompletion" ("userId","topicId",phase) VALUES ('u','tX',NULL)`,
        ),
      ).rejects.toThrow(/null value/);
      // Its Not done by owner and pattern clears every phase, as before.
      await client.query(
        `DELETE FROM "PatternCompletion" WHERE "userId" = 'u' AND "topicId" = 'tX'`,
      );
      // The current phase is one of the three, or none.
      await client.query(
        `UPDATE "User" SET "currentDsaPhase" = 'VARIATIONS' WHERE id = 'u'`,
      );
      await expect(
        client.query(
          `UPDATE "User" SET "currentDsaPhase" = 'LATER' WHERE id = 'u'`,
        ),
      ).rejects.toThrow(/invalid input value/);
      // Marks go with their owner and their pattern.
      await client.query(`DELETE FROM "User" WHERE id = 'v'`);
      await client.query(`DELETE FROM "DsaTopic" WHERE id = 'tO'`);
      expect(
        await rows(
          client,
          `SELECT count(*)::int AS n FROM "PatternCompletion" WHERE "userId" = 'v' OR "topicId" = 'tO'`,
        ),
      ).toEqual([{ n: 0 }]);
    } finally {
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });
});
