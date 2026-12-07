/**
 * The one recommendation Practice makes (WI-152, ADR-036). Pure. In order:
 *
 * 1. an unfinished session: one running now on a Practice problem or lesson, else one paused
 *    today (a session recorded on it and none running, however short: WI-154);
 * 2. what the owner planned for today: a goal on today's list that names a problem or a
 *    lesson, the earliest first, then today's goals without a time;
 * 3. recall that is due, the working pattern's first;
 * 4. the next lesson or problem in curriculum order.
 *
 * It chooses; it never starts, completes or logs anything.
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

export type Recommendation = PracticeTarget & {
  reason: 'unfinished' | 'planned' | 'due' | 'next';
  /** The goal on today's list it belongs to, when there is one. */
  blockId: string | null;
  running: boolean;
  /** Paused: Resume continues it, and Practice offers no second Start (WI-154). */
  paused: boolean;
  recorded: number;
  /** When it is planned for, for a goal with a time. */
  start: Date | null;
};

export function recommend(input: {
  /** Today's open goals that name a problem or a lesson, earliest first. */
  blocks: DayBlock[];
  /** Today's goals without a time that name a problem or a lesson. */
  untimed: PracticeTarget[];
  /** Recall that is due, most relevant first; guides are already left out. */
  due: PracticeTarget[];
  /** The next lesson or problem in curriculum order. */
  next: PracticeTarget | null;
}): Recommendation | null {
  const of = (
    t: PracticeTarget,
    reason: Recommendation['reason'],
    block: DayBlock | null = null,
  ): Recommendation => ({
    kind: t.kind,
    id: t.id,
    title: t.title,
    reason,
    blockId: block?.blockId ?? null,
    running: block?.running ?? false,
    paused: block?.paused ?? false,
    recorded: block?.recorded ?? 0,
    start: block?.start ?? null,
  });
  const unfinished =
    input.blocks.find((b) => b.running) ??
    input.blocks.find((b) => b.paused || b.recorded > 0);
  if (unfinished) return of(unfinished, 'unfinished', unfinished);
  if (input.blocks[0]) return of(input.blocks[0], 'planned', input.blocks[0]);
  if (input.untimed[0]) return of(input.untimed[0], 'planned');
  if (input.due[0]) return of(input.due[0], 'due');
  return input.next ? of(input.next, 'next') : null;
}

/**
 * Due recall in the order it is offered: the working pattern's first, problems before
 * lessons, each list keeping its own order (shakiest and oldest first).
 */
export function relevantDue(
  due: {
    problems: { id: string; title: string; topicId: string }[];
    lessons: { id: string; title: string; topicId: string | null }[];
  },
  workingTopicId: string | null,
): PracticeTarget[] {
  const all = [
    ...due.problems.map((p) => ({
      kind: 'problem' as const,
      id: p.id,
      title: p.title,
      topicId: p.topicId as string | null,
    })),
    ...due.lessons.map((l) => ({
      kind: 'lesson' as const,
      id: l.id,
      title: l.title,
      topicId: l.topicId,
    })),
  ];
  const mine = (t: { topicId: string | null }) =>
    !!workingTopicId && t.topicId === workingTopicId;
  return [...all.filter(mine), ...all.filter((t) => !mine(t))].map(
    ({ kind, id, title }) => ({ kind, id, title }),
  );
}
