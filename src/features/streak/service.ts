import 'server-only';
import { z } from 'zod';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import { locked, type ScheduleUser } from '@/server/lock';
import { dayBounds, dayKey, minutes } from '@/lib/time';
import { shiftDay, weekDays, weekOf } from '@/lib/day';
import { UserError } from '@/lib/action-error';
import { type DayFact, isPracticeLesson, streakState } from './domain';

/** How far back the run is counted. Longer than any run the points rule can tell apart. */
const WINDOW_DAYS = 400;
/** A session shorter than this is a tap, not a session, for the week's commitment. */
export const SESSION_MINUTES = 5;

async function read(user: ScheduleUser, now: Date) {
  const today = dayKey(now, user.timezone);
  const since = dayBounds(shiftDay(today, -WINDOW_DAYS), user.timezone).start;
  const [sessions, attempts, items, repairs, owner, entries, ownGoals] =
    await Promise.all([
      db().actualSession.findMany({
        where: {
          userId: user.id,
          startedAt: { gte: since },
          endedAt: { not: null },
        },
        select: { startedAt: true, endedAt: true },
      }),
      db().dsaAttempt.findMany({
        where: { userId: user.id, attemptedAt: { gte: since } },
        select: { attemptedAt: true, problemId: true },
      }),
      db().roadmapItem.findMany({
        where: { userId: user.id, completedAt: { gte: since } },
        select: {
          completedAt: true,
          dsaProblemId: true,
          practiceRole: true,
          roadmap: { select: { key: true } },
        },
      }),
      db().streakRepair.findMany({
        where: { userId: user.id },
        select: { day: true },
      }),
      db().user.findUnique({
        where: { id: user.id },
        select: { weeklyTarget: true },
      }),
      // WI-152: work logged on the owner's own goals counts like a problem or a lesson does,
      // so a day of maths questions or English practice is a day that counts.
      db().weekGoalEntry.findMany({
        where: {
          userId: user.id,
          day: { gte: new Date(shiftDay(today, -WINDOW_DAYS)) },
        },
        select: { day: true },
      }),
      db().weekGoal.findMany({
        where: {
          userId: user.id,
          completedAt: { gte: since },
          dsaProblemId: null,
          roadmapItemId: null,
          target: null,
        },
        select: { completedAt: true },
      }),
    ]);
  const facts = new Map<string, DayFact>();
  const at = (day: string) => {
    let f = facts.get(day);
    if (!f) facts.set(day, (f = { minutes: 0, logged: 0 }));
    return f;
  };
  // A session belongs to the day it started on.
  for (const s of sessions)
    at(dayKey(s.startedAt, user.timezone)).minutes += minutes(
      s.startedAt,
      s.endedAt!,
    );
  for (const a of attempts)
    at(dayKey(a.attemptedAt, user.timezone)).logged += 1;
  for (const i of items) at(dayKey(i.completedAt!, user.timezone)).logged += 1;
  // Units logged on a counted goal belong to the day they were done on; an uncounted goal of
  // the owner's own to the day it was finished.
  for (const e of entries) at(e.day.toISOString().slice(0, 10)).logged += 1;
  for (const g of ownGoals)
    at(dayKey(g.completedAt!, user.timezone)).logged += 1;
  const state = streakState({
    facts,
    repairs: new Set(repairs.map((r) => r.day.toISOString().slice(0, 10))),
    today,
  });
  const week = new Set(weekDays(today));
  const weekSessions = sessions.filter(
    (s) =>
      week.has(dayKey(s.startedAt, user.timezone)) &&
      minutes(s.startedAt, s.endedAt!) >= SESSION_MINUTES,
  ).length;
  const inWeek = (d: Date) => week.has(dayKey(d, user.timezone));
  // The owner's own bests, from the same records: the longest session and the fullest week.
  const perWeek = new Map<string, number>();
  let longest = 0;
  for (const s of sessions) {
    const m = minutes(s.startedAt, s.endedAt!);
    longest = Math.max(longest, m);
    if (m < SESSION_MINUTES) continue;
    const w = weekOf(dayKey(s.startedAt, user.timezone));
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  return {
    ...state,
    today,
    commitment: { done: weekSessions, target: owner?.weeklyTarget ?? 5 },
    /** This week, Monday to today. */
    thisWeek: {
      minutes: sessions
        .filter((s) => inWeek(s.startedAt))
        .reduce((n, s) => n + minutes(s.startedAt, s.endedAt!), 0),
      attempts: attempts.filter((a) => inWeek(a.attemptedAt)).length,
      // Solved: problems with an attempt this week, whatever its answer (ADR-038, WI-155).
      solved: new Set(
        attempts.filter((a) => inWeek(a.attemptedAt)).map((a) => a.problemId),
      ).size,
      /** DSA lessons done this week, as Practice counts them; never a problem's item. */
      lessons: items.filter(
        (i) => inWeek(i.completedAt!) && isPracticeLesson(i),
      ).length,
    },
    bests: {
      streak: state.best,
      longestSession: longest,
      fullestWeek: Math.max(0, ...perWeek.values()),
    },
  };
}

/** The owner's streak now; a snapshot every write drops (ADR-017). */
export const streakFor = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `streak:${dayKey(now, user.timezone)}`, () => read(user, now));

/**
 * Bring yesterday's run back: one saved point and a reason, only on the day after the gap and
 * only once today counts. The check runs again under the owner lock.
 */
export async function bridgeStreak(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({ reason: z.string().trim().min(2, 'Say why.').max(200) })
    .parse(raw);
  const state = await read(user, now);
  if (!state.broke) throw new UserError('There is no gap to bring back.');
  if (!state.todayCounts)
    throw new UserError(
      'Do today’s work first: 25 minutes or one problem. Then bring it back.',
    );
  if (state.points < 1) throw new UserError('No point is saved.');
  const day = state.broke.day;
  await locked(user.id, (tx) =>
    tx.streakRepair.upsert({
      where: { userId_day: { userId: user.id, day: new Date(day) } },
      create: { userId: user.id, day: new Date(day), reason: input.reason },
      update: {},
    }),
  );
  return { day, was: state.broke.was };
}

/** The week's commitment in sessions, the owner's own number. */
export async function setWeeklyTarget(user: ScheduleUser, raw: unknown) {
  const { target } = z
    .object({ target: z.coerce.number().int().min(1).max(14) })
    .parse(raw);
  await db().user.update({
    where: { id: user.id },
    data: { weeklyTarget: target },
  });
  return target;
}
