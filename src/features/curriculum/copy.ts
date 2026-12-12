// Relative imports only: scripts run this outside Next.js too.
import { Prisma } from '../../generated/prisma/client';
import { followPractice } from '../roadmap/follow';
import { webReferences, webUrl } from '../roadmap/web-link';
import { applyManifest, dsaRoadmap, setDsaSurface } from '../dsa/classify';
import { DSA_ROADMAP_KEY, isDsaCurriculum } from '../dsa/manifest';
import type { Bundle, BundleItem } from './bundle';

/** The title a curriculum roadmap takes beside an owner's roadmap of the same name (WI-158). */
export const curriculumTitle = (title: string) => `${title} (curriculum)`;

export type CopyReport = {
  topics: number;
  problems: number;
  roadmaps: number;
  items: number;
  /** Curriculum roadmaps brought back from Archived. */
  unarchived: number;
  /** Curriculum problems shown again after Hide. */
  unhidden: number;
};

/** Grill Me may use the study roadmaps; the behavioural one is the owner's own material (WI-031). */
const STUDY_AI_OFF = new Set(['Behavioural and resume']);

/**
 * Puts the default curriculum into a workspace (WI-064), inside the caller's transaction: only
 * what is missing is created, in a few bulk statements, so a first sign-in and Restore both stay
 * quick across regions. Nothing the owner wrote is touched: marks, attempts, confidence and notes
 * on existing rows stay as they are. A curriculum roadmap that was archived comes back, and so
 * does a curriculum problem that was hidden. No goal is created or linked: the curriculum has
 * nothing to do with the owner's goals.
 */
