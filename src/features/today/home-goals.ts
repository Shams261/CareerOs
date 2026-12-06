import { dayKey } from '@/lib/time';
import { plural } from '@/lib/copy';
import { progressWords, weekLine, type WeekFact } from '@/features/week/domain';
import type { WeekGoalView } from '@/features/week/page-data';

/**
 * Home's goals (WI-152, ADR-036), as pure rules: which of the week's goals belong on a day
 * without a time, which of four states the top of Today is in, and the one acknowledgement a
 * finished goal gets.
 */

/** An occurrence that is still to do: planned or begun, not finished, skipped or cancelled. */
const stillOpen = (status: string) =>
  status === 'PLANNED' || status === 'IN_PROGRESS';

/**
 * Whether an open goal is for this day: set for it, or started on it without a day of its own
 * (Start from the week's list makes today's occurrence and leaves the goal's day unset).
 */
export const forDay = (
  g: {
    day: string | null;
    occurrences: { day: string }[];
    /** Carried into a later week, or dropped: its rest is no longer for any day of this one. */
    settledAt?: Date | null;
  },
  day: string,
) =>
  !g.settledAt &&
  (g.day === day || (!g.day && g.occurrences.some((o) => o.day === day)));

/**
 * The goals of a day that are not waiting at a time on it: those set for that day with no
 * occurrence still to do, and, today, the owner's own goals that work was logged on or that
 * were finished today (so what was done stays in view after the rest moved to another day).
 *
 * An open goal whose session for today has ended is still for today: five questions with one
 * session behind them and none logged yet keep their Start, their count and their Move here.
 * A goal that is done and has a row on the day's list is shown there only.
 */
export function untimedGoals(
  week: WeekGoalView[],
  day: string,
  zone: string,
  isToday: boolean,
) {
  return week.filter((g) => {
    const onDay = g.occurrences.filter((o) => o.day === day);
    if (g.done)
      return (
        !onDay.length &&
        (g.day === day ||
          (isToday &&
            g.kind === 'own' &&
            !!g.completedAt &&
            dayKey(g.completedAt, zone) === day))
      );
    if (onDay.some((o) => stillOpen(o.status))) return false;
    return (
      g.day === day ||
      (isToday && g.kind === 'own' && (g.loggedToday > 0 || onDay.length > 0))
    );
  });
}

/** The four states of Today's top, and the two the launcher keeps for a session in hand. */
export type HomeHero =
  | { kind: 'launcher' }
  /** A goal whose planned time has passed with nothing recorded. */
  | { kind: 'passed'; blockId: string }
  /** A goal for today with no time: start it, finish it or move it. */
  | { kind: 'goal'; goalId: string }
  /** Nothing is planned today. */
  | { kind: 'empty' }
  /** Everything planned today has an answer. */
  | { kind: 'done' };

export function homeHero(input: {
  /** The launcher's own state: a running session, a goal that is on now, or the next one. */
  launcher: 'running' | 'current' | 'next' | 'reconcile' | 'done';
  /** Today's timed goals whose time has passed with no record and no decision, earliest first. */
  passed: { id: string }[];
  /** Today's goals without a time still to come. */
  untimed: {
    id: string;
    done: boolean;
    day: string | null;
    occurrences: { day: string }[];
    settledAt?: Date | null;
  }[];
  today: string;
  /** How many goals today has in all. */
  planned: number;
}): HomeHero {
  if (['running', 'current', 'next'].includes(input.launcher))
    return { kind: 'launcher' };
  if (input.passed[0]) return { kind: 'passed', blockId: input.passed[0].id };
  const open = input.untimed.find((g) => !g.done && forDay(g, input.today));
  if (open) return { kind: 'goal', goalId: open.id };
  return input.planned ? { kind: 'done' } : { kind: 'empty' };
}

/** How long a finished goal is acknowledged for. */
const BANNER_MINUTES = 10;

export type DoneBanner = {
  /** What was acknowledged: dismissing it is remembered by this key. */
  key: string;
  title: string;
  line: string;
};

/**
 * The acknowledgement after a goal: the specific work, once. The latest of: units logged on a
 * counted goal, one of the week's goals fulfilled, or a completed block, within the last ten
 * minutes. It says what was done, where today stands and where the week stands; no score.
 */
export function doneBanner(input: {
  blocks: {
    id: string;
    title: string;
    status: string;
    completedAt: Date | null;
    weekGoalId: string | null;
    minutes: number;
  }[];
  goals: WeekGoalView[];
  now: Date;
  today: { done: number; planned: number };
  week: WeekFact | null;
}): DoneBanner | null {
  const since = +input.now - BANNER_MINUTES * 60_000;
  const recent = (d: Date | null | undefined): d is Date =>
    !!d && +d >= since && +d <= +input.now;
  type Found = { at: Date; key: string; title: string; detail: string };
  const found: Found[] = [];
  const counted = new Set<string>();
  for (const g of input.goals) {
    if (g.progress && g.lastLogged && recent(g.lastLogged.at)) {
      counted.add(g.id);
      found.push({
        at: g.lastLogged.at,
        key: `log:${g.id}:${+g.lastLogged.at}`,
        title: g.done ? `Goal done: ${g.title}` : `Logged: ${g.title}`,
        detail: `${progressWords(g.progress, g.unit)}${g.progress.left ? ` · ${g.progress.left} left` : ''}`,
      });
    } else if (recent(g.completedAt)) {
      counted.add(g.id);
      found.push({
        at: g.completedAt,
        key: `goal:${g.id}`,
        title: `Goal done: ${g.title}`,
        detail: '',
      });
    }
  }
  for (const b of input.blocks) {
    if (
      b.status !== 'COMPLETED' ||
      !recent(b.completedAt) ||
      (b.weekGoalId && counted.has(b.weekGoalId))
    )
      continue;
    // A session on a goal that is not finished yet (two of five, or nothing logged so far)
    // is acknowledged as the work it was, never as the goal being done.
    const goal = b.weekGoalId
      ? input.goals.find((g) => g.id === b.weekGoalId)
      : undefined;
    const partial = !!goal?.progress && !goal.done;
    found.push({
      at: b.completedAt,
      key: `block:${b.id}`,
      title: `${partial ? 'Worked on' : 'Goal done'}: ${b.title}`,
      detail: [
        b.minutes ? `${b.minutes} min` : '',
        partial ? progressWords(goal!.progress!, goal!.unit) : '',
      ]
        .filter(Boolean)
        .join(' · '),
    });
  }
  const latest = found.sort((a, b) => +b.at - +a.at)[0];
  if (!latest) return null;
  const today = input.today.planned
    ? `${input.today.done} of ${plural(input.today.planned, 'goal')} today.`
    : '';
  const week = input.week && weekLine(input.week);
  return {
    key: latest.key,
    title: latest.detail ? `${latest.title} · ${latest.detail}` : latest.title,
    line: [today, week ? `This week: ${week}.` : ''].filter(Boolean).join(' '),
  };
}
