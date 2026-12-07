import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const previous = '20261206000000_any_person';
const target = '20261207000000_pattern_completion';
describe.skipIf(!url)('WI-155 pattern completion upgrade', () => {
  it('upgrades a workspace from the release before it without touching a row, and holds the new rules', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = `pc_${randomUUID().replaceAll('-', '')}`;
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
      // A workspace as the release before WI-155 left it: a current pattern, a problem with a
      // ladder in the old words, an attempt.
      await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now()), ('v','v@example.com','V',now());
        INSERT INTO "DsaTopic" (id,name,"updatedAt") VALUES ('t','Arrays & Hashing',now()), ('t2','Two Pointers',now());
        UPDATE "User" SET "currentDsaTopicId" = 't' WHERE id = 'u';
        INSERT INTO "DsaProblem" (id,"userId",title,platform,"problemUrl",difficulty,"topicId","attemptsCount","revisionStartedOn","revisionOutcomes","revisionStage","nextRevisionAt","updatedAt")
          VALUES ('p','u','Two Sum','LeetCode','https://leetcode.com/problems/two-sum/','EASY','t',1,'2026-11-01','{revised,missed}',2,'2026-11-15',now());
        INSERT INTO "DsaAttempt" (id,"userId","problemId","requestId","attemptedAt","confidenceAfter","solvedIndependently") VALUES ('a','u','p','r1','2026-11-01T12:00:00Z','YELLOW','PARTIAL');`);
      const before = (
        await client.query(
          `SELECT row_to_json(p)::text AS row FROM "DsaProblem" p UNION ALL SELECT row_to_json(a)::text FROM "DsaAttempt" a UNION ALL SELECT row_to_json(u)::text FROM "User" u ORDER BY 1`,
        )
      ).rows;
      await client.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      // Additive: every row as it was, the old ladder words included (read, never rewritten).
      expect(
        (
          await client.query(
            `SELECT row_to_json(p)::text AS row FROM "DsaProblem" p UNION ALL SELECT row_to_json(a)::text FROM "DsaAttempt" a UNION ALL SELECT row_to_json(u)::text FROM "User" u ORDER BY 1`,
          )
        ).rows,
      ).toEqual(before);
      expect(
        (
          await client.query(
            `SELECT count(*)::int AS n FROM "PatternCompletion"`,
          )
        ).rows[0].n,
      ).toBe(0);
      // One mark per owner and pattern; the date is filled in.
      await client.query(
        `INSERT INTO "PatternCompletion" ("userId","topicId") VALUES ('u','t'), ('v','t'), ('u','t2')`,
      );
      await expect(
        client.query(
          `INSERT INTO "PatternCompletion" ("userId","topicId") VALUES ('u','t')`,
        ),
      ).rejects.toThrow(/duplicate key/);
      expect(
        (
          await client.query(
            `SELECT count(*)::int AS n FROM "PatternCompletion" WHERE "completedAt" IS NOT NULL`,
          )
        ).rows[0].n,
      ).toBe(3);
      // A mark needs its owner and its pattern, and goes with either.
      await expect(
        client.query(
          `INSERT INTO "PatternCompletion" ("userId","topicId") VALUES ('nobody','t')`,
        ),
      ).rejects.toThrow(/foreign key/);
      await client.query(`DELETE FROM "User" WHERE id = 'v'`);
      await client.query(`DELETE FROM "DsaTopic" WHERE id = 't2'`);
      expect(
        (
          await client.query(
            `SELECT "userId", "topicId" FROM "PatternCompletion" ORDER BY 1, 2`,
          )
        ).rows,
      ).toEqual([{ userId: 'u', topicId: 't' }]);
    } finally {
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });
});