export async function copyCurriculum(
  tx: Prisma.TransactionClient,
  userId: string,
  whole: Bundle,
  /**
   * WI-159 (the owner's decision 5): one ready roadmap, by its title in the bundle. Only that
   * roadmap and its items are copied; the DSA topics and problems come only with the DSA
   * curriculum. Absent (Restore): everything.
   */
  only?: string,
): Promise<CopyReport> {
  const roadmapsWanted = only
    ? whole.roadmaps.filter((r) => r.title === only)
    : whole.roadmaps;
  if (only && !roadmapsWanted.length)
    throw new Error('That roadmap is not in the published curriculum.');
  // The DSA curriculum's own steps (the manifest, Practice) run only with it; a roadmap whose
  // items name a pattern or a problem brings those along so its links hold.
  const withDsa = !only || roadmapsWanted.some((r) => isDsaCurriculum(r));
  const linked = roadmapsWanted.some((r) =>
    r.sections.some((s) => s.items.some((i) => i.dsaTopic || i.problemUrl)),
  );
  const bundle: Bundle = {
    ...whole,
    roadmaps: roadmapsWanted,
    dsa: withDsa || linked ? whole.dsa : { topics: [], problems: [] },
  };
  const report: CopyReport = {
    topics: 0,
    problems: 0,
    roadmaps: 0,
    items: 0,
    unarchived: 0,
    unhidden: 0,
  };
  const hadDsa = !!(await dsaRoadmap(tx, userId));

  // Topics are shared by name (DsaTopic is global).
  const names = bundle.dsa.topics.map((t) => t.name);
  const knownTopics = new Set(
    (
      await tx.dsaTopic.findMany({
        where: { name: { in: names } },
        select: { name: true },
      })
    ).map((t) => t.name),
  );
  const newTopics = bundle.dsa.topics.filter((t) => !knownTopics.has(t.name));
  if (newTopics.length)
    report.topics = (
      await tx.dsaTopic.createMany({
        data: newTopics.map((t) => ({
          name: t.name,
          description: t.description ?? null,
          ordering: t.ordering,
        })),
        skipDuplicates: true,
      })
    ).count;
  const topicIds = new Map(
    (
      await tx.dsaTopic.findMany({
        where: { name: { in: names } },
        select: { id: true, name: true },
      })
    ).map((t) => [t.name, t.id]),
  );

  // Problems are the owner's, keyed by URL.
  const urls = bundle.dsa.problems.map((p) => p.problemUrl);
  const existingProblems = await tx.dsaProblem.findMany({
    where: { userId, problemUrl: { in: urls } },
    select: { id: true, problemUrl: true, hiddenAt: true },
  });
  const knownUrls = new Set(existingProblems.map((p) => p.problemUrl));
  const newProblems = bundle.dsa.problems.filter(
    (p) => !knownUrls.has(p.problemUrl),
  );
  if (newProblems.length)
    report.problems = (
      await tx.dsaProblem.createMany({
        data: newProblems.map((p) => ({
          userId,
          title: p.title,
          platform: 'LeetCode',
          problemUrl: p.problemUrl,
          difficulty: p.difficulty,
          topicId: topicIds.get(p.topic)!,
          notes: p.notes ?? null,
        })),
      })
    ).count;
  const hidden = existingProblems.filter((p) => p.hiddenAt).map((p) => p.id);
  if (hidden.length)
    report.unhidden = (
      await tx.dsaProblem.updateMany({
        where: { id: { in: hidden }, userId },
        data: { hiddenAt: null },
      })
    ).count;
  const problemIds = new Map(
    (
      await tx.dsaProblem.findMany({
        where: { userId, problemUrl: { in: urls } },
        select: { id: true, problemUrl: true },
      })
    ).map((p) => [p.problemUrl, p.id]),
  );

  // Roadmaps by key, then by the title of a curriculum roadmap; never tied to a goal.
  const titles = bundle.roadmaps.flatMap((r) => [
    r.title,
    curriculumTitle(r.title),
  ]);
  const keys = bundle.roadmaps.flatMap((r) => r.key ?? []);
  const existingRoadmaps = await tx.roadmap.findMany({
    where: {
      userId,
      OR: [
        { title: { in: titles } },
        { key: { in: [DSA_ROADMAP_KEY, ...keys] } },
      ],
    },
    select: {
      id: true,
      title: true,
      key: true,
      curriculum: true,
      archivedAt: true,
      goalId: true,
    },
  });
  let ordering = await tx.roadmap.count({ where: { userId } });
  const roadmapIds = new Map<string, string>();
  for (const r of bundle.roadmaps) {
    // WI-147: the DSA curriculum is found by its key first, so a roadmap the owner renamed
    // is never copied a second time beside itself.
    // WI-148: any roadmap that names a key is found the same way.
    // WI-158 (ARCH-2): by title only a curriculum roadmap is found. A roadmap the owner made
    // with the same name is never taken over (it would become undeletable and lose its
    // Target); the curriculum roadmap is made beside it, "<title> (curriculum)".
    const key = r.key ?? (isDsaCurriculum(r) ? DSA_ROADMAP_KEY : null);
    const found =
      (key ? existingRoadmaps.find((x) => x.key === key) : undefined) ??
      existingRoadmaps.find(
        (x) =>
          x.curriculum &&
          !x.key &&
          (x.title === r.title || x.title === curriculumTitle(r.title)),
      );
    if (found) {
      const keyed = r.key && !found.key ? { key: r.key } : {};
      if (
        !found.curriculum ||
        found.archivedAt ||
        found.goalId ||
        (r.key && !found.key)
      )
        await tx.roadmap.update({
          where: { id: found.id },
          // A curriculum roadmap is never tied to a Target (ADR-026).
          data: { curriculum: true, archivedAt: null, goalId: null, ...keyed },
        });
      if (found.archivedAt) report.unarchived += 1;
      roadmapIds.set(r.title, found.id);
      continue;
    }
    const clash = existingRoadmaps.some((x) => x.title === r.title);
    const created = await tx.roadmap.create({
      data: {
        userId,
        title: clash ? curriculumTitle(r.title) : r.title,
        ...(r.key ? { key: r.key } : {}),
        description: r.description ?? null,
        promptTemplate: r.promptTemplate ?? null,
        scenarios: r.scenarios
          ? (r.scenarios as Prisma.InputJsonValue)
          : Prisma.DbNull,
        studyAi: !STUDY_AI_OFF.has(r.title),
        curriculum: true,
        ordering: ordering++,
      },
      select: { id: true },
    });
    roadmapIds.set(r.title, created.id);
    report.roadmaps += 1;
  }

  // Items by (roadmap, slug); only the missing ones are created.
  const existingItems = await tx.roadmapItem.findMany({
    where: { roadmapId: { in: [...roadmapIds.values()] }, slug: { not: null } },
    select: { roadmapId: true, slug: true },
  });
  const knownItems = new Set(
    existingItems.map((i) => `${i.roadmapId}:${i.slug}`),
  );
  const rows: Prisma.RoadmapItemCreateManyInput[] = [];
  for (const r of bundle.roadmaps) {
    const roadmapId = roadmapIds.get(r.title)!;
    let itemOrdering = 0;
    for (const s of r.sections)
      for (const i of s.items) {
        const ordering = itemOrdering++;
        if (knownItems.has(`${roadmapId}:${i.slug}`)) continue;
        rows.push(
          itemRow(i, s.name, ordering, userId, roadmapId, topicIds, problemIds),
        );
      }
  }
  if (rows.length)
    report.items = (await tx.roadmapItem.createMany({ data: rows })).count;

  // Problem items take their status from Practice (WI-046, ADR-025).
  await followPractice(tx, userId);
  if (!withDsa) return report;
  // WI-147: the Practice manifest fills what is empty (phases, lesson roles, the roadmap's
  // key). A workspace that had no DSA curriculum before this copy starts with it in Practice;
  // one that had it keeps whatever the owner's switch says, so Restore never undoes a
  // rollback and never brings the duplicate roadmap back.
  await applyManifest(tx, userId);
  if (!hadDsa) {
    try {
      await setDsaSurface(tx, userId, 'PRACTICE');
    } catch {
      // Unresolved items: the roadmap stays in Roadmap until `pnpm dsa:reconcile` is clean.
    }
  }
  return report;
}

function itemRow(
  i: BundleItem,
  section: string,
  ordering: number,
  userId: string,
  roadmapId: string,
  topicIds: Map<string, string>,
  problemIds: Map<string, string>,
): Prisma.RoadmapItemCreateManyInput {
  return {
    userId,
    roadmapId,
    slug: i.slug,
    section,
    kind: i.kind,
    title: i.title,
    priority: i.priority,
    estimateMinutes: i.estimateMinutes ?? null,
    scope: i.scope ?? null,
    checkpoint: i.checkpoint ?? null,
    // The published bundle was checked when published; a link that is not http(s) is still
    // never copied into a workspace (WI-167, SEC-6).
    references: webReferences(i.references).length
      ? (webReferences(i.references) as Prisma.InputJsonValue)
      : Prisma.DbNull,
    url: webUrl(i.url),
    sourceRef: i.sourceRef ?? null,
    notes: i.notes ?? null,
    ordering,
    dsaTopicId: i.dsaTopic ? (topicIds.get(i.dsaTopic) ?? null) : null,
    dsaProblemId: i.problemUrl ? (problemIds.get(i.problemUrl) ?? null) : null,
  };
}
