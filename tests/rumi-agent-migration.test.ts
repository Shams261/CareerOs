import { describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
const url = process.env.TEST_DATABASE_URL;
const previous = '20261208000000_roadmap_revision';
const target = '20261209000000_rumi_agent';
describe.skipIf(!url)('WI-162 Rumi agent upgrade', () => {
  it('upgrades a workspace from the release before it without touching a row, and the old release still writes', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = `ra_${randomUUID().replaceAll('-', '')}`;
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
      // A workspace as the release before WI-162 left it: an owner with a reminder switched off,
      // a conversation of two messages, a ledger row and a notification.
      await client.query(`
        INSERT INTO "User" (id,email,name,"remindWrap","updatedAt") VALUES ('u','u@example.com','U',false,now());
        INSERT INTO "AgentConversation" (id,"userId",title,"updatedAt") VALUES ('c','u','Today',now());
        INSERT INTO "AgentMessage" (id,"conversationId","userId",role,content,metadata) VALUES
          ('m1','c','u','USER','What is on today?',NULL),
          ('m2','c','u','ASSISTANT','Two goals.','{"actions":[]}');
        INSERT INTO "AiUsage" (id,"userId",feature,model,provider,"inputTokens","outputTokens","costMicros",outcome) VALUES
          ('a','u','AGENT_CHAT','m','p',100,20,5,'OK');
        INSERT INTO "NotificationLog" (id,"userId",type,title,body,"dedupeKey","scheduledFor") VALUES
          ('n','u','WEEKLY_REVIEW','Review','Close the week','k',now());`);
      const rows = () =>
        client.query(`
          SELECT row_to_json(x)::text AS row FROM (SELECT id,email,"remindPlan","remindWrap","practiceOn","jobsOn" FROM "User") x
          UNION ALL SELECT row_to_json(x)::text FROM (SELECT id,role,content,metadata FROM "AgentMessage") x
          UNION ALL SELECT row_to_json(x)::text FROM (SELECT id,"inputTokens","outputTokens",outcome,failure FROM "AiUsage") x
          UNION ALL SELECT row_to_json(x)::text FROM (SELECT id,type,title FROM "NotificationLog") x
          ORDER BY 1`);
      const before = (await rows()).rows;
      await client.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      // Additive: every old field as it was.
      expect((await rows()).rows).toEqual(before);
      // The new columns: the fifth reminder on, the brake off, the rest empty.
      expect(
        (
          await client.query(
            `SELECT "remindOwn", "rumiAsksFirst" FROM "User" WHERE id = 'u'`,
          )
        ).rows,
      ).toEqual([{ remindOwn: true, rumiAsksFirst: false }]);
      expect(
        (
          await client.query(
            `SELECT id, "requestId", "questionKey" FROM "AgentMessage" ORDER BY id`,
          )
        ).rows,
      ).toEqual([
        { id: 'm1', requestId: null, questionKey: null },
        { id: 'm2', requestId: null, questionKey: null },
      ]);
      expect(
        (await client.query(`SELECT "cachedTokens" FROM "AiUsage"`)).rows,
      ).toEqual([{ cachedTokens: null }]);
      // The release before it still writes: a message pair and a ledger row without the new
      // columns (many null request ids never collide).
      await client.query(`
        INSERT INTO "AgentMessage" (id,"conversationId","userId",role,content) VALUES
          ('m3','c','u','USER','And tomorrow?'), ('m4','c','u','ASSISTANT','One goal.');
        INSERT INTO "AiUsage" (id,"userId",feature,model,provider,"costMicros") VALUES ('a2','u','AGENT_CHAT','m','p',1);`);
      // One request id runs once per owner; another owner may use the same id.
      await client.query(
        `UPDATE "AgentMessage" SET "requestId" = 'r1' WHERE id = 'm1'`,
      );
      await expect(
        client.query(
          `UPDATE "AgentMessage" SET "requestId" = 'r1' WHERE id = 'm3'`,
        ),
      ).rejects.toThrow(/unique/);
      await client.query(`
        INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('v','v@example.com','V',now());
        INSERT INTO "AgentConversation" (id,"userId",title,"updatedAt") VALUES ('c2','v','Hi',now());
        INSERT INTO "AgentMessage" (id,"conversationId","userId",role,content,"requestId") VALUES ('m5','c2','v','USER','Hi','r1');`);
      // The new reminder type is usable once the migration has committed.
      await client.query(`
        INSERT INTO "NotificationLog" (id,"userId",type,title,body,"dedupeKey","scheduledFor") VALUES
          ('n2','u','REMINDER','Reminder','Call the recruiter','reminder:u:1',now() + interval '20 minutes');`);
      expect(
        (
          await client.query(
            `SELECT type FROM "NotificationLog" WHERE id = 'n2'`,
          )
        ).rows,
      ).toEqual([{ type: 'REMINDER' }]);
    } finally {
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      await client.end();
    }
  });
});
