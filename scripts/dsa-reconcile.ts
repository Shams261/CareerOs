import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter, describeDatabase } from '../src/lib/database';
import { parseDatabaseSsl } from '../src/lib/database-ssl';
import {
  applyManifest,
  preflight,
  setDsaSurface,
} from '../src/features/dsa/classify';
import { MANIFEST_VERSION, PHASES } from '../src/features/dsa/manifest';

/**
 * pnpm dsa:reconcile [--json <file>] [--apply | --cutover | --rollback] [--confirm=<database>]
 *
 * WI-147. With no flag it only reads: every problem and every DSA roadmap item of the single
 * owner against the Practice manifest, with the blockers that would stop a cutover.
 *   --apply     fill phases, lesson roles and the roadmap's key where they are empty (idempotent)
 *   --cutover   show the DSA curriculum in Practice only (refused while anything is unresolved)
 *   --rollback  show it under Roadmap again; nothing else changes
 * A write needs --confirm=<database name>, the same guard as the timestamp repair.
 */
async function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => args.includes(`--${name}`);
  const value = (name: string) => {
    const eq = args.find((a) => a.startsWith(`--${name}=`));
    if (eq) return eq.slice(name.length + 3);
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Usage: DATABASE_URL=… pnpm dsa:reconcile [--apply]');
    process.exit(1);
  }
  const writes = ['apply', 'cutover', 'rollback'].filter(flag);
  if (writes.length > 1)
    throw new Error('One of --apply, --cutover, --rollback.');
  const database = new URL(url).pathname.replace(/^\//, '');
  if (writes.length && value('confirm') !== database)
    throw new Error(
      `A write needs --confirm=${database} (the database this would change).`,
    );
  console.log(
    `Manifest version ${MANIFEST_VERSION} against ${describeDatabase(url)} (${writes[0] ?? 'read only'})`,
  );
  const prisma = new PrismaClient({
    adapter: createPgAdapter(url, {
      max: 2,
      statementTimeoutMs: 0,
      ssl: parseDatabaseSsl(
        process.env.DATABASE_SSL,
        process.env.DATABASE_SSL_CA,
      ),
    }),
  });
  try {
    const owners = await prisma.user.findMany({ select: { id: true } });
    if (owners.length !== 1)
      throw new Error(`Expected one owner, found ${owners.length}.`);
    const userId = owners[0].id;
    const opts = { timeout: 600000, maxWait: 30000 };

    if (flag('apply'))
      console.log(
        'Applied:',
        await prisma.$transaction((tx) => applyManifest(tx, userId), opts),
      );
    if (flag('cutover'))
      console.log(
        'Cutover:',
        await prisma.$transaction(
          (tx) => setDsaSurface(tx, userId, 'PRACTICE'),
          opts,
        ),
      );
    if (flag('rollback'))
      console.log(
        'Rollback:',
        await prisma.$transaction(
          (tx) => setDsaSurface(tx, userId, 'ROADMAP'),
          opts,
        ),
      );

    const pre = await prisma.$transaction((tx) => preflight(tx, userId), opts);
    const classified = await prisma.dsaProblem.groupBy({
      by: ['phase'],
      where: { userId },
      _count: true,
    });
    console.log(
      `Roadmap: ${pre.roadmap ? `${pre.roadmap.id} key=${pre.roadmap.key ?? '(none)'} surface=${pre.roadmap.surface}` : 'not found'}`,
    );
    console.table({
      baseline_expected: pre.problems.baseline.expected,
      baseline_matched: pre.problems.baseline.matched,
      ...Object.fromEntries(
        PHASES.map((p) => [`manifest_${p}`, pre.problems.baseline[p]]),
      ),
      ...Object.fromEntries(
        classified.map((c) => [
          `stored_${c.phase ?? 'unclassified'}`,
          c._count,
        ]),
      ),
      to_classify: pre.problems.rows.filter((r) => r.action === 'classify')
        .length,
      custom: pre.problems.custom,
      flagged: pre.problems.flagged.length,
      pattern_changes: pre.problems.patternChanges,
      items: pre.items?.rows.length ?? 0,
      items_unknown: pre.items?.unknown.length ?? 0,
      supplements_missing: pre.supplementsMissing.length,
      blockers: pre.blockers.length,
    });
    if (pre.items) console.table(pre.items.roles);
    if (pre.problems.baseline.missing.length)
      console.log(
        `Baseline problems not in this workspace (${pre.problems.baseline.missing.length}): ${pre.problems.baseline.missing.join(', ')}`,
      );
    for (const b of pre.blockers) console.log(`BLOCKER: ${b}`);
    const out = value('json');
    if (out) {
      // Ids, slugs, titles and proposals only: never notes or any other text the owner wrote.
      writeFileSync(out, JSON.stringify(pre, null, 2));
      console.log(`Report written to ${out}`);
    }
    if (pre.blockers.length) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
