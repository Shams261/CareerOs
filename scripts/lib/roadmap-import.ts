/**
 * Imports a roadmap bundle for the single owner. Idempotent: keyed by Roadmap.key, then by the
 * title of a curriculum roadmap, RoadmapItem (roadmapId, slug), DsaTopic.name and DsaProblem
 * (userId, problemUrl). Runs under the owner's row lock, like every write of the app.
 *
 * A re-run never changes what the owner can change (WI-158, ADR-016/018): status, completedAt,
 * askedInInterview, askedNote, attempts, confidence and notes, and since WI-158 also an item's
 * links (`dsaProblemId`, `dsaTopicId`, set on create only) and every text the owner can edit
 * (an item's title, section, kind, priority, estimate, scope, checkpoint, references and URL; a
 * roadmap's description, template and scenarios). Such a field is filled only while it is empty,
 * so the owner takes a bundle's new text by clearing the field. Only what the owner cannot edit
 * follows the bundle: an item's order and its source. A roadmap the owner made is never taken
 * over by its title: the curriculum roadmap is made beside it, "<title> (curriculum)".
 * Problem items keep following Practice (`followPractice`, WI-046).
 */
import { Prisma, type PrismaClient } from '../../src/generated/prisma/client';
import type { Bundle } from './roadmap-bundle';
import { validateBundle } from './roadmap-bundle';
import { followPractice } from '../../src/features/roadmap/follow';
import { applyManifest } from '../../src/features/dsa/classify';
import { curriculumTitle } from '../../src/features/curriculum/copy';
import {
  DSA_ROADMAP_KEY,
  isDsaCurriculum,
} from '../../src/features/dsa/manifest';

export type ImportReport = {
  roadmaps: {
    title: string;
    created: boolean;
    items: { created: number; updated: number; notesKept: number };
  }[];
  topics: { created: number; updated: number };
  problems: { created: number; updated: number };
  /** Problem items whose status was brought in step with Practice. */
  problemItemsFollowed: number;
  /**
   * Fields the bundle would have changed but the owner's own value was kept (WI-158): an
   * item's or a roadmap's text that is not empty.
   */
  ownerTextKept: number;
};

/** Empty, as a field the import may fill: null, blank text, or an empty list. */
const empty = (v: unknown) =>
  v == null ||
  (typeof v === 'string' && !v.trim()) ||
  (Array.isArray(v) && v.length === 0);

