import { dayKey } from '@/lib/time';
import type { WeekGoalView } from './page-data';

/**
 * Which of the week's goals belong on a day without a time (WI-152, ADR-036): Home's rule, here
 * since WI-162 so Rumi's `get_goals` reads the same rule without importing Today. Covered by
 * the Home tests (Today re-exports both).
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
    // A routine's goal is its days' rows (WI-180), never a goal "for any time" of its own.
    if (g.routine) return false;
    const onDay = g.occurrences.filter((o) => o.day === day);
    if (g.done)
      return (
        !onDay.length &&
        (g.day === day ||
          (isToday &&
            g.kind === 'own' &&
            !!g.completedAt &&
            dayKey(g.completedAt, zone) === day &&
            // A goal belongs to its own day's count (WI-167, the final audit's T1-16): one
            // finished by completing its time of another day (a session past midnight) is
            // that day's, unless units were logged on it today.
            (g.loggedToday > 0 ||
              !g.occurrences.some(
                (o) => o.day !== day && o.status === 'COMPLETED',
              ))))
      );
    if (onDay.some((o) => stillOpen(o.status))) return false;
    return (
      g.day === day ||
      (isToday && g.kind === 'own' && (g.loggedToday > 0 || onDay.length > 0))
    );
  });
}
