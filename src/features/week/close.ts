import { dayKey, hhmm } from '@/lib/time';
import { isSunday, shiftDay, weekOf } from '@/lib/day';

/**
 * Closing a week (WI-157, ADR-039): the Weekly review is a card on Progress. Pure: when the
 * card shows, which week it closes, and which week a carried goal goes to.
 */

/** A week can be closed from this hour of its own Sunday, the owner's clock (as Close the day). */
const CLOSE_FROM = '17:00';

/**
 * The week the owner can close now: this week from Sunday 17:00, otherwise last week. `evening`
 * says it is the Sunday evening of the week itself.
 */
export function closeWeekWindow(now: Date, zone: string) {
  const today = dayKey(now, zone);
  const thisWeek = weekOf(today);
  const evening = isSunday(today) && hhmm(now, zone) >= CLOSE_FROM;
  return {
    today,
    thisWeek,
    evening,
    week: evening ? thisWeek : shiftDay(thisWeek, -7),
  };
}

/** What Progress knows of the week that can be closed. */
export type WeekToClose = {
  /** Its review was completed. */
  closed: boolean;
  /** A review row was started (answers saved). */
  started: boolean;
  /** Its listed goals, and how many of them were done. */
  total: number;
  done: number;
  /** Days of it that counted for the streak. */
  daysCounted: number;
};

export type CloseWeekState =
  | {
      kind: 'close';
      /** The week to close. */
      week: string;
      /** The week its new goals are for: the week after it. */
      next: string;
      /** Sunday evening of the week itself (else the week has ended). */
      evening: boolean;
    }
  | { kind: 'closed'; week: string; done: number; total: number }
  | { kind: 'choose'; week: string }
  | null;

/**
 * Progress's first thing (WI-157, the owner's decision of 2026-12-07):
 *
 * - From Sunday 17:00 until the week is closed, and on Monday or later while last week is not
 *   closed: the card that closes it. A week with nothing in it (no goal, no answer, no day that
 *   counted) has nothing to close.
 * - On Monday, once there is nothing left to close and this week has no goals: one line that
 *   leads to choosing them.
 * - Once closed: a short confirmation, on that Sunday evening and on the Monday after it.
 * - Any other time: nothing; the page only reads.
 */
export function closeWeekState(input: {
  now: Date;
  zone: string;
  week: WeekToClose;
  /** This week's listed goals. */
  thisWeekGoals: number;
}): CloseWeekState {
  const w = closeWeekWindow(input.now, input.zone);
  const { week } = input;
  const hasWork = week.total > 0 || week.started || week.daysCounted > 0;
  if (hasWork && !week.closed)
    return {
      kind: 'close',
      week: w.week,
      next: shiftDay(w.week, 7),
      evening: w.evening,
    };
  const monday = w.today === w.thisWeek;
  if (monday && input.thisWeekGoals === 0)
    return { kind: 'choose', week: w.thisWeek };
  if (week.closed && (w.evening || monday))
    return { kind: 'closed', week: w.week, done: week.done, total: week.total };
  return null;
}

/**
 * The week a goal is carried to (WI-157): the week the owner is in, once the goal's week has
 * ended; on its own Sunday from 17:00, the week after it, so Close the week can carry it. Null
 * while the goal's week is still on.
 */
export function carryTo(goalWeek: string, now: Date, zone: string) {
  const w = closeWeekWindow(now, zone);
  if (w.thisWeek > goalWeek) return w.thisWeek;
  if (w.evening && w.thisWeek === goalWeek) return shiftDay(goalWeek, 7);
  return null;
}
