import 'server-only';
import type { ScheduleUser } from '@/server/lock';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import {
  goalsDoneByWeek,
  weekGoals,
  weekOutcomes,
} from '@/features/week/page-data';
import { closeWeekState, closeWeekWindow } from '@/features/week/close';
import { MAX_WEEK_GOALS } from '@/features/week/domain';
import { streakFor } from '@/features/streak/service';
import { openDayLine, runHeadline } from '@/features/streak/domain';
import { reviewOf } from '@/features/review/service';
import { seasonFor } from '@/features/look-back/service';
import { shiftDay } from '@/lib/day';
import {
  bestsList,
  daysIn,
  dotWords,
  earlierWeekLine,
  recordedLine,
  runHistory,
  weekNumber,
} from './domain';

/** The signed-in owner: the id, the zone and the two area switches. */
type Owner = ScheduleUser & AreaFlags;

/**
 * Progress, read in one place (WI-156, ARCH-14; redrawn in WI-157, ADR-039): the streak, this
 * week's one number and the week that can be closed are the page's own; the history and the
 * season are read by their own sections (`progressHistory`, `progressSeason`), so one of them
 * failing leaves the rest. The words come from the streak's, the week's and Progress's
 * domains, the same rules Home and Goal use.
 */
export async function progressPage(user: Owner, now: Date) {
  const w = closeWeekWindow(now, user.timezone);
  const [s, goals, [closing], review] = await Promise.all([
    streakFor(user, now),
    weekGoals(user, w.thisWeek, now),
    // The week that can be closed, each goal with its outcome (carried, dropped, done, open).
    weekOutcomes(user, w.week, shiftDay(w.week, 7)),
    reviewOf(user.id, w.week),
  ]);
  const close = closeWeekState({
    now,
    zone: user.timezone,
    week: {
      closed: !!review?.completedAt,
      started: !!review,
      total: closing?.total ?? 0,
      done: closing?.done ?? 0,
      daysCounted: daysIn(s.counted, w.week),
    },
    thisWeekGoals: goals.filter((g) => g.listed).length,
  });
  // The goals the card adds to: the week after the one it closes (this week, or next week on
  // a Sunday evening).
  const next =
    close?.kind === 'close'
      ? close.next === w.thisWeek
        ? goals
        : await weekGoals(user, close.next, now)
      : [];
  const { practice } = areasOf(user);
  const number = weekNumber(goals, s.week);
  return {
    s,
    today: w.today,
    thisWeek: w.thisWeek,
    /** "Day 6", or the run that ended, said once (ARCH-12). */
    headline: runHeadline(s),
    openLine: openDayLine(s, practice, now),
    /** The run that ended yesterday; the heading already says it when no run goes on. */
    brokeSaid: !!s.broke && !s.current,
    number,
    recorded: recordedLine(s.thisWeek.minutes),
    dots: dotWords(s.week),
    runs: runHistory({ since: s.since, runs: s.runs, current: s.current }),
    close,
    /** What the Close the week card shows: the week's goals, its answers, the next week's. */
    card:
      close?.kind === 'close'
        ? {
            goals: closing?.goals ?? [],
            review: review
              ? {
                  biggestWin: review.biggestWin,
                  nextWeekChange: review.nextWeekChange,
                }
              : null,
            next: next.filter((g) => g.listed),
            nextRoom: next.filter((g) => g.listed).length < MAX_WEEK_GOALS,
          }
        : null,
  };
}
export type ProgressView = Awaited<ReturnType<typeof progressPage>>;

/** The season line's read: its own, cached and area-aware (ARCH-5, ARCH-6). */
export const progressSeason = (user: Owner, now: Date) => seasonFor(user, now);

/** Earlier weeks shown, the run's bests beside them. */
const WEEKS = 8;
/**
 * Earlier weeks as they were recorded, newest first (WI-152; rows and bests since WI-157): each
 * week's goals with their outcome and its days counted, and the owner's bests. A week with
 * neither a goal nor a counted day is left out.
 */
export async function progressHistory(user: Owner, now: Date) {
  const s = await streakFor(user, now);
  const thisWeek = closeWeekWindow(now, user.timezone).thisWeek;
  const from = shiftDay(thisWeek, -7 * WEEKS);
  const [outcomes, goalsByWeek] = await Promise.all([
    weekOutcomes(user, from, thisWeek),
    s.since ? goalsDoneByWeek(user, s.since) : {},
  ]);
  const rows = Array.from({ length: WEEKS }, (_, i) =>
    shiftDay(thisWeek, -7 * (i + 1)),
  )
    .map((monday) => {
      const o = outcomes.find((x) => x.weekStart === monday);
      const days = daysIn(s.counted, monday);
      const row = {
        weekStart: monday,
        total: o?.total ?? 0,
        done: o?.done ?? 0,
        carried: o?.carried ?? 0,
        dropped: o?.dropped ?? 0,
        days,
        goals: o?.goals ?? [],
      };
      return { ...row, line: earlierWeekLine(row) };
    })
    .filter((r) => r.total || r.days);
  return {
    rows,
    since: s.since,
    bests: bestsList({
      longestRun: s.best,
      counted: s.counted,
      goalsByWeek,
    }),
  };
}
