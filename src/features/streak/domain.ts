import { shiftDay, weekDays } from '@/lib/day';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';

/**
 * The streak (WI-150, ADR-035), by the owner's rules of 2026-12-02. Pure.
 *
 * - Every day of the week counts, and a day counts with 25 minutes recorded (any kind) or one
 *   goal, problem or lesson done or logged.
 * - A day with neither ends the run, unless it is bridged: the day after it, once that day
 *   counts, the owner may spend one saved point and say why. Two days without work end it.
 * - Points: one at the start, one more for every seven counted days, never more than two.
 *
 * Nothing here is stored except the bridges; the run is counted from the records each time.
 */
const DAY_MINUTES = 25;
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
  /** Runs that ended, in order (WI-157: the run history); bridged days a point kept. */
  const runs: number[] = [];
  const bridged: string[] = [];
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
        bridged.push(d);
      } else {
        broke = run > 0 ? { day: d, was: run } : null;
        if (run > 0) runs.push(run);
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
    /** What that day held, in minutes (WI-156): the bridge's question says it. */
    brokeMinutes: open ? (facts.get(open.day)?.minutes ?? 0) : 0,
    /** The first day with anything recorded in the window: what the bests cover. */
    since: [...facts.keys()].sort()[0] ?? null,
    /** The bridge can be made now: today counts and a point is saved. */
    canBridge: !!open && todayCounts && points > 0,
    /** Yesterday was brought back with a point (WI-157): the bridge's card says so today. */
    bridgedYesterday: bridged.at(-1) === yesterday,
    /** Runs that ended, oldest first; the current one is `current`. */
    runs,
    /** Days that counted, oldest first, today included once it counts. */
    counted: days,
    /** Days a saved point kept in a run. */
    bridged,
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

/** Days of a week's dots that counted (WI-157): "5 of 7 days counted". */
export const daysCounted = (week: { dot: Dot }[]) =>
  week.filter((d) => d.dot === 'counted').length;

/**
 * The streak and the week as one line of facts, for Rumi and for the brief Rumi opens with:
 * "Day 6, today still open (12 of 25 min). 2 of 7 days counted this week. 1 of 2 points saved."
 * Since WI-157 (ADR-039) the week is told in days by this rule, never in sessions.
 */
export function streakFacts(s: StreakState) {
  const day = s.current
    ? `Day ${s.current}`
    : s.broke
      ? `The run of ${s.broke.was} ended yesterday`
      : 'No streak yet';
  const today = s.todayCounts
    ? 'today counts'
    : `today still open (${Math.min(s.todayMinutes, DAY_MINUTES)} of ${DAY_MINUTES} min)`;
  return `${day}, ${today}. ${daysCounted(s.week)} of 7 days counted this week. ${s.points} of ${MAX_POINTS} points saved.`;
}

/**
 * What the day that ended the run held, in words (WI-156, PM-7): "Wed 25 Nov had 20 of 25
 * min" when something was recorded, "Nothing was recorded on Wed 25 Nov" when nothing was.
 */
export function brokeFact(day: string, minutes: number) {
  return minutes > 0
    ? `${weekdayDate(day)} had ${Math.min(minutes, DAY_MINUTES)} of ${DAY_MINUTES} min`
    : `Nothing was recorded on ${weekdayDate(day)}`;
}
/**
 * Why Bring it back cannot be pressed yet (WI-157, S): said beside the disabled button, from
 * today's minutes. Null once today counts.
 */
export const bridgeWaiting = (s: {
  todayCounts: boolean;
  todayMinutes: number;
}) =>
  s.todayCounts
    ? null
    : `Available once today counts: ${Math.min(s.todayMinutes, DAY_MINUTES)} of ${DAY_MINUTES} min`;

/** The bridge's question, from the records (WI-156): never "Why was yesterday empty?". */
export const bridgeQuestion = (day: string, minutes: number) =>
  `${brokeFact(day, minutes)}. What got in the way?`;

/**
 * The written rule (WI-156, PM-10): a goal done or logged counts (ADR-036); a problem or a
 * lesson is named only while Practice is on.
 */
const oneOf = (practice: boolean) =>
  `one ${practice ? 'goal, problem or lesson' : 'goal'} done or logged`;
export const dayRule = (practice: boolean) =>
  `${DAY_MINUTES} minutes, or ${oneOf(practice)}`;

/**
 * The run's one headline (WI-156, ARCH-12): the day in a row; the run that ended yesterday,
 * said once; "No streak yet" only before any day ever counted.
 */
export function runHeadline(s: {
  current: number;
  broke: { was: number } | null;
  lastCounted: string | null;
}) {
  if (s.current) return `Day ${s.current}`;
  if (s.broke) return `Your ${plural(s.broke.was, 'day')} in a row ended`;
  return s.lastCounted ? 'A new run starts today' : 'No streak yet';
}

/**
 * Where today stands (WI-156): counted, or the minutes so far with a running session's own
 * minutes in them, and what else would count. A running session counts once it ends.
 */
export function openDayLine(
  s: { todayCounts: boolean; todayMinutes: number; runningSince: Date | null },
  practice: boolean,
  now: Date,
) {
  if (s.todayCounts) return 'Today counts.';
  const running = s.runningSince
    ? Math.max(0, Math.floor((+now - +s.runningSince) / 60_000))
    : 0;
  const total = s.todayMinutes + running;
  if (s.runningSince && total >= DAY_MINUTES)
    return 'A session is running: today counts once it ends.';
  const so = `${Math.min(total, DAY_MINUTES)} of ${DAY_MINUTES} min`;
  return `Today is open: ${so}${s.runningSince ? ' with a session running' : ''}, or ${oneOf(practice)}.`;
}
