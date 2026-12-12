import { ladderState, revisionIsDue } from './domain';
import type { Phase } from './manifest';
import {
  currentStudy,
  curriculumNext,
  dueQueue,
  type WorkLesson,
  type WorkProblem,
  type WorkTopic,
} from './workspace';

/**
 * The one recommendation (WI-152, ADR-036, ADR-038) that Home, Rumi and the Goal page read;
 * Practice shows its first rung and otherwise its own current study. Pure. In order:
 *
 * 1. an unfinished session: one running now on a Practice problem or lesson, else one paused
 *    today (a session recorded on it and none running, however short: WI-154);
 * 2. what the owner planned for today: a goal on today's list that names a problem or a
 *    lesson, the earliest first, then today's goals without a time;
 * 3. revision that is due, the current pattern's first;
 * 4. the next lesson or problem of the current study (`curriculumNext`).
 *
 * Each comes with one line of plain English saying why. It chooses; it never starts,
 * completes or logs anything.
 */
export type PracticeTarget = {
  kind: 'problem' | 'lesson';
  id: string;
  title: string;
};

/** One of today's open goals that names a Practice problem or lesson. */
export type DayBlock = PracticeTarget & {
  blockId: string;
  start: Date;
  /** A session is running on it now. */
  running: boolean;
  /** Minutes already recorded on it. */
  recorded: number;
  /** A session was recorded on it and none is running: the owner paused it (WI-154). */
  paused: boolean;
};

/** A target with its own line of why ("Revision 2 of 3 is due today"). */
export type Candidate = PracticeTarget & { reason?: string };

/** Which rung of the order the recommendation came from. */
type RecommendationWhy = 'unfinished' | 'planned' | 'due' | 'next';

export type Recommendation = PracticeTarget & {
  why: RecommendationWhy;
  /** One line of plain English: "Next untried in Arrays & Hashing". */
  reason: string;
  /** The goal on today's list it belongs to, when there is one. */
  blockId: string | null;
  running: boolean;
  /** Paused: Resume continues it, and Practice offers no second Start (WI-154). */
  paused: boolean;
  recorded: number;
  /** When it is planned for, for a goal with a time. */
  start: Date | null;
};

const FALLBACK: Record<RecommendationWhy, string> = {
  unfinished: 'You started this today',
  planned: 'Planned for today',
  due: 'A revision is due',
  next: 'Next in the curriculum',
};

export function recommend(input: {
  /** Today's open goals that name a problem or a lesson, earliest first. */
  blocks: DayBlock[];
  /** Today's goals without a time that name a problem or a lesson. */
  untimed: PracticeTarget[];
  /** Revision that is due, most relevant first; readings are already left out. */
  due: Candidate[];
  /** The next lesson or problem in curriculum order. */
  next: Candidate | null;
}): Recommendation | null {
  const of = (
    t: Candidate,
    why: RecommendationWhy,
    block: DayBlock | null = null,
    reason = t.reason,
  ): Recommendation => ({
    kind: t.kind,
    id: t.id,
    title: t.title,
    why,
    reason: reason ?? FALLBACK[why],
    blockId: block?.blockId ?? null,
    running: block?.running ?? false,
    paused: block?.paused ?? false,
    recorded: block?.recorded ?? 0,
    start: block?.start ?? null,
  });
  const unfinished =
    input.blocks.find((b) => b.running) ??
    input.blocks.find((b) => b.paused || b.recorded > 0);
  if (unfinished)
    return of(
      unfinished,
      'unfinished',
      unfinished,
      unfinished.running
        ? 'Your session is running'
        : unfinished.recorded > 0
          ? `Paused today after ${unfinished.recorded} min`
          : 'Paused today',
    );
  if (input.blocks[0])
    return of(input.blocks[0], 'planned', input.blocks[0], 'Planned for today');
  if (input.untimed[0])
    return of(input.untimed[0], 'planned', null, "On today's goals");
  if (input.due[0]) return of(input.due[0], 'due');
  return input.next ? of(input.next, 'next') : null;
}

/**
 * Due revision in the order it is offered: the current pattern's first, problems before
 * lessons, each list keeping its own order (`dueQueue`'s).
 */
export function relevantDue(
  due: {
    problems: { id: string; title: string; topicId: string; reason?: string }[];
    lessons: {
      id: string;
      title: string;
      topicId: string | null;
      reason?: string;
    }[];
  },
  currentTopicId: string | null,
): Candidate[] {
  const all = [
    ...due.problems.map((p) => ({
      kind: 'problem' as const,
      id: p.id,
      title: p.title,
      reason: p.reason,
      topicId: p.topicId as string | null,
    })),
    ...due.lessons.map((l) => ({
      kind: 'lesson' as const,
      id: l.id,
      title: l.title,
      reason: l.reason,
      topicId: l.topicId,
    })),
  ];
  const mine = (t: { topicId: string | null }) =>
    !!currentTopicId && t.topicId === currentTopicId;
  return [...all.filter(mine), ...all.filter((t) => !mine(t))].map(
    ({ kind, id, title, reason }) => ({ kind, id, title, reason }),
  );
}

type LadderFields = Parameters<typeof revisionIsDue>[0];
/** "Revision 2 is due", or a date set before ladders. */
function dueReason(p: LadderFields, day: string) {
  if (!p.revisionStartedOn) return 'A revision is due';
  const l = ladderState({ ...p, revisionStartedOn: p.revisionStartedOn }, day);
  return `Revision ${l.dueStep} is due`;
}

/**
 * The one next action (ADR-038, ARCH-8), built from the owner's problems and lessons and,
 * where it is asked, today's goals. Rumi, the Goal page and Practice read it; leave `blocks`
 * and `untimed` out to ask only what is due and what the current study offers next.
 */
export function nextAction<P extends WorkProblem, L extends WorkLesson>(input: {
  problems: P[];
  topics: WorkTopic[];
  lessons: L[];
  currentTopicId: string | null;
  /** The phase the owner pressed Start in (WI-168). */
  currentPhase?: Phase | null;
  completed?: ReadonlySet<string>;
  day: string;
  blocks?: DayBlock[];
  untimed?: PracticeTarget[];
}): Recommendation | null {
  const { day } = input;
  const study = currentStudy(input);
  const next = curriculumNext(input);
  const due = dueQueue(input, day);
  return recommend({
    blocks: input.blocks ?? [],
    untimed: input.untimed ?? [],
    due: relevantDue(
      {
        problems: due.problems.map((p) => ({
          ...p,
          reason: dueReason(p, day),
        })),
        lessons: due.lessons.map((l) => ({
          ...l,
          reason: 'A lesson revision is due',
        })),
      },
      study?.topic.id ?? null,
    ),
    next,
  });
}
