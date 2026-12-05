import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const target = '20261204000000_week_goals';
describe.skipIf(!url)('WI-152 week goals upgrade', () => {
  it('keeps every priority, gives it its week, and holds the new rules', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = `week_${randomUUID().replaceAll('-', '')}`;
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
      // A workspace as the release before WI-152 left it: a review with two priorities for the
      // week after it, a goal, a planned block.
      await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now());
        INSERT INTO "Goal" (id,"userId",title,category,"updatedAt") VALUES ('g','u','Offer','Career',now());
        INSERT INTO "WeeklyReview" (id,"userId","weekStart","updatedAt") VALUES ('r','u','2026-11-23',now());
        INSERT INTO "WeeklyPriority" (id,"userId","reviewId",title,target,"targetUnit",ordering,"completedAt","goalId","updatedAt") VALUES
          ('p1','u','r','Finish trees',NULL,NULL,0,'2026-12-01T12:00:00Z',NULL,now()),
          ('p2','u','r','Applications',5,'applications',1,NULL,'g',now());
        INSERT INTO "DailyPlan" (id,"userId",date,"updatedAt") VALUES ('d','u','2026-12-04',now());
        INSERT INTO "TimeBlock" (id,"dailyPlanId",title,category,"plannedStart","plannedEnd","updatedAt") VALUES ('b','d','DSA','DSA','2026-12-04T12:30:00Z','2026-12-04T14:00:00Z',now());`);
      await client.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      // Nothing is lost or rewritten; each priority is a listed goal of the week after its review.
      expect(
        (
          await client.query(
            `SELECT id, title, target, "targetUnit", ordering, "completedAt" IS NOT NULL AS done, "goalId", "reviewId",
               "weekStart"::text AS week, listed, day, "startCount", independent, "settledAt", "dsaProblemId", "roadmapItemId"
             FROM "WeeklyPriority" ORDER BY ordering`,
          )
        ).rows,
      ).toEqual([
        {
          id: 'p1',
          title: 'Finish trees',
          target: null,
          targetUnit: null,
          ordering: 0,
          done: true,
          goalId: null,
          reviewId: 'r',
          week: '2026-11-30',
          listed: true,
          day: null,
          startCount: 0,
          independent: false,
          settledAt: null,
          dsaProblemId: null,
          roadmapItemId: null,
        },
        {
          id: 'p2',
          title: 'Applications',
          target: 5,
          targetUnit: 'applications',
          ordering: 1,
          done: false,
          goalId: 'g',
          reviewId: 'r',
          week: '2026-11-30',
          listed: true,
          day: null,
          startCount: 0,
          independent: false,
          settledAt: null,
          dsaProblemId: null,
          roadmapItemId: null,
        },
      ]);
      expect(
        (await client.query(`SELECT "weekGoalId" FROM "TimeBlock"`)).rows,
      ).toEqual([{ weekGoalId: null }]);
      expect(
        (await client.query(`SELECT "activeGoalId" FROM "User"`)).rows,
      ).toEqual([{ activeGoalId: null }]);
      // The release before this one still writes a priority through its review, with no week.
      await client.query(
        `INSERT INTO "WeeklyPriority" (id,"userId","reviewId",title,ordering,"updatedAt") VALUES ('old','u','r','From the old release',2,now())`,
      );
      // A goal needs no review any more.
      await client.query(
        `INSERT INTO "WeeklyPriority" (id,"userId",title,ordering,"weekStart",day,"updatedAt") VALUES ('new','u','Maths',3,'2026-11-30','2026-12-04',now())`,
      );
      await client.query(
        `INSERT INTO "WeekGoalEntry" (id,"userId","weekGoalId",day,count,"requestId") VALUES ('e','u','new','2026-12-04',2,'r1')`,
      );
      const refuses = (sql: string) =>
        expect(client.query(sql)).rejects.toThrow();
      // A week starts on a Monday; a day belongs to its week; units are at least one; a
      // submission is written once.
      await refuses(
        `INSERT INTO "WeeklyPriority" (id,"userId",title,ordering,"weekStart","updatedAt") VALUES ('x1','u','t',9,'2026-12-01',now())`,
      );
      await refuses(
        `INSERT INTO "WeeklyPriority" (id,"userId",title,ordering,"weekStart",day,"updatedAt") VALUES ('x2','u','t',9,'2026-11-30','2026-12-07',now())`,
      );
      await refuses(
        `INSERT INTO "WeeklyPriority" (id,"userId",title,ordering,day,"updatedAt") VALUES ('x3','u','t',9,'2026-12-04',now())`,
      );
      await refuses(
        `INSERT INTO "WeekGoalEntry" (id,"userId","weekGoalId",day,count,"requestId") VALUES ('e0','u','new','2026-12-04',0,'r2')`,
      );
      await refuses(
        `INSERT INTO "WeekGoalEntry" (id,"userId","weekGoalId",day,count,"requestId") VALUES ('e2','u','new','2026-12-05',1,'r1')`,
      );
      // Deleting a goal takes its logged units and leaves its blocks.
      await client.query(
        `UPDATE "TimeBlock" SET "weekGoalId" = 'new' WHERE id = 'b'`,
      );
      await client.query(`DELETE FROM "WeeklyPriority" WHERE id = 'new'`);
      expect(
        (await client.query(`SELECT count(*)::int AS n FROM "WeekGoalEntry"`))
          .rows[0].n,
      ).toBe(0);
      expect(
        (await client.query(`SELECT "weekGoalId" FROM "TimeBlock"`)).rows,
      ).toEqual([{ weekGoalId: null }]);
      // The chosen Target goes with its goal, never the other way.
      await client.query(`UPDATE "User" SET "activeGoalId" = 'g'`);
      await client.query(`DELETE FROM "Goal" WHERE id = 'g'`);
      expect(
        (await client.query(`SELECT "activeGoalId" FROM "User"`)).rows,
      ).toEqual([{ activeGoalId: null }]);
    } finally {
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      await client.end();
    }
  });
});
