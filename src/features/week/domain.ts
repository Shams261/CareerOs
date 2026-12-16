import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { plural } from '@/lib/copy';
import { formatInTimeZone } from 'date-fns-tz';
import { dayKey, weekdayDate } from '@/lib/time';
import { shiftDay, weekDays, weekOf } from '@/lib/day';

/**
 * This week's goals (WI-152, ADR-036). A week is the owner's Monday to Sunday. A goal is one
 * of three things: a Practice problem, a roadmap item, or the owner's own words. Since WI-178
 * (the owner's decisions of 2026-12-14) every goal is one of the week's, with no limit and no
 * "for one day only", and each day's routine goal counts too (`RoutineGoal`); `listed` stays a
 * column for older rows and is not read by the counts.
 *
 * Everything here is pure: the rules, the counts and the words. The records are written in
 * `service.ts`.
 */
/**
 * A routine in a week, counted as ONE of the week's goals (WI-178, the owner's decision of
 * 2026-12-14: "DSA practice · 3 of 5 days"); done once every one of its days that week is done.
 */
export type RoutineGoal = {
  title: string;
  days: number;
  doneDays: number;
  done: boolean;
};

/** A week's routine occurrences as one goal per routine (pure). */
export function routineWeek(
  rows: { routineKey: string; title: string; done: boolean }[],
): RoutineGoal[] {
  const by = new Map<string, RoutineGoal>();
  for (const r of rows) {
    const g = by.get(r.routineKey) ?? {
      title: r.title,
      days: 0,
      doneDays: 0,
      done: false,
    };
    g.days += 1;
    if (r.done) g.doneDays += 1;
    g.done = g.doneDays === g.days;
    by.set(r.routineKey, g);
  }
  return [...by.values()];
}

/** "DSA practice · 3 of 5 days". */
export const routineLine = (g: RoutineGoal) =>
  `${g.title} · ${g.doneDays} of ${plural(g.days, 'day')}`;

export type GoalKind = 'problem' | 'item' | 'own';
export const goalKind = (g: {
  dsaProblemId: string | null;
  roadmapItemId: string | null;
}): GoalKind => (g.dsaProblemId ? 'problem' : g.roadmapItemId ? 'item' : 'own');

/**
 * A goal as it is read: a problem's goal says what fulfils it. "Practise" is met by any
 * recorded attempt; "Solve … independently" needs an attempt solved on the owner's own.
 */
export const goalLabel = (g: {
  title: string;
  dsaProblemId: string | null;
  independent: boolean;
}) =>
  g.dsaProblemId
    ? g.independent
      ? `Solve ${g.title} independently`
      : `Practise ${g.title}`
    : g.title;

/** Whether an attempt's outcome fulfils a problem's goal. Attempts themselves never change. */
export const attemptFulfils = (
  independent: boolean,
  solved: 'YES' | 'PARTIAL' | 'NO',
) => !independent || solved === 'YES';

const blank = (v: unknown) => (v === '' || v == null ? undefined : v);
const text = (max: number) =>
  z.preprocess(blank, z.string().trim().max(max).optional());
const day = z.preprocess(blank, z.iso.date().optional());

/** The owner's own goal, as typed. Only the title is required. */
export const ownGoalInput = z.object({
  title: z.string().trim().min(1, 'Say what the goal is.').max(160),
  category: text(60),
  goalId: text(60),
  target: z.preprocess(
    blank,
    z.coerce.number().int().min(1).max(1000).optional(),
  ),
  targetUnit: text(40),
  durationMinutes: z.preprocess(
    blank,
    z.coerce.number().int().min(5).max(600).optional(),
  ),
  /** The week it is for; without it, the week of `day`, else this week. */
  weekStart: day,
  /** The day it is for while it has no time. */
  day,
  /** In the week's list. A goal for one day only is `false`. */
  listed: z.preprocess((v) => !(v === false || v === 'false'), z.boolean()),
});

/** A goal for a problem or a roadmap item: "problem:<id>" or "lesson:<id>". */
export const linkedGoalInput = z.object({
  target: z
    .string()
    .max(80)
    .regex(/^(problem|lesson):[A-Za-z0-9_-]+$/, 'Unknown target.'),
  independent: z.preprocess((v) => v === true || v === 'true', z.boolean()),
  weekStart: day,
  day,
});

export const isWeekStart = (d: string) => weekOf(d) === d;
export const inWeekDays = (weekStart: string, d: string) =>
  d >= weekStart && d < shiftDay(weekStart, 7);

