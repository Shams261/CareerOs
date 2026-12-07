import { shiftDay, weekDays } from '@/lib/day';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';

/**
 * The streak (WI-150, ADR-035), by the owner's rules of 2026-12-02. Pure.
 *
 * - Every day of the week counts, and a day counts with 25 minutes of recorded focus or one
 *   problem or lesson logged.
 * - A day with neither ends the run, unless it is bridged: the day after it, once that day
 *   counts, the owner may spend one saved point and say why. Two days without work end it.
 * - Points: one at the start, one more for every seven counted days, never more than two.
 *
 * Nothing here is stored except the bridges; the run is counted from the records each time.
 */
export const DAY_MINUTES = 25;
export const MAX_POINTS = 2;
export const POINT_EVERY = 7;

const daysApart = (from: string, to: string) =>
  Math.round(
    (+new Date(`${to}T12:00:00Z`) - +new Date(`${from}T12:00:00Z`)) /
      86_400_000,
  );
/** After this many days without counted work, Today offers a restart. */
export const RESTART_AFTER_DAYS = 7;

/**
 * What Progress counts as "lessons done" (ADR-038, PM-10): an item of the DSA curriculum that
 * Practice shows as a lesson, the same set as Practice's "N of M lessons done". An item that
 * mirrors a problem (a question reference) is the problem's, and other roadmaps' items are not
 * lessons. The streak still counts any item marked done.
 */
export const isPracticeLesson = (i: {
  dsaProblemId: string | null;
  practiceRole: string | null;
  roadmap: { key: string | null };
}) =>
  i.roadmap.key === DSA_ROADMAP_KEY &&
  !i.dsaProblemId &&
  !!i.practiceRole &&
  i.practiceRole !== 'QUESTION';

export type DayFact = { minutes: number; logged: number };
export const counts = (f: DayFact | undefined) =>
  !!f && (f.minutes >= DAY_MINUTES || f.logged >= 1);

export type Dot = 'counted' | 'bridged' | 'none' | 'open' | 'ahead';

export function streakState(input: {
  /** Per owner-calendar day: recorded minutes and things logged. */
  facts: ReadonlyMap<string, DayFact>;
  /** Bridged days. */
  repairs: ReadonlySet<string>;
  today: string;
}) {
  const { facts, repairs, today } = input;
  const days = [...facts.keys()].filter((d) => counts(facts.get(d))).sort();
  const first = days[0];
  let run = 0,
    best = 0,
    points = 1,
    total = 0;
  /** The run that ended yesterday, when it did: what a bridge would bring back. */
  let broke: { day: string; was: number } | null = null;
  const bump = () => {
    run += 1;
    total += 1;
    best = Math.max(best, run);
    if (total % POINT_EVERY === 0) points = Math.min(MAX_POINTS, points + 1);
  };
  if (first)
    for (let d = first; d < today; d = shiftDay(d, 1)) {
      if (counts(facts.get(d))) {
        bump();
        broke = null;
      } else if (repairs.has(d) && run > 0) {
        points = Math.max(0, points - 1);
      } else {
        broke = run > 0 ? { day: d, was: run } : null;
        run = 0;
      }
    }
  const todayCounts = counts(facts.get(today));
  const yesterday = shiftDay(today, -1);
  // Only yesterday can still be bridged: a run that ended earlier is gone.
  const open = broke && broke.day === yesterday ? broke : null;
  if (todayCounts) bump();
  const week = weekDays(today).map((day): { day: string; dot: Dot } => ({
    day,
    dot:
      // A day before the first counted one has no run to end: it reads like a day ahead.
      day > today || !first || day < first
        ? day === today
          ? 'open'
          : 'ahead'
        : counts(facts.get(day))
          ? 'counted'
          : repairs.has(day)
            ? 'bridged'
            : day === today
              ? 'open'
              : 'none',
  }));
  return {
    /** Whole days since the last day that counted (0 when today counts); null if none ever did. */
    idleDays: days.length ? daysApart(days[days.length - 1], today) : null,
    /** The last day that counted; null if none ever did. The Restart offer is about the gap after it. */
    lastCounted: days[days.length - 1] ?? null,
    /** Days in a row, today included once it counts. */
    current: run,
    best,
    points,
    todayCounts,
    /** Today's facts, for "12 of 25 min". */
    todayMinutes: facts.get(today)?.minutes ?? 0,
    /** The run that ended yesterday and can still be brought back today. */
    broke: open,
    /** The bridge can be made now: today counts and a point is saved. */
    canBridge: !!open && todayCounts && points > 0,
    week,
  };
}
export type StreakState = ReturnType<typeof streakState>;

/** The reasons offered for a bridge; "Other" takes the owner's own words. */
export const BRIDGE_REASONS = [
  'Sick',
  'Family',
  'Travel',
  'Interview day',
  'Work ran late',
  'Other',
] as const;

/**
 * The streak and the week as one line of facts, for Rumi and for the brief Rumi opens with:
 * "Day 6, today still open (12 of 25 min). 2 of 5 sessions this week. 1 point saved."
 */
export function streakFacts(
  s: StreakState & { commitment: { done: number; target: number } },
) {
  const day = s.current
    ? `Day ${s.current}`
    : s.broke
      ? `The run of ${s.broke.was} ended yesterday`
      : 'No streak yet';
  const today = s.todayCounts
    ? 'today counts'
    : `today still open (${Math.min(s.todayMinutes, DAY_MINUTES)} of ${DAY_MINUTES} min)`;
  return `${day}, ${today}. ${s.commitment.done} of ${s.commitment.target} sessions this week. ${s.points} of ${MAX_POINTS} points saved.`;
}
