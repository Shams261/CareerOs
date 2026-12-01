// Relative imports only: scripts and the curriculum copy run this outside Next.js.
import type { Prisma } from '../../generated/prisma/client';
import {
  DSA_ROADMAP_KEY,
  LESSONS,
  MANIFEST_VERSION,
  PATTERNS,
  SUPPLEMENTS,
  patternLabel,
} from './manifest';
import {
  blockers,
  reconcileItems,
  reconcileProblems,
  type ItemIn,
} from './reconcile';

type Tx = Prisma.TransactionClient;

/**
 * The owner's DSA curriculum roadmap: by its key once it has one, else a default-curriculum
 * roadmap that holds the manifest's lessons (its content is the proof, never its title).
 */
export async function dsaRoadmap(tx: Tx, userId: string) {
  const keyed = await tx.roadmap.findFirst({
    where: { userId, key: DSA_ROADMAP_KEY },
    select: { id: true, title: true, key: true, surface: true },
  });
  if (keyed) return keyed;
  const candidates = await tx.roadmap.findMany({
    where: { userId, curriculum: true },
    select: {
      id: true,
      title: true,
      key: true,
      surface: true,
      items: {
        where: { slug: { in: [...LESSONS.keys()] } },
        select: { id: true },
      },
    },
  });
  const found = candidates
    .filter((r) => r.items.length >= 10)
    .sort((a, b) => b.items.length - a.items.length)[0];
  return found
    ? {
        id: found.id,
        title: found.title,
        key: found.key,
        surface: found.surface,
      }
    : null;
}

/** The read-only preflight for one workspace: every problem and every DSA roadmap item. */
export async function preflight(tx: Tx, userId: string) {
  const [problems, roadmap] = await Promise.all([
    tx.dsaProblem.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        problemUrl: true,
        notes: true,
        phase: true,
        hiddenAt: true,
        topic: { select: { name: true } },
      },
      orderBy: { title: 'asc' },
    }),
    dsaRoadmap(tx, userId),
  ]);
  const p = reconcileProblems(
    problems.map((x) => ({
      id: x.id,
      title: x.title,
      problemUrl: x.problemUrl,
      notes: x.notes,
      topic: x.topic.name,
      phase: x.phase,
      hidden: !!x.hiddenAt,
    })),
  );
  const items = roadmap
    ? await tx.roadmapItem.findMany({
        where: { userId, roadmapId: roadmap.id },
        select: {
          id: true,
          slug: true,
          title: true,
          section: true,
          kind: true,
          dsaProblemId: true,
          practiceRole: true,
          dsaTopic: { select: { name: true } },
        },
        orderBy: { ordering: 'asc' },
      })
    : [];
  const i = roadmap
    ? reconcileItems(
        items.map((x): ItemIn => ({
          id: x.id,
          slug: x.slug,
          title: x.title,
          section: x.section,
          kind: x.kind,
          problem: x.dsaProblemId,
          topic: x.dsaTopic?.name ?? null,
          role: x.practiceRole,
        })),
      )
    : null;
  return {
    manifestVersion: MANIFEST_VERSION,
    roadmap,
    problems: p,
    items: i,
    supplementsMissing: roadmap
      ? SUPPLEMENTS.filter((s) => !items.some((x) => x.slug === s.slug)).map(
          (s) => s.slug,
        )
      : [],
    blockers: blockers(p, i),
  };
}

export type ApplyReport = {
  topicsCreated: number;
  problemsClassified: number;
  roadmapKeyed: boolean;
  itemsMarked: number;
  supplementsAdded: number;
};

/**
 * Applies the manifest to one workspace, inside the caller's transaction. Idempotent: a row
 * that already has a phase, a role or a key is never written again, so a second run changes
 * nothing. It only ever fills what is empty: ids, attempts, confidence, notes, dates, hidden
 * state and the owner's own choices are not touched, and no shared DsaTopic is renamed.
 */
