import type { RoadmapItem } from '@/generated/prisma/client';
import { webReferences, webUrl } from './web-link';

/**
 * What an item's Undo carries (WI-158, ARCH-4 and ARCH-12). The restore (`undo/service.ts`)
 * checks every value again under the owner, so a tampered payload only ever writes the owner's
 * own rows.
 */
const iso = (d: Date | null) => d?.toISOString() ?? null;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** The stored slots as the restore takes them: "done" or "", three at most. */
const ladderOutcomes = (o: string[]) =>
  o.slice(0, 3).map((x) => (x === 'done' ? 'done' : ''));

/** An item's marks and schedule as they were before a change of state. */
export const itemStatePayload = (item: RoadmapItem) => ({
  id: item.id,
  status: item.status,
  completedAt: iso(item.completedAt),
  nextRevisionAt: day(item.nextRevisionAt),
  revisionStage: item.revisionStage,
  lastRevisedAt: iso(item.lastRevisedAt),
  // The ladder as it was (WI-159): Undo of a Reopen brings back its steps.
  revisionStartedOn: day(item.revisionStartedOn),
  revisionOutcomes: ladderOutcomes(item.revisionOutcomes),
});

/**
 * A removed item whole: every column, with its id, so it comes back as itself (a Practice
 * lesson keeps its role, a done item its day), and what pointed at it: the week's goals and the
 * planned blocks the delete unlinked, and the Grill Me cards it removed.
 */
export function removedItemPayload(
  item: RoadmapItem,
  removed: {
    weekGoalIds: string[];
    blockIds: string[];
    cards: {
      question: string;
      change: string | null;
      points: string[];
      createdAt: Date;
    }[];
  },
) {
  return {
    id: item.id,
    roadmapId: item.roadmapId,
    section: item.section,
    kind: item.kind,
    title: item.title,
    notes: item.notes,
    // Only http(s) links travel in an Undo (WI-167, SEC-6).
    url: webUrl(item.url),
    slug: item.slug,
    scope: item.scope,
    checkpoint: item.checkpoint,
    priority: item.priority,
    estimateMinutes: item.estimateMinutes,
    references: item.references == null ? null : webReferences(item.references),
    sourceRef: item.sourceRef,
    nextRevisionAt: day(item.nextRevisionAt),
    revisionStage: item.revisionStage,
    lastRevisedAt: iso(item.lastRevisedAt),
    revisionStartedOn: day(item.revisionStartedOn),
    revisionOutcomes: ladderOutcomes(item.revisionOutcomes),
    status: item.status,
    completedAt: iso(item.completedAt),
    askedInInterview: item.askedInInterview,
    askedNote: item.askedNote,
    ordering: item.ordering,
    learningTopicId: item.learningTopicId,
    dsaProblemId: item.dsaProblemId,
    dsaTopicId: item.dsaTopicId,
    practiceRole: item.practiceRole,
    createdAt: iso(item.createdAt),
    weekGoalIds: removed.weekGoalIds,
    blockIds: removed.blockIds,
    cards: removed.cards.map((c) => ({
      question: c.question,
      change: c.change,
      points: c.points,
      createdAt: c.createdAt.toISOString(),
    })),
  };
}
