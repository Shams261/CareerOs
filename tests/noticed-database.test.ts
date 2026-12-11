import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));

const url = process.env.TEST_DATABASE_URL;

const target = '20261027180000_rumi_noticed';
describe.skipIf(!url)('WI-043 noticed answers upgrade', () => {
  it('adds answers with a known kind, one per card and owner', async () => {
    const pg = new Client({ connectionString: url });
    await pg.connect();
    const schema = `noticed_${randomUUID().replaceAll('-', '')}`;
    try {
      await pg.query(`SET TimeZone TO 'UTC'`);
      await pg.query(`CREATE SCHEMA "${schema}"`);
      await pg.query(`SET search_path TO "${schema}"`);
      const all = (await readdir('prisma/migrations'))
        .filter((d) => !d.endsWith('.toml'))
        .sort();
      expect(all).toContain(target);
      for (const m of all.slice(0, all.indexOf(target)))
        await pg.query(
          await readFile(`prisma/migrations/${m}/migration.sql`, 'utf8'),
        );
      await pg.query(
        `INSERT INTO "User" (id,email,name,"updatedAt") VALUES ('u','u@example.com','U',now())`,
      );
      await pg.query(
        await readFile(`prisma/migrations/${target}/migration.sql`, 'utf8'),
      );
      await pg.query(
        `INSERT INTO "NoticedAnswer" (id,"userId",key,kind,"hiddenUntil","dismissedAt","updatedAt") VALUES ('a','u','idle:dsa','idle','2026-11-03',now(),now())`,
      );
      await expect(
        pg.query(
          `INSERT INTO "NoticedAnswer" (id,"userId",key,kind,"hiddenUntil","updatedAt") VALUES ('b','u','idle:dsa','idle','2026-11-03',now())`,
        ),
      ).rejects.toThrow();
      await expect(
        pg.query(
          `INSERT INTO "NoticedAnswer" (id,"userId",key,kind,"hiddenUntil","updatedAt") VALUES ('c','u','x:y','mood','2026-11-03',now())`,
        ),
      ).rejects.toThrow();
      await pg.query(`DELETE FROM "User" WHERE id = 'u'`);
      expect(
        (await pg.query(`SELECT count(*)::int AS n FROM "NoticedAnswer"`))
          .rows[0].n,
      ).toBe(0);
    } finally {
      await pg.query('SET search_path TO public');
      await pg.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await pg.end();
    }
  });
});