/**
 * The rows of one week: its own, and those a release before WI-152 wrote through a review
 * (no `weekStart`; such a row is for the week after its review's). A query filter, pure
 * (WI-156: moved here from the service, so the page loaders read it without the writes).
 */
export const inWeek = (userId: string, weekStart: string) =>
  ({
    userId,
    OR: [
      { weekStart: new Date(weekStart) },
      {
        weekStart: null,
        review: { weekStart: new Date(shiftDay(weekStart, -7)) },
      },
    ],
  }) satisfies Prisma.WeekGoalWhereInput;

/** The week a stored goal is for: its own Monday, or the week after its review's (before WI-152). */
export const goalWeek = (g: {
  weekStart: Date | null;
  review?: { weekStart: Date } | null;
}) =>
  g.weekStart
    ? g.weekStart.toISOString().slice(0, 10)
    : g.review
      ? shiftDay(g.review.weekStart.toISOString().slice(0, 10), 7)
      : null;

/** A week has ended once its Sunday is behind the owner's today. */
export const weekOver = (weekStart: string, today: string) =>
  today >= shiftDay(weekStart, 7);

export type GoalChange = 'done' | 'undo' | 'remove';
/**
 * A finished goal is a fixed fact (WI-156, the owner's rule of 2026-12-07, ADR-036). Done and
 * Not done are refused on a goal whose week has ended and on one that was carried or dropped;
 * Not done only on the owner's day it was finished; a finished goal is never removed. The
 * server asks this before every change and the pages hide what it refuses. The owner's words
 * for the refusal, or null when the change may be made.
 */
export function goalChangeRefused(
  g: { completedAt: Date | null; settledAt: Date | null },
  change: GoalChange,
  at: { over: boolean; today: string; zone: string },
): string | null {
  if (change === 'remove')
    return g.completedAt ? 'A finished goal can’t be removed.' : null;
  if (at.over)
    return change === 'done'
      ? 'That week is over. Carry the goal to this week to finish it there.'
      : 'That week is over; its goals stay as they were.';
  if (g.settledAt)
    return 'This goal was carried or dropped; it stays as it was.';
  if (change === 'undo' && g.completedAt) {
    const day = dayKey(g.completedAt, at.zone);
    if (day !== at.today)
      return `This goal was finished on ${weekdayDate(day)}; it stays done.`;
  }
  return null;
}

/** A counted goal's progress: what is done, of how many, and what is left. */
export function goalProgress(
  g: { target: number | null; startCount: number },
  logged: number,
) {
  if (!g.target) return null;
  const done = Math.min(g.target, g.startCount + logged);
  return { done, target: g.target, left: g.target - done };
}

/** "2 of 5 questions" / "2 of 5". */
export const progressWords = (
  p: { done: number; target: number },
  unit: string | null,
) => `${p.done} of ${p.target}${unit ? ` ${unit}` : ''}`;

/** Days of the week still to come, today included; none once the week is over. */
export const daysLeft = (weekStart: string, today: string) =>
  weekDays(weekStart).filter((d) => d >= today).length;

/**
 * The done times on a day whose Not done the server refuses (WI-156): a time that finished
 * the owner's own goal, when that goal stays done (finished on an earlier day, its week over,
 * or carried or dropped). Another done time of the same goal leaves the goal as it is, so its
 * reset is not refused.
 */
export function keepDoneTimes(
  blocks: { id: string; status: string; weekGoalId: string | null }[],
  goals: {
    id: string;
    kind: GoalKind;
    progress: unknown;
    done: boolean;
    completedAt: Date | null;
    settledAt: Date | null;
    occurrences: { blockId: string; status: string }[];
  }[],
  at: { over: boolean; today: string; zone: string },
) {
  const keep = new Set<string>();
  for (const b of blocks) {
    if (b.status !== 'COMPLETED' || !b.weekGoalId) continue;
    const g = goals.find((x) => x.id === b.weekGoalId);
    if (!g || g.kind !== 'own' || g.progress || !g.done) continue;
    if (
      g.occurrences.some((o) => o.blockId !== b.id && o.status === 'COMPLETED')
    )
      continue;
    if (goalChangeRefused(g, 'undo', at)) keep.add(b.id);
  }
  return keep;
}

/**
 * The week in two numbers: how many goals, how many done. A goal scheduled on three days is
 * one goal; each day's routine goal is one (callers pass the week's goals and its
 * `RoutineGoal`s together, WI-178).
 */
