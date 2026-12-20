import 'server-only';
import { z } from 'zod';
import { unstable_rethrow } from 'next/navigation';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import { locked, type ScheduleUser } from '@/server/lock';
import { dayBounds, dayKey, minutes } from '@/lib/time';
import { shiftDay, weekDays, weekOf } from '@/lib/day';
import { UserError, errorCode } from '@/lib/action-error';
import {
  type DayFact,
  bridgeWaiting,
  isPracticeLesson,
  streakState,
} from './domain';

/**
 * A routine's day done counts its day from this day on (WI-184, the owner's word of 2026-12-20):
 * the days before it are counted as they always were, so the rule changes no past run or best.
 */
export const ROUTINE_DAYS_FROM = '2026-12-20';

/** How far back the run is counted. Longer than any run the points rule can tell apart. */
const WINDOW_DAYS = 400;

type Client = Prisma.TransactionClient;
/**
 * The streak from the records, read through `client`: the database, or the owner lock's
 * transaction when a write depends on it (WI-156: a bridge and a restart check it there).
 */
export async function readStreak(
  user: ScheduleUser,
  now: Date,
  client: Client = db(),
) {
  const today = dayKey(now, user.timezone);
  const since = dayBounds(shiftDay(today, -WINDOW_DAYS), user.timezone).start;
  const [recorded, attempts, items, repairs, entries, ownGoals, routineDays] =
    await Promise.all([
      // Ended sessions count; a running one is only told (WI-156), never counted.
      client.actualSession.findMany({
        where: { userId: user.id, startedAt: { gte: since } },
        select: { startedAt: true, endedAt: true },
      }),
      client.dsaAttempt.findMany({
        where: { userId: user.id, attemptedAt: { gte: since } },
        select: { attemptedAt: true, problemId: true },
      }),
      client.roadmapItem.findMany({
        where: { userId: user.id, completedAt: { gte: since } },
        select: {
          completedAt: true,
          dsaProblemId: true,
          practiceRole: true,
          roadmap: { select: { key: true } },
        },
      }),
      client.streakRepair.findMany({
        where: { userId: user.id },
        select: { day: true },
      }),
      // WI-152: work logged on the owner's own goals counts like a problem or a lesson does,
      // so a day of maths questions or English practice is a day that counts.
      client.weekGoalEntry.findMany({
        where: {
          userId: user.id,
          day: { gte: new Date(shiftDay(today, -WINDOW_DAYS)) },
        },
        select: { day: true },
      }),
      client.weekGoal.findMany({
        where: {
          userId: user.id,
          completedAt: { gte: since },
          dsaProblemId: null,
          roadmapItemId: null,
          target: null,
        },
        select: { completedAt: true },
      }),
      // A routine's day done is that day's goal finished (WI-184): its week goal is complete
      // only once every day is, so Monday's Done counted for nothing till Friday's. Only when
      // done on its own day: an earlier day's row ticked later counts neither day.
      client.timeBlock.findMany({
        where: {
          dailyPlan: { userId: user.id },
          status: 'COMPLETED',
          routineKey: { not: null },
          completedAt: {
            gte: dayBounds(ROUTINE_DAYS_FROM, user.timezone).start,
          },
        },
        select: { completedAt: true, dailyPlan: { select: { date: true } } },
      }),
    ]);
  const sessions = recorded.filter((s) => s.endedAt);
  const running = recorded.find((s) => !s.endedAt);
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
  for (const b of routineDays) {
    const day = dayKey(b.completedAt!, user.timezone);
    if (
      day >= ROUTINE_DAYS_FROM &&
      day === b.dailyPlan.date.toISOString().slice(0, 10)
    )
      at(day).logged += 1;
  }
  const state = streakState({
    facts,
    repairs: new Set(repairs.map((r) => r.day.toISOString().slice(0, 10))),
    today,
  });
  const week = new Set(weekDays(today));
  const inWeek = (d: Date) => week.has(dayKey(d, user.timezone));
  // Recorded time per week, every kind, by the day a session started (WI-157, ADR-039): the
  // same minutes the days are counted from, so Progress and a week's review agree.
  const recordedByWeek: Record<string, number> = {};
  for (const s of sessions) {
    const w = weekOf(dayKey(s.startedAt, user.timezone));
    recordedByWeek[w] =
      (recordedByWeek[w] ?? 0) + minutes(s.startedAt, s.endedAt!);
  }
  return {
    ...state,
    today,
    /** A session running since today (WI-156): the open-day line adds its minutes. */
    runningSince:
      running && dayKey(running.startedAt, user.timezone) === today
        ? running.startedAt
        : null,
    recordedByWeek,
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
  };
}

/** The owner's streak now; a snapshot every write drops (ADR-017). */
export const streakFor = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `streak:${dayKey(now, user.timezone)}`, () =>
    readStreak(user, now),
  );

/**
 * The streak for the shell (WI-156, ARCH-1): the header's chip and Rumi's brief go without it
 * when it cannot be read, and the page stays. Logged by name and code, never by its text.
 */
export async function streakOrNull(user: ScheduleUser, now = new Date()) {
  try {
    return await streakFor(user, now);
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      '[streak] read failed',
      error instanceof Error ? error.name : 'Error',
      errorCode(error),
    );
    return null;
  }
}

/**
 * Bring yesterday's run back: one saved point and a reason, only on the day after the gap.
 * Since WI-184 it is asked for at once and holds once today counts (ADR-035, amended). Checked and written under the owner lock (WI-156, ARCH-9), so two
 * presses at once give one bridge and one refusal.
 */
export async function bridgeStreak(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({ reason: z.string().trim().min(2, 'Say why.').max(200) })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const state = await readStreak(user, now, tx);
    // Brought back a moment ago (a second press, another tab): said again, never refused.
    if (state.bridgedYesterday && state.todayCounts)
      return { was: state.current - 1, holds: true, waiting: null };
    if (!state.broke) throw new UserError('There is no gap to bring back.');
    const waiting = bridgeWaiting(state);
    const answer = { was: state.broke.was, holds: state.todayCounts, waiting };
    if (state.asked) return answer;
    if (state.pointsAtGap < 1) throw new UserError('No point is saved.');
    // Asked at once (WI-184): the row is written now and holds, spending its point, only once
    // today counts; a day that never counts leaves the run ended and the point saved.
    await tx.streakRepair.create({
      data: {
        userId: user.id,
        day: new Date(state.broke.day),
        reason: input.reason,
      },
    });
    return answer;
  });
}