export async function importBundle(
  prisma: PrismaClient,
  bundle: Bundle,
  /** Tests pass the owner; the CLI resolves the single User row. */
  options: {
    userId?: string;
    /** false leaves a legacy, unclassified workspace (tests). */ manifest?: boolean;
  } = {},
): Promise<ImportReport> {
  if (bundle.format !== 'silsila-roadmap-bundle' || bundle.version !== 1)
    throw new Error('Not a version 1 Silsila roadmap bundle.');
  const problems = validateBundle(bundle);
  if (problems.length)
    throw new Error('Bundle problems:\n' + problems.join('\n'));
  let userId = options.userId;
  if (!userId) {
    const users = await prisma.user.findMany({ select: { id: true } });
    if (users.length !== 1)
      throw new Error(
        `Expected exactly one User row, found ${users.length}. Refusing to import.`,
      );
    userId = users[0].id;
  }
  const report: ImportReport = {
    roadmaps: [],
    topics: { created: 0, updated: 0 },
    problems: { created: 0, updated: 0 },
    problemItemsFollowed: 0,
    ownerTextKept: 0,
  };
  /**
   * The stored value while it is not empty (the owner's, or the bundle's from an earlier run),
   * else the bundle's. A kept value that differs from the bundle's is counted.
   */
  const fill = <T>(stored: T, bundled: T) => {
    if (empty(stored)) return bundled;
    if (!empty(bundled) && JSON.stringify(stored) !== JSON.stringify(bundled))
      report.ownerTextKept += 1;
    return stored;
  };
  return prisma.$transaction(
    async (tx) => {
      // The owner's row lock (WI-158, ARCH-11): a note saved in the app while the import runs
      // waits for it, and never interleaves with it.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      // No goal (WI-064): the curriculum has nothing to do with the owner's goals; a bundle's
      // `goal` is ignored and existing goal links stay as the owner set them.
      // DSA topics and problems first so items can link to them.
      const topicIds = new Map<string, string>();
      for (const t of bundle.dsa.topics) {
        const existing = await tx.dsaTopic.findUnique({
          where: { name: t.name },
        });
        const row = existing
          ? await tx.dsaTopic.update({
              where: { id: existing.id },
              data: {
                description: t.description ?? existing.description,
                ordering: t.ordering,
              },
            })
          : await tx.dsaTopic.create({
              data: {
                name: t.name,
                description: t.description ?? null,
                ordering: t.ordering,
              },
            });
        report.topics[existing ? 'updated' : 'created'] += 1;
        topicIds.set(t.name, row.id);
      }
      const problemIds = new Map<string, string>();
      for (const p of bundle.dsa.problems) {
        const existing = await tx.dsaProblem.findFirst({
          where: { userId, problemUrl: p.problemUrl },
        });
        const data = {
          title: p.title,
          platform: 'LeetCode',
          difficulty: p.difficulty,
          topicId: topicIds.get(p.topic)!,
        };
        const row = existing
          ? await tx.dsaProblem.update({
              where: { id: existing.id },
              // Owner notes on a problem are theirs once written.
              data: {
                ...data,
                // WI-147: a classified problem keeps the pattern the manifest (or the
                // owner) gave it; the bundle's older grouping never comes back.
                topicId: existing.phase ? existing.topicId : data.topicId,
                notes: existing.notes?.trim()
                  ? existing.notes
                  : (p.notes ?? null),
              },
            })
          : await tx.dsaProblem.create({
              data: {
                ...data,
                userId,
                problemUrl: p.problemUrl,
                notes: p.notes ?? null,
              },
            });
        report.problems[existing ? 'updated' : 'created'] += 1;
        problemIds.set(p.problemUrl, row.id);
      }
      let ordering = await tx.roadmap.count({ where: { userId } });
      for (const r of bundle.roadmaps) {
        // By its key first (WI-147 for the DSA curriculum, WI-148 for any roadmap that names
        // one): a roadmap the owner renamed is still it, never copied beside itself. Else by
        // title, but only a curriculum roadmap (WI-158, ARCH-2): a roadmap the owner made with
        // the same name is never taken over; the curriculum one is made beside it.
        const key = r.key ?? (isDsaCurriculum(r) ? DSA_ROADMAP_KEY : null);
        const existing =
          (key
            ? await tx.roadmap.findFirst({ where: { userId, key } })
            : null) ??
          (await tx.roadmap.findFirst({
            where: {
              userId,
              key: null,
              curriculum: true,
              title: { in: [r.title, curriculumTitle(r.title)] },
            },
            orderBy: { createdAt: 'asc' },
          }));
        const clash =
          !existing &&
          !!(await tx.roadmap.findFirst({
            where: { userId, title: r.title },
            select: { id: true },
          }));
        const scenarios = existing
          ? fill<unknown>(existing.scenarios, r.scenarios ?? null)
          : null;
        const roadmap = existing
          ? await tx.roadmap.update({
              where: { id: existing.id },
              data: {
                // The owner's text stays; an empty field takes the bundle's (WI-158, ARCH-3).
                description: fill(existing.description, r.description ?? null),
                promptTemplate: fill(
                  existing.promptTemplate,
                  r.promptTemplate ?? null,
                ),
                scenarios: scenarios
                  ? (scenarios as Prisma.InputJsonValue)
                  : Prisma.DbNull,
                curriculum: true,
                // A curriculum roadmap is never tied to a Target (ADR-026).
                goalId: null,
                ...(r.key && !existing.key ? { key: r.key } : {}),
              },
            })
          : await tx.roadmap.create({
              data: {
                description: r.description ?? null,
                promptTemplate: r.promptTemplate ?? null,
                scenarios: r.scenarios
                  ? (r.scenarios as Prisma.InputJsonValue)
                  : Prisma.DbNull,
                userId,
                title: clash ? curriculumTitle(r.title) : r.title,
                ...(r.key ? { key: r.key } : {}),
                curriculum: true,
                ordering: ordering++,
                // Grill Me may use imported study roadmaps; the behavioural one is the owner's
                // own material (WI-031). An existing roadmap keeps the owner's choice.
                studyAi: r.title !== 'Behavioural and resume',
              },
            });
        const counts = { created: 0, updated: 0, notesKept: 0 };
        let itemOrdering = 0;
        for (const s of r.sections)
          for (const i of s.items) {
            const found = await tx.roadmapItem.findUnique({
              where: {
                roadmapId_slug: { roadmapId: roadmap.id, slug: i.slug },
              },
            });
            const references = i.references?.length ? i.references : null;
            if (found) {
              const keepNotes = !!found.notes?.trim();
              if (keepNotes && i.notes) counts.notesKept += 1;
              // Links are set on create only (WI-158, ARCH-1): a link the owner changed or
              // removed stays as it is, so the item's own status is never handed back to
              // Practice. Text the owner can edit is filled only while empty (ARCH-3).
              const kept = fill<unknown>(found.references, references);
              await tx.roadmapItem.update({
                where: { id: found.id },
                data: {
                  ordering: itemOrdering++,
                  sourceRef: i.sourceRef ?? found.sourceRef,
                  title: fill(found.title, i.title),
                  section: fill(found.section, s.name),
                  scope: fill(found.scope, i.scope ?? null),
                  checkpoint: fill(found.checkpoint, i.checkpoint ?? null),
                  url: fill(found.url, i.url ?? null),
                  estimateMinutes: fill(
                    found.estimateMinutes,
                    i.estimateMinutes ?? null,
                  ),
                  references: kept
                    ? (kept as Prisma.InputJsonValue)
                    : Prisma.DbNull,
                  notes: keepNotes ? found.notes : (i.notes ?? null),
                },
              });
              counts.updated += 1;
            } else {
              await tx.roadmapItem.create({
                data: {
                  section: s.name,
                  kind: i.kind,
                  title: i.title,
                  priority: i.priority,
                  estimateMinutes: i.estimateMinutes ?? null,
                  scope: i.scope ?? null,
                  checkpoint: i.checkpoint ?? null,
                  references: references
                    ? (references as Prisma.InputJsonValue)
                    : Prisma.DbNull,
                  url: i.url ?? null,
                  sourceRef: i.sourceRef ?? null,
                  ordering: itemOrdering++,
                  dsaTopicId: i.dsaTopic
                    ? (topicIds.get(i.dsaTopic) ?? null)
                    : null,
                  dsaProblemId: i.problemUrl
                    ? (problemIds.get(i.problemUrl) ?? null)
                    : null,
                  userId,
                  roadmapId: roadmap.id,
                  slug: i.slug,
                  notes: i.notes ?? null,
                },
              });
              counts.created += 1;
            }
          }
        report.roadmaps.push({
          title: r.title,
          created: !existing,
          items: counts,
        });
      }
      // Problem items take their status from Practice (WI-046, ADR-025); this is derived, never
      // a mark the owner wrote, so a re-run may set it. It reaches only items that are linked
      // now, and a re-run never links an existing item (above).
      report.problemItemsFollowed = await followPractice(tx, userId);
      // WI-147: a repeat import classifies anything new and leaves the presentation switch
      // alone, so the DSA roadmap never reappears beside Practice.
      if (options.manifest !== false) await applyManifest(tx, userId);
      return report;
    },
    { timeout: 600000, maxWait: 30000 },
  );
}