export function weekFact(
  goals: { done: boolean }[],
  weekStart: string,
  today: string,
) {
  const done = goals.filter((g) => g.done).length;
  return {
    total: goals.length,
    done,
    left: goals.length - done,
    daysLeft: daysLeft(weekStart, today),
  };
}
export type WeekFact = ReturnType<typeof weekFact>;

/** "2 of 5 goals · 3 days left", "5 of 5 goals", or null when the week has no goals. */
export function weekLine(f: WeekFact) {
  if (!f.total) return null;
  const count = `${f.done} of ${plural(f.total, 'goal')}`;
  return f.left && f.daysLeft
    ? `${count} · ${plural(f.daysLeft, 'day')} left`
    : count;
}

/**
 * What Carry and Drop are asked about: a past week's goals nobody finished or settled. A routine's
 * goal is never carried (WI-180): next week has its own.
 */
export const unsettled = <
  T extends { done: boolean; settledAt: Date | null; routine?: boolean },
>(
  goals: T[],
) => goals.filter((g) => !g.done && !g.settledAt && !g.routine);

/** "Last week: 3 of 5 done. 2 left." */
export function lastWeekLine(
  goals: { done: boolean; settledAt: Date | null; routine?: boolean }[],
) {
  const left = unsettled(goals).length;
  if (!left) return null;
  const done = goals.filter((g) => g.done).length;
  return `Last week: ${done} of ${goals.length} done. ${left} left.`;
}

/**
 * The week's goals as one line of facts for Rumi (WI-152): the same count Today and Goal show,
 * with the open goals by name, so the three never disagree. Null when the week has no goals.
 */
export function weekFactsLine(
  goals: { done: boolean; title: string }[],
  weekStart: string,
  today: string,
) {
  const line = weekLine(weekFact(goals, weekStart, today));
  if (!line) return null;
  const open = goals
    .filter((g) => !g.done)
    .slice(0, 10)
    .map((g) => `“${g.title}”`);
  return `This week’s goals: ${line}.${open.length ? ` Still open: ${open.join(', ')}.` : ''}`;
}

/** Suggestions offered under "Next from your roadmaps", at most five. */
const SUGGESTIONS = 5;
/**
 * "Next from your roadmaps" on the Goal page (ADR-038, PM-10): the DSA curriculum offers
 * Practice's own next action, never the roadmap's next item, so Practice and Goal name the same
 * work; every other live roadmap offers its next item. A target already among the week's goals
 * is not offered again. With Practice off, the curriculum offers nothing while it is shown in
 * Practice (WI-153).
 */
export function weekSuggestions(input: {
  roadmaps: {
    title: string;
    archivedAt: Date | null;
    key: string | null;
    surface: string | null;
    next: { id: string; title: string } | null;
  }[];
  /** Practice's next action (`nextAction`), or null when Practice is off or offers nothing. */
  practice: { kind: 'problem' | 'lesson'; id: string; title: string } | null;
  practiceOn: boolean;
  dsaKey: string;
  /** "problem:<id>" / "lesson:<id>" targets already among the week's goals. */
  taken: ReadonlySet<string | null>;
}) {
  const dsa = (r: { key: string | null }) => r.key === input.dsaKey;
  const fromPractice =
    input.practiceOn && input.practice
      ? [
          {
            target: `${input.practice.kind}:${input.practice.id}`,
            title: input.practice.title,
            source: 'Practice',
          },
        ]
      : [];
  const fromRoadmaps = input.roadmaps
    .filter((r) => !r.archivedAt && r.next)
    .filter((r) =>
      // The curriculum's suggestion is Practice's while Practice is on; off, it is the
      // roadmap's own only when the curriculum is shown on the Roadmap page.
      dsa(r) ? !input.practiceOn && r.surface !== 'PRACTICE' : true,
    )
    .map((r) => ({
      target: `lesson:${r.next!.id}`,
      title: r.next!.title,
      source: r.title,
    }));
  return [...fromPractice, ...fromRoadmaps]
    .filter((x) => !input.taken.has(x.target))
    .slice(0, SUGGESTIONS);
}

/**
 * The week's Big 3 (WI-179, the owner's ask of 2026-12-14: "top 3 goals of the week, and
 * something that acknowledges finishing one"). Up to three of a week's goals carry a star and a
 * place (`bigRank`); finishing one gives a ticket, finishing all three the week's ticket. The
 * tickets are read from the records (`completedAt`), never stored. Pure.
 */
export const BIG_THREE = 3;

