import 'server-only';
import type { ScheduleUser } from '@/server/lock';
import { dayKey } from '@/lib/time';
import { shiftDay } from '@/lib/day';
import { summaryOn } from '@/features/agent/summary';
import type { AreaFlags } from '@/features/areas/domain';
import { streakFor } from '@/features/streak/service';
import { weekOutcomes } from '@/features/week/page-data';
import { closeWeekWindow } from '@/features/week/close';
import { weekOver } from '@/features/week/domain';
import { reviewWeekParam } from './domain';
import { reviewOf } from './service';

/** The review's answers in the order they are read, with their questions. */
const ANSWERS = [
  ['biggestWin', 'What went well?'],
  ['nextWeekChange', 'What will you change?'],
  ['biggestBlocker', 'What got in the way?'],
  ['lessons', 'What did you learn?'],
  ['carryForward', 'Still to do'],
] as const;

/**
 * One week's review, read only (WI-157, ADR-039): the week is closed on Progress, and `/review`
 * reads a week as it was: its goals with their outcome, its answers and its numbers (goals,
 * days counted, time recorded, every kind). The week that can be closed now offers the way to
 * Progress. Older answers a review held beyond the two Progress asks are shown here only.
 */
export async function reviewWeekPage(
  user: ScheduleUser & AreaFlags,
  query: { week?: string },
  now: Date,
) {
  const zone = user.timezone;
  const w = closeWeekWindow(now, zone);
  const monday = reviewWeekParam(query.week, w.week);
  const [review, [outcome], s, summary] = await Promise.all([
    reviewOf(user.id, monday),
    weekOutcomes(user, monday, shiftDay(monday, 7)),
    streakFor(user, now),
    summaryOn(user),
  ]);
  const today = dayKey(now, zone);
  const over = weekOver(monday, today);
  const goals = outcome?.goals ?? [];
  const done = goals.filter((g) => g.outcome === 'done').length;
  const days = s.counted.filter(
    (d) => d >= monday && d < shiftDay(monday, 7),
  ).length;
  const answers = ANSWERS.flatMap(([key, question]) => {
    const text = review?.[key]?.trim();
    return text ? [{ key, question, text }] : [];
  });
  return {
    monday,
    thisWeek: w.thisWeek,
    over,
    /** The review looks back: › stops at this week. */
    hasNext: monday < w.thisWeek,
    closedAt: review?.completedAt ?? null,
    /** This is the week Progress offers to close now. */
    closable:
      !review?.completedAt &&
      monday === w.week &&
      (goals.length > 0 || !!review || days > 0),
    /** This week, before its Sunday evening: it closes on Progress from then. */
    later: !review?.completedAt && monday === w.thisWeek && !w.evening,
    goals,
    numbers: {
      done,
      total: goals.length,
      days,
      minutes: s.recordedByWeek[monday] ?? 0,
    },
    answers,
    summaryShown: summary,
  };
}
