import { plural } from '@/lib/copy';

/**
 * Home's day trail (WI-170, ADR-045), as pure rules: the day's goals as the stops of one route,
 * from the morning to the summit. The stops are the goals Home's list counts ("2 of 5"), so
 * the trail and the count never disagree: the goals with a time in time order, then the goals
 * of the day without one. A goal counted in units that is not finished yet is not a reached
 * stop, even when one of its times is done.
 */

/** At most this many stops are drawn; the band's line names the rest once these are done. */
export const TRAIL_STOPS = 7;

export type TrailStop = {
  key: string;
  title: string;
  /** "07:30", or null for a goal of the day without a time. */
  at: string | null;
  done: boolean;
  /** Its session is running now (WI-182): the line says "On now", not "Next stop". */
  on?: boolean;
  /** Its time has passed and it is not done (WI-182): never the "Next stop". */
  late?: boolean;
  /** The element on the day's list this stop stands for (`block-…`, `goal-…`). */
  anchor: string;
};

/**
 * Whether a goal with a time is done today: its block is completed, and it is not a goal
 * counted in units still to finish (two of five). One rule for Home's count and its trail
 * (WI-171: Home subtracted every unfinished goal, even one whose block was let go, so it
 * could say "0 of 2" while the trail showed one stop done).
 */
export const blockDone = (
  b: { status: string; weekGoalId: string | null },
  unfinished: ReadonlySet<string>,
) =>
  b.status === 'COMPLETED' && !(b.weekGoalId && unfinished.has(b.weekGoalId));

export function trailStops(input: {
  blocks: {
    id: string;
    title: string;
    at: string;
    start: Date;
    /** Its time has passed (the caller's clock). */
    over?: boolean;
    status: string;
    weekGoalId: string | null;
  }[];
  untimed: { id: string; title: string; done: boolean }[];
  /** Goals counted in units still to finish today: a done time of one is not a reached stop. */
  unfinished: ReadonlySet<string>;
}) {
  const timed = input.blocks
    .filter((b) => b.status !== 'CANCELLED')
    .sort((a, b) => +a.start - +b.start)
    .map((b): TrailStop => ({
      key: `block:${b.id}`,
      title: b.title,
      at: b.at,
      done: blockDone(b, input.unfinished),
      on: b.status === 'IN_PROGRESS',
      late: !!b.over && !blockDone(b, input.unfinished),
      anchor: `block-${b.id}`,
    }));
  const loose = input.untimed.map((g): TrailStop => ({
    key: `goal:${g.id}`,
    title: g.title,
    at: null,
    done: g.done,
    anchor: `goal-${g.id}`,
  }));
  const all = [...timed, ...loose];
  return {
    stops: all.slice(0, TRAIL_STOPS),
    /** Goals beyond the drawn stops. */
    more: Math.max(0, all.length - TRAIL_STOPS),
    done: all.filter((s) => s.done).length,
    total: all.length,
  };
}
export type Trail = ReturnType<typeof trailStops>;

/**
 * How far along the route the walker is: each reached stop is one leg, counted in the order of
 * the route, so finishing the evening's goal first still moves the walker one leg.
 */
export const trailLegs = (t: { stops: TrailStop[] }) =>
  t.stops.filter((s) => s.done).length;

/** The line over the trail: "2 of 5 goals", "All 5 goals done", or how to put a stop on it. */
export function trailLine(t: { done: number; total: number }) {
  if (!t.total) return 'Add a goal to put a stop on today’s trail.';
  if (t.done === t.total)
    return t.total === 1 ? 'Your goal is done' : `All ${t.total} goals done`;
  return `${t.done} of ${plural(t.total, 'goal')}`;
}

/** The next stop: the first goal in the line's order not done yet, or none once all are. */
export const nextStop = (t: { stops: TrailStop[] }) =>
  t.stops.find((s) => !s.done) ?? null;

/**
 * The line under the Daily Express's name (WI-170, the owner's ask of 2026-12-13: the goal, not
 * "2 of 3", which read like a time): the next stop with its time, and it changes as the goals
 * are done.
 */
export function nextStopLine(t: {
  stops: TrailStop[];
  done: number;
  total: number;
}) {
  if (!t.total) return 'Add a goal to put a stop on today’s line.';
  // A goal whose session is running is where the day is, not what comes next (WI-182, the
  // owner's report of 2026-12-16: "the session has started, why does it say Next stop?").
  const on = t.stops.find((s) => s.on && !s.done);
  if (on) return `On now: ${on.at ? `${on.at} · ` : ''}${on.title}`;
  // What comes next is a stop still ahead; one whose time has passed is still open, not next
  // (WI-182 walk-through: "Next stop: 4:00 PM" at 5 PM, under a card saying Up next 8 PM).
  const ahead = t.stops.find((s) => !s.done && !s.late);
  if (ahead)
    return `Next stop: ${ahead.at ? `${ahead.at} · ` : ''}${ahead.title}`;
  const s = nextStop(t);
  if (s) return `Still open: ${s.at ? `${s.at} · ` : ''}${s.title}`;
  return t.done === t.total
    ? 'Every stop reached today'
    : `${t.total - t.done} more on the list`;
}

/** What a stop's button adds for a screen reader after its visible words: "stop 2, done". */
export const stopWords = (s: TrailStop, n: number) =>
  `stop ${n}, ${s.done ? 'done' : 'not done yet'}${s.at ? '' : ', any time today'}`;

/**
 * Home's cable line (WI-170, the owner's ask of 2026-12-13: Home in Goal's style): where
 * the stops stand across the picture's 1200-wide box, spread over the valley between the two
 * towers.
 */
export const cableStopX = (i: number, n: number) =>
  300 + ((i + 0.5) * 600) / Math.max(n, 1);

/** Beside the first tower (at 170), clear of it. */
const CABLE_START = 252;

/**
 * Where the cable car waits: by the first tower before any goal is done, at the last stop
 * reached, and at the station once every goal is done.
 */
export function cableCarX(t: {
  stops: TrailStop[];
  done: number;
  total: number;
}) {
  if (t.total > 0 && t.done === t.total) return 1035;
  const legs = trailLegs(t);
  return legs ? cableStopX(legs - 1, t.stops.length) : CABLE_START;
}

/**
 * The part of the 1200×500 picture Home shows: the cable, the car and the meadow. The meadow
 * under the plates is shorter since WI-174 (450, was 480), for the first screen of a laptop.
 */
export const CABLE_VIEW = { x: 0, y: 40, w: 1200, h: 410 };

/** A stop's plate, in % of the picture shown: under its place on the cable, on the meadow. */
export const cablePlate = (i: number, n: number) => ({
  left: (cableStopX(i, n) / CABLE_VIEW.w) * 100,
  top: ((404 - CABLE_VIEW.y) / CABLE_VIEW.h) * 100,
});
