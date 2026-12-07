import 'server-only';
import type { ScheduleUser } from '@/server/lock';
import { dayKey } from '@/lib/time';
import { weekOf } from '@/lib/day';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import { weekFact, weekLine } from '@/features/week/domain';
import { weekGoals, weekHistory } from '@/features/week/page-data';
import { streakFor } from '@/features/streak/service';
import {
  bridgeQuestion,
  brokeFact,
  openDayLine,
  runHeadline,
} from '@/features/streak/domain';
import { seasonFor } from '@/features/look-back/service';
import { formatDuration } from '@/features/schedule/row';

/** The signed-in owner: the id, the zone and the two area switches. */
type Owner = ScheduleUser & AreaFlags;

/**
 * Progress, read in one place (WI-156, ARCH-14): the streak and this week's goals are the
 * page's own; the season and the earlier weeks are read by their own sections
 * (`progressSeason`, `progressHistory`), so one of them failing leaves the rest. The words
 * come from the streak's and the week's domains, the same rules Home and Goal use.
 */
export async function progressPage(user: Owner, now: Date) {
  const today = dayKey(now, user.timezone);
  const week = weekOf(today);
  const [s, goals] = await Promise.all([
    streakFor(user, now),
    weekGoals(user, week, now),
  ]);
  // WI-153: with Practice off its counts are not shown; the streak rule is unchanged.
  const { practice } = areasOf(user);
  const fact = weekFact(goals, week, today);
  const tiles: [string, string][] = [
    ...(practice
      ? ([
          [String(s.thisWeek.solved), 'solved'],
          [
            String(s.thisWeek.attempts),
            s.thisWeek.attempts === 1 ? 'attempt' : 'attempts',
          ],
          [
            String(s.thisWeek.lessons),
            s.thisWeek.lessons === 1 ? 'lesson done' : 'lessons done',
          ],
        ] as [string, string][])
      : []),
    // "0 min" when nothing is recorded, never "under a minute" (WI-156, ARCH-11).
    [formatDuration(s.thisWeek.minutes), 'recorded'],
  ];
  const nothingYet =
    !s.thisWeek.minutes &&
    (!practice ||
      (!s.thisWeek.attempts && !s.thisWeek.lessons && !s.thisWeek.solved));
  return {
    s,
    practice,
    /** "Day 6", or the run that ended, said once (ARCH-12). */
    headline: runHeadline(s),
    openLine: openDayLine(s, practice, now),
    broke: s.broke && {
      ...s.broke,
      /** The heading already says the run ended: the banner gives the day. */
      said: !s.current,
      fact: brokeFact(s.broke.day, s.brokeMinutes),
      question: bridgeQuestion(s.broke.day, s.brokeMinutes),
    },
    goals: goals.filter((g) => g.listed),
    weekLine: fact.total ? weekLine(fact) : null,
    sessionsLeft: Math.max(0, s.commitment.target - s.commitment.done),
    tiles: nothingYet ? null : tiles,
    /** Hidden until a day has counted; they cover the window the streak reads (ARCH-13). */
    bests:
      s.best > 0 && s.since
        ? {
            since: s.since,
            streak: s.bests.streak,
            fullestWeek: s.bests.fullestWeek,
            longestSession: formatDuration(s.bests.longestSession),
          }
        : null,
  };
}

/** The season card's read: its own, cached and area-aware (ARCH-5, ARCH-6). */
export const progressSeason = (user: Owner, now: Date) => seasonFor(user, now);

/** Earlier weeks as they were recorded, newest first (WI-152). */
export const progressHistory = (user: Owner, now: Date) =>
  weekHistory(user, weekOf(dayKey(now, user.timezone)));
