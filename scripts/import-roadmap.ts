import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter, describeDatabase } from '../src/lib/database';
import { parseDatabaseSsl } from '../src/lib/database-ssl';
import { importBundle } from './lib/roadmap-import';
import { readBundle } from './lib/roadmap-bundle';

/**
 * pnpm roadmap:import <bundle.json> --confirm=<database>
 *
 * Imports a roadmap bundle into DATABASE_URL for the single owner, under the owner's row lock.
 * Safe to re-run: marks, attempts, notes, links and the owner's edited text are never
 * overwritten (see scripts/lib/roadmap-import.ts). It writes, so it needs --confirm=<database
 * name>, the same guard as `dsa:reconcile` and the timestamp repair (WI-158).
 */
async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const confirm = args
    .find((a) => a.startsWith('--confirm='))
    ?.slice('--confirm='.length);
  const url = process.env.DATABASE_URL;
  if (!file || !url) {
    console.error(
      'Usage: DATABASE_URL=… pnpm roadmap:import <bundle.json> --confirm=<database>',
    );
    process.exit(1);
  }
  const database = new URL(url).pathname.replace(/^\//, '');
  if (confirm !== database)
    throw new Error(
      `An import needs --confirm=${database} (the database this would change).`,
    );
  const read = readBundle(JSON.parse(readFileSync(file, 'utf8')));
  if (!read.ok)
    throw new Error(`Not a version 1 Silsila roadmap bundle: ${read.problem}`);
  const bundle = read.bundle;
  console.log(
    `Importing ${file} (built ${bundle.builtAt}) into ${describeDatabase(url)}`,
  );
  const prisma = new PrismaClient({
    adapter: createPgAdapter(url, {
      max: 2,
      statementTimeoutMs: 0, // a one-off bulk import, not the app's pool
      ssl: parseDatabaseSsl(
        process.env.DATABASE_SSL,
        process.env.DATABASE_SSL_CA,
      ),
    }),
  });
  try {
    const report = await importBundle(prisma, bundle);
    console.table(
      report.roadmaps.map((r) => ({
        roadmap: r.title,
        roadmap_created: r.created,
        items_created: r.items.created,
        items_updated: r.items.updated,
        notes_kept: r.items.notesKept,
      })),
    );
    console.log(
      `DSA topics: ${report.topics.created} created, ${report.topics.updated} updated · problems: ${report.problems.created} created, ${report.problems.updated} updated · problem items in step with Practice: ${report.problemItemsFollowed} · your own text kept: ${report.ownerTextKept} field(s)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
