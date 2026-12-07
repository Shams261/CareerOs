import 'server-only';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import { forgetAll, memo } from '@/server/memo';
import { z } from 'zod';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';
import { isDsaCurriculum } from '@/features/dsa/manifest';
import { readBundle } from './bundle';
import { copyCurriculum, curriculumTitle } from './copy';

/**
 * The one published bundle (WI-064), or null before the owner publishes it. A stored payload
 * that no longer reads as a bundle counts as none (WI-139), logged by path only.
 */
async function publishedBundle() {
  const row = await db().curriculumBundle.findUnique({
    where: { id: 'default' },
  });
  if (!row) return null;
  const read = readBundle(row.payload);
  if (!read.ok) {
    console.error('[curriculum] stored bundle unreadable', read.problem);
    return null;
  }
  return { ...row, bundle: read.bundle };
}

/** What Settings shows: roadmap and problem counts, read in SQL so the bundle is not loaded. */
export async function curriculumSummary() {
  const rows = await db().$queryRaw<
    { roadmaps: number; problems: number; publishedAt: Date }[]
  >`SELECT jsonb_array_length(payload->'roadmaps')::int AS roadmaps,
           jsonb_array_length(payload->'dsa'->'problems')::int AS problems,
           "publishedAt"
    FROM "CurriculumBundle" WHERE id = 'default'`;
  return rows[0] ?? null;
}

/** A ready roadmap the owner can add (WI-159): the bundle's own words and its size. */
export type ReadyRoadmap = {
  title: string;
  description: string | null;
  items: number;
  /** The DSA curriculum: offered by Practice, not by Roadmap. */
  dsa: boolean;
};

/**
 * The published curriculum's roadmaps the workspace does not have yet (WI-159, the owner's
 * decision 5): a new workspace starts with none, and Roadmap offers these as "Add a ready
 * roadmap". Read in SQL (titles, descriptions, counts and the items' slugs, never their text),
 * so the bundle itself is not loaded. A roadmap is had when the owner has one with its key, its
 * title, or the title a curriculum copy takes beside an owner's roadmap of the same name.
 */
export const readyRoadmaps = (user: ScheduleUser) =>
  memo(user.id, 'ready-roadmaps', async (): Promise<ReadyRoadmap[]> => {
    const [rows, mine, dsa] = await Promise.all([
      db().$queryRaw<
        {
          title: string;
          key: string | null;
          description: string | null;
          items: number;
          slugs: string[];
        }[]
      >`SELECT r->>'title' AS title, r->>'key' AS key, r->>'description' AS description,
               coalesce((SELECT sum(jsonb_array_length(s->'items'))
                         FROM jsonb_array_elements(r->'sections') s), 0)::int AS items,
               coalesce((SELECT array_agg(i->>'slug')
                         FROM jsonb_array_elements(r->'sections') s,
                              jsonb_array_elements(s->'items') i), '{}') AS slugs
        FROM "CurriculumBundle" b, jsonb_array_elements(b.payload->'roadmaps') r
        WHERE b.id = 'default'`,
      db().roadmap.findMany({
        where: { userId: user.id },
        select: { title: true, key: true },
      }),
      db().roadmap.count({
        where: { userId: user.id, key: DSA_ROADMAP_KEY },
      }),
    ]);
    const keys = new Set(mine.flatMap((r) => r.key ?? []));
    const titles = new Set(mine.map((r) => r.title));
    return rows
      .map((r) => ({
        r,
        dsa:
          r.key === DSA_ROADMAP_KEY ||
          isDsaCurriculum({
            sections: [{ items: r.slugs.map((slug) => ({ slug })) }],
          }),
      }))
      .filter(
        ({ r, dsa: isDsa }) =>
          !(r.key && keys.has(r.key)) &&
          !(isDsa && dsa > 0) &&
          !titles.has(r.title) &&
          !titles.has(curriculumTitle(r.title)),
      )
      .map(({ r, dsa: isDsa }) => ({
        title: r.title,
        description: r.description,
        items: r.items,
        dsa: isDsa,
      }));
  });

/**
 * "Add" on a ready roadmap (WI-159): that roadmap alone through the curriculum's own copy,
 * under the owner lock, so a second press (or a double submit) adds nothing. The DSA
 * curriculum brings its topics and problems with it and opens in Practice.
 */
export async function addReadyRoadmap(user: ScheduleUser, raw: unknown) {
  const { title } = z
    .object({ title: z.string().trim().min(1).max(200) })
    .parse(raw);
  const published = await publishedBundle();
  if (!published) throw new Error('No ready roadmaps are published yet.');
  const report = await locked(user.id, (tx) =>
    copyCurriculum(tx, user.id, published.bundle, title),
  );
  forgetAll();
  return report;
}

/** Settings → Restore default curriculum: everything missing, archived or hidden comes back. */
export async function restoreCurriculum(user: ScheduleUser) {
  const published = await publishedBundle();
  if (!published) throw new Error('No default curriculum is published yet.');
  return locked(user.id, (tx) => copyCurriculum(tx, user.id, published.bundle));
}