/** The week's Big 3 in their order, each with whether it is done. */
export function bigThree<T extends { big: number | null; done: boolean }>(
  goals: T[],
): T[] {
  return goals
    .filter((g) => g.big != null)
    .sort((a, b) => (a.big ?? 0) - (b.big ?? 0));
}

/** The first free place among the Big 3, or null when all three are taken. */
export function freeBigPlace(taken: (number | null)[]): number | null {
  for (let p = 1; p <= BIG_THREE; p++) if (!taken.includes(p)) return p;
  return null;
}

/** How long a just-finished Big 3 shows its ticket on Home and Goal. */
const TICKET_MS = 3 * 60_000;

/**
 * The ticket for a Big 3 finished a moment ago, or the week's ticket when it was the last of
 * three; null when nothing was just finished. Its words are facts only: the goal, the day, how
 * many of the Big 3 are done.
 */
export function ticketFor(
  goals: {
    id: string;
    title: string;
    big: number | null;
    done: boolean;
    completedAt: Date | null;
  }[],
  now: Date,
  zone: string,
) {
  const big = bigThree(goals);
  const fresh = big
    .filter(
      (g) =>
        g.done &&
        g.completedAt &&
        +now - +g.completedAt >= 0 &&
        +now - +g.completedAt < TICKET_MS,
    )
    .sort((a, b) => +b.completedAt! - +a.completedAt!)[0];
  if (!fresh) return null;
  const done = big.filter((g) => g.done).length;
  const day = weekdayDate(dayKey(fresh.completedAt!, zone));
  return {
    goalId: fresh.id,
    title: fresh.title,
    day,
    done,
    of: big.length,
    week: big.length === BIG_THREE && done === BIG_THREE,
  };
}
export type Ticket = NonNullable<ReturnType<typeof ticketFor>>;

/**
 * When Done opens (WI-180, the owner's rule of 2026-12-15; WI-182, 2026-12-16): a goal is done
 * on its own day, never before, and one with a time only once its time is done: started, its
 * whole length recorded in sessions (its timer ended); never started, its planned end passed. A
 * session merely started does not open it (WI-182: Start then Done ten seconds later finished a ninety-minute goal); the owner
 * adjusts the goal's length instead (`adjustLength`), which is noted on the session. A day
 * already past takes Done, so a late day can still be closed. Null: Done is
 * open; otherwise the words that say why not, which the server answers with too.
 */
export function doneRefused(
  goal: {
    /** The day it is for (its occurrence's, or the goal's own), or null for any day. */
    day: string | null;
    /** Its occurrence's start and end, when it has a time. */
    start?: Date | null;
    end: Date | null;
    /** The time recorded on it so far, a running session counted to now, in ms. */
    workedMs?: number;
  },
  now: Date,
  zone: string,
): string | null {
  const today = dayKey(now, zone);
  if (goal.day && goal.day > today)
    return `It is for ${weekdayDate(goal.day)}: Done opens on that day.`;
  // A day gone by is closed late as the owner says it; a goal with no time is done any time.
  if ((goal.day && goal.day < today) || !goal.end) return null;
  const worked = goal.workedMs ?? 0;
  // Its whole length worked opens Done whenever that was (WI-182 review: a goal for 10 PM
  // started at 7 PM is done at 8, when its timer ends, not at 11).
  if (goal.start && worked >= +goal.end - +goal.start) return null;
  // Once started, only its timer opens Done (WI-182, the owner's choice of 2026-12-16): after a
  // pause the planned end could pass with most of the work undone, and Done opened while the
  // timer still showed time left. Stopping short is said by adjusting its time.
  if (worked > 0)
    return 'Done opens when its timer ends. Stopping here? Adjust its time.';
  // Never started: its planned time has to be over.
  if (+now >= +goal.end) return null;
  return `Done opens at ${formatInTimeZone(goal.end, zone, 'h:mm a')}, when its time is over. Finishing early? Adjust its time.`;
}

/** The time recorded on a goal's sessions, a running one counted to `now`, in ms. */
export const workedMs = (
  sessions: { startedAt: Date; endedAt: Date | null }[],
  now: Date,
) => sessions.reduce((n, s) => n + (+(s.endedAt ?? now) - +s.startedAt), 0);

/**
 * A move that counts (WI-180, the owner's rule of 2026-12-15: "we tend to put things off"): to a
 * later day than the one it was for. A goal moves so once a week; pulling it earlier, or giving
 * a goal for any day its day, is planning and never counts.
 */
export const movesLater = (from: string | null, to: string) =>
  from != null && to > from;
export const MOVED_ONCE =
  'This goal was moved once already this week. Do it, or drop it when the week closes.';
