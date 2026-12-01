import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const target = '20261201000000_practice_workspace';
describe.skipIf(!url)(
  'WI-146 to WI-147 upgrade (the Practice workspace)',
  () => {
    it('adds only empty columns: every existing row keeps its values and stays valid', async () => {
      const client = new Client({ connectionString: url });
      await client.connect();
      const schema = `practice_upgrade_${randomUUID().replaceAll('-', '')}`;
      try {
        await client.query(`SET TimeZone TO 'UTC'`);
        await client.query(`CREATE SCHEMA "${schema}"`);
        await client.query(`SET search_path TO "${schema}"`);
        const all = (await readdir('prisma/migrations'))
          .filter((d) => !d.endsWith('.toml'))
          .sort();
        expect(all).toContain(target);
        for (const m of all.slice(0, all.indexOf(target)))
          await client.query(
            await readFile(`prisma/migrations/${m}/migration.sql`, 'utf8'),
          );
        await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now());
        INSERT INTO "DsaTopic" (id,name,"updatedAt") VALUES ('t','Upgrade topic',now());
        INSERT INTO "DsaProblem" (id,"userId",title,platform,"problemUrl",difficulty,"topicId",confidence,"attemptsCount","hiddenAt","revisionOutcomes","updatedAt")
          VALUES ('p','u','Two Sum','LeetCode','https://leetcode.com/problems/two-sum/','EASY','t','GREEN',2,now(),'{missed,missed,missed}',now());
        INSERT INTO "Roadmap" (id,"userId",title,curriculum,"updatedAt") VALUES ('r','u','DSA patterns',true,now());
        INSERT INTO "RoadmapItem" (id,"userId","roadmapId",section,title,slug,status,"completedAt","dsaProblemId","updatedAt")
          VALUES ('i','u','r','Arrays','1. Two Sum','core-1','DONE',now(),'p',now());
        INSERT INTO "DailyPlan" (id,"userId",date,"updatedAt") VALUES ('d','u','2026-12-01',now());
        INSERT INTO "TimeBlock" (id,"dailyPlanId",title,category,"plannedStart","plannedEnd","updatedAt")
          VALUES ('b','d','DSA practice','DSA','2026-12-01T14:00:00Z','2026-12-01T15:00:00Z',now());`);
        await client.query(
          await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
        );
        expect(
          (
            await client.query(
              `SELECT title, confidence, "attemptsCount", "hiddenAt" IS NOT NULL AS hidden, "revisionOutcomes", phase, techniques, "curriculumOrder" FROM "DsaProblem"`,
            )
          ).rows,
        ).toEqual([
          {
            title: 'Two Sum',
            confidence: 'GREEN',
            attemptsCount: 2,
            hidden: true,
            revisionOutcomes: ['missed', 'missed', 'missed'],
            phase: null,
            techniques: [],
            curriculumOrder: null,
          },
        ]);
        expect(
          (await client.query(`SELECT title, key, surface FROM "Roadmap"`))
            .rows,
        ).toEqual([{ title: 'DSA patterns', key: null, surface: 'ROADMAP' }]);
        expect(
          (
            await client.query(
              `SELECT status, "dsaProblemId", "practiceRole" FROM "RoadmapItem"`,
            )
          ).rows,
        ).toEqual([{ status: 'DONE', dsaProblemId: 'p', practiceRole: null }]);
        expect(
          (
            await client.query(
              `SELECT title, "dsaProblemId", "roadmapItemId", "interviewRoundId" FROM "TimeBlock"`,
            )
          ).rows,
        ).toEqual([
          {
            title: 'DSA practice',
            dsaProblemId: null,
            roadmapItemId: null,
            interviewRoundId: null,
          },
        ]);
        // One target at most, and one keyed roadmap per owner.
        await client.query(`UPDATE "TimeBlock" SET "dsaProblemId" = 'p'`);
        await expect(
          client.query(`UPDATE "TimeBlock" SET "roadmapItemId" = 'i'`),
        ).rejects.toThrow(/time_block_one_target/);
        await client.query(`UPDATE "Roadmap" SET key = 'dsa-patterns'`);
        await expect(
          client.query(
            `INSERT INTO "Roadmap" (id,"userId",title,key,"updatedAt") VALUES ('r2','u','Copy','dsa-patterns',now())`,
          ),
        ).rejects.toThrow(/Roadmap_userId_key_key/);
        // Deleting the target forgets the link and keeps the block.
        await client.query(`DELETE FROM "RoadmapItem"`);
        await client.query(`DELETE FROM "DsaProblem"`);
        expect(
          (await client.query(`SELECT "dsaProblemId" FROM "TimeBlock"`)).rows,
        ).toEqual([{ dsaProblemId: null }]);
      } finally {
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        await client.end();
      }
    });
  },
);