export async function applyManifest(
  tx: Tx,
  userId: string,
): Promise<ApplyReport> {
  const report: ApplyReport = {
    topicsCreated: 0,
    problemsClassified: 0,
    roadmapKeyed: false,
    itemsMarked: 0,
    supplementsAdded: 0,
  };
  // The taxonomy's topics by name; a missing one is created after the existing ones.
  const names = PATTERNS.map((p) => p.topic);
  const have = new Set(
    (
      await tx.dsaTopic.findMany({
        where: { name: { in: names } },
        select: { name: true },
      })
    ).map((t) => t.name),
  );
  const missing = PATTERNS.map((p, i) => ({ p, i })).filter(
    ({ p }) => !have.has(p.topic),
  );
  if (missing.length)
    report.topicsCreated = (
      await tx.dsaTopic.createMany({
        data: missing.map(({ p, i }) => ({
          name: p.topic,
          description: p.about,
          ordering: 100 + i,
        })),
        skipDuplicates: true,
      })
    ).count;
  const topicId = new Map(
    (
      await tx.dsaTopic.findMany({
        where: { name: { in: names } },
        select: { id: true, name: true },
      })
    ).map((t) => [t.name, t.id]),
  );

  const pre = await preflight(tx, userId);
  for (const row of pre.problems.rows) {
    if (row.action !== 'classify') continue;
    const done = await tx.dsaProblem.updateMany({
      // Still unclassified: a concurrent or repeated run writes nothing.
      where: { id: row.id, userId, phase: null },
      data: {
        phase: row.proposedPhase!,
        topicId: topicId.get(row.proposedPattern!)!,
        techniques: [...row.techniques],
        curriculumOrder: row.order,
      },
    });
    report.problemsClassified += done.count;
  }

  if (!pre.roadmap || !pre.items) return report;
  if (!pre.roadmap.key) {
    await tx.roadmap.update({
      where: { id: pre.roadmap.id },
      data: { key: DSA_ROADMAP_KEY },
    });
    report.roadmapKeyed = true;
  }
  for (const row of pre.items.rows) {
    if (!row.role) continue;
    const topic = row.destination?.startsWith('pattern:')
      ? row.destination.slice('pattern:'.length)
      : null;
    const done = await tx.roadmapItem.updateMany({
      where: { id: row.id, userId, practiceRole: null },
      data: {
        practiceRole: row.role,
        ...(topic && topicId.get(topic)
          ? { dsaTopicId: topicId.get(topic) }
          : {}),
      },
    });
    report.itemsMarked += done.count;
  }
  if (pre.supplementsMissing.length) {
    const last = await tx.roadmapItem.aggregate({
      where: { roadmapId: pre.roadmap.id },
      _max: { ordering: true },
    });
    let ordering = (last._max.ordering ?? 0) + 1;
    const rows = SUPPLEMENTS.filter((s) =>
      pre.supplementsMissing.includes(s.slug),
    ).map((s) => {
      const topic = LESSONS.get(s.slug)!.topic;
      return {
        userId,
        roadmapId: pre.roadmap!.id,
        slug: s.slug,
        section: patternLabel(topic),
        kind: 'CONCEPT' as const,
        title: s.title,
        scope: s.scope,
        checkpoint: s.checkpoint,
        estimateMinutes: s.estimateMinutes,
        priority: 1,
        sourceRef: 'Silsila fundamentals (WI-147)',
        practiceRole: 'CONCEPT' as const,
        dsaTopicId: topicId.get(topic) ?? null,
        ordering: ordering++,
      };
    });
    report.supplementsAdded = (
      await tx.roadmapItem.createMany({ data: rows, skipDuplicates: true })
    ).count;
  }
  return report;
}

/**
 * The presentation switch (the cutover and its rollback). PRACTICE hides the DSA roadmap from
 * Roadmap and is refused while anything is unresolved; ROADMAP shows it there again. Nothing
 * else changes either way: Practice reads the lessons through the key in both states.
 */
export async function setDsaSurface(
  tx: Tx,
  userId: string,
  surface: 'PRACTICE' | 'ROADMAP',
) {
  const pre = await preflight(tx, userId);
  if (!pre.roadmap?.key)
    throw new Error(
      'The DSA curriculum has no key yet. Apply the manifest first.',
    );
  if (surface === 'PRACTICE') {
    const open = [
      ...pre.blockers,
      ...pre.problems.rows
        .filter((r) => r.action === 'classify')
        .map((r) => `Problem "${r.title}" is not classified yet.`),
      ...(pre.items?.rows ?? [])
        .filter((r) => r.role && !r.destination)
        .map((r) => `Item "${r.title}" has no destination.`),
    ];
    if (open.length)
      throw new Error(`Cutover blocked:\n${open.slice(0, 20).join('\n')}`);
  }
  await tx.roadmap.update({
    where: { id: pre.roadmap.id },
    data: { surface },
  });
  return { id: pre.roadmap.id, surface };
}
