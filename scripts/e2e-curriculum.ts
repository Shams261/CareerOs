import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
import { E2E_DATABASE_URL } from '../e2e/env';
import { importBundle } from './lib/roadmap-import';
import { setDsaSurface } from '../src/features/dsa/classify';
import { practiceBundle } from '../e2e/practice-bundle';
import { PSE_KEY, PSE_ROADMAP } from './lib/pse-curriculum';

/**
 * The e2e journey's DSA curriculum (WI-147): imports the miniature bundle into the e2e
 * database for its one owner as a legacy workspace would have it, applies the manifest and
 * cuts over, then prints the ids the journey needs. Like e2e-db.ts it refuses any database
 * whose name does not end in `_e2e`.
 */
const name = decodeURIComponent(new URL(E2E_DATABASE_URL).pathname.slice(1));
if (!/^[a-z0-9_]+_e2e$/.test(name))
  throw new Error(
    `Refusing: the e2e database name must end in _e2e (got ${name}).`,
  );

async function main() {
  const prisma = new PrismaClient({
    adapter: createPgAdapter(E2E_DATABASE_URL, {
      max: 2,
      statementTimeoutMs: 0,
    }),
  });
  try {
    // WI-148: the Practical Software Engineering roadmap arrives with the same bundle.
    await importBundle(prisma, {
      ...practiceBundle,
      roadmaps: [...practiceBundle.roadmaps, PSE_ROADMAP],
    });
    // WI-159: the published curriculum, so Roadmap can offer the one roadmap the workspace
    // does not have yet ("Add a ready roadmap"); the others are here already.
    const published = {
      ...practiceBundle,
      roadmaps: [
        ...practiceBundle.roadmaps,
        PSE_ROADMAP,
        {
          title: 'Interview stories',
          description: 'A story for each common behavioural question.',
          sections: [
            {
              name: 'Stories',
              items: [
                {
                  slug: 'story-conflict',
                  title: 'A disagreement with a teammate',
                  kind: 'CONCEPT' as const,
                  priority: 2 as const,
                },
                {
                  slug: 'story-failure',
                  title: 'A project that failed',
                  kind: 'CONCEPT' as const,
                  priority: 2 as const,
                },
              ],
            },
          ],
        },
      ],
    };
    await prisma.curriculumBundle.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        builtAt: new Date(published.builtAt),
        payload: published as unknown as Prisma.InputJsonValue,
      },
      update: { payload: published as unknown as Prisma.InputJsonValue },
    });
    const owner = await prisma.user.findFirstOrThrow({ select: { id: true } });
    const cut = await prisma.$transaction(
      (tx) => setDsaSurface(tx, owner.id, 'PRACTICE'),
      { timeout: 120000 },
    );
    const item = (slug: string) =>
      prisma.roadmapItem.findFirstOrThrow({
        where: { userId: owner.id, slug },
        select: { id: true },
      });
    console.log(
      JSON.stringify({
        roadmapId: cut.id,
        lessonId: (await item('pattern-two-pointers')).id,
        questionId: (await item('core-two-sum')).id,
        pseId: (
          await prisma.roadmap.findFirstOrThrow({
            where: { userId: owner.id, key: PSE_KEY },
            select: { id: true },
          })
        ).id,
      }),
    );
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
