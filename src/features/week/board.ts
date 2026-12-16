/**
 * The Goal page's one list (2026-12-05, after three independent audits found two lists that
 * disagreed): the week's goals grouped by day, each goal once. A goal sits under the day it is
 * for, with or without a time; a goal for no day, or whose day has passed unfinished, is under
 * "Any day"; a finished goal is under "Completed this week so far", with the earlier days' rows that were
 * done (WI-183). A planned row that is no goal's occurrence (a
 * routine, an interview) is listed under its day too. Pure.
 */
type Occurrence = {
  blockId: string;
  day: string;
  start: Date;
  end?: Date;
  status: string;
  workedMs?: number;
};
export type BoardGoal = {
  id: string;
  done: boolean;
  day: string | null;
  /** A routine's goal (WI-180): one row on each of its days, each with that day's Done. */
  routine?: boolean;
  occurrences: Occurrence[];
};
export type BoardBlock = {
  id: string;
  day: string;
  start: Date;
  status?: string;
};

type BoardRow<G, B> =
  | {
      type: 'goal';
      goal: G;
      /** The time it is planned for on its day, when it has one. */
      at: Date | null;
      blockId: string | null;
      /** The earlier day it was for, when that day passed with the goal still open. */
      was: string | null;
      /** A routine's day (WI-180): that day's row, its own status and end. */
      day?: { status: string; end: Date | null; workedMs: number };
    }
  | { type: 'block'; block: B; at: Date };
export type BoardGroup<G, B> = {
  kind: 'today' | 'day' | 'any' | 'done';
  day: string | null;
  rows: BoardRow<G, B>[];
};

const stillOpen = (o: Occurrence) =>
  o.status === 'PLANNED' || o.status === 'IN_PROGRESS';

export function weekBoard<G extends BoardGoal, B extends BoardBlock>(input: {
  goals: G[];
  blocks: B[];
  /** The seven days of the week shown. */
  days: string[];
  today: string;
  /** Days that have something else to show (WI-161: a job step), so they get their group. */
  alsoDays?: ReadonlySet<string>;
}): {
  groups: BoardGroup<G, B>[];
  /** Earlier days' rows that were done (WI-183): listed with the finished goals. */
  completed: B[];
  /** Earlier days' rows that were not done. */
  missed: B[];
} {
  const { goals, blocks, days, today, alsoDays } = input;
  const byDay = new Map<string, BoardRow<G, B>[]>();
  const any: BoardRow<G, B>[] = [];
  const done: BoardRow<G, B>[] = [];
  const push = (day: string, row: BoardRow<G, B>) =>
    byDay.set(day, [...(byDay.get(day) ?? []), row]);
  const taken = new Set<string>();
  // The done times of a finished goal: its one row under Completed stands for them (a routine
  // all of whose days are done too), so nothing is listed twice. A time of it that was not
  // done stays with the rows not done.
  const settled = new Set<string>();
  for (const goal of goals) {
    for (const o of goal.occurrences) taken.add(o.blockId);
    if (goal.done) {
      for (const o of goal.occurrences)
        if (o.status === 'COMPLETED') settled.add(o.blockId);
      done.push({ type: 'goal', goal, at: null, blockId: null, was: null });
      continue;
    }
    // A routine's goal is on each of its days still to come, today's even once done.
    if (goal.routine) {
      for (const o of goal.occurrences)
        if (o.day >= today && days.includes(o.day) && o.status !== 'CANCELLED')
          push(o.day, {
            type: 'goal',
            goal,
            at: o.start,
            blockId: o.blockId,
            was: null,
            day: {
              status: o.status,
              end: o.end ?? null,
              workedMs: o.workedMs ?? 0,
            },
          });
      continue;
    }
    const next = goal.occurrences
      .filter((o) => stillOpen(o) && o.day >= today && days.includes(o.day))
      .sort((a, b) => +a.start - +b.start)[0];
    if (next)
      push(next.day, {
        type: 'goal',
        goal,
        at: next.start,
        blockId: next.blockId,
        was: null,
      });
    else if (goal.day && goal.day >= today && days.includes(goal.day))
      push(goal.day, {
        type: 'goal',
        goal,
        at: null,
        blockId: null,
        was: null,
      });
    else {
      // Its day passed, or it had a time that passed: it is still to do, on any day left.
      const past = [
        goal.day,
        ...goal.occurrences.filter(stillOpen).map((o) => o.day),
      ]
        .filter((d): d is string => !!d && d < today)
        .sort()
        .at(-1);
      any.push({
        type: 'goal',
        goal,
        at: null,
        blockId: null,
        was: past ?? null,
      });
    }
  }
  // Planned rows that are nobody's occurrence: today and later under their day, the days
  // already past in one list of their own.
  const completed: B[] = [];
  const missed: B[] = [];
  for (const block of blocks) {
    if (block.day < today) {
      if (settled.has(block.id)) continue;
      (block.status === 'COMPLETED' ? completed : missed).push(block);
    } else if (!taken.has(block.id))
      push(block.day, { type: 'block', block, at: block.start });
  }
  const sorted = (rows: BoardRow<G, B>[]) =>
    [...rows].sort((a, b) => {
      // Rows with a time in time order, then the ones for any time that day.
      if (a.at && b.at) return +a.at - +b.at;
      return a.at ? -1 : b.at ? 1 : 0;
    });
  const groups: BoardGroup<G, B>[] = [];
  for (const day of days) {
    if (day < today) continue;
    const rows = byDay.get(day) ?? [];
    // Today is always shown, so there is a place to see that nothing is on it yet.
    if (day === today || rows.length || alsoDays?.has(day))
      groups.push({
        kind: day === today ? 'today' : 'day',
        day,
        rows: sorted(rows),
      });
  }
  if (any.length) groups.push({ kind: 'any', day: null, rows: any });
  if (done.length) groups.push({ kind: 'done', day: null, rows: done });
  return {
    groups,
    completed: completed.sort((a, b) => +a.start - +b.start),
    missed: missed.sort((a, b) => +a.start - +b.start),
  };
}
