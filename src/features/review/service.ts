import 'server-only';
import { db } from '@/server/db';
import { weekdayDate } from '@/lib/time';
import { UserError } from '@/lib/action-error';
import { shiftDay } from '@/lib/day';
import { generatePlan } from '@/features/schedule/service';
import { closeWeekWindow } from '@/features/week/close';
import { addOwnGoalIn, removeWeekGoal } from '@/features/week/service';
import { locked, type ScheduleUser } from '@/server/lock';
import {
  currentWeek,
  isMonday,
  isReviewDay,
  priorityInput,
  reviewInput,
  weekBounds,
  weeklyPromptDue,
} from './domain';

const date = (d: string) => new Date(d);

// ---------------------------------------------------------------- mutations

async function ensureReview(
  tx: Parameters<Parameters<typeof locked>[1]>[0],
  userId: string,
  weekStart: string,
) {
  return tx.weeklyReview.upsert({
    where: { userId_weekStart: { userId, weekStart: date(weekStart) } },
    create: { userId, weekStart: date(weekStart) },
    update: {},
  });
}
/** Saves the written review (one row per owner-week). Completing keeps the text editable. */
export async function saveReview(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const { weekStart, intent, ...text } = reviewInput.parse(raw);
  return locked(user.id, async (tx) => {
    const review = await ensureReview(tx, user.id, weekStart);
    return tx.weeklyReview.update({
      where: { id: review.id },
      data: {
        ...text,
        ...(intent === 'complete' && !review.completedAt
          ? { completedAt: now }
          : {}),
      },
    });
  });
}
/**
 * Keep on Rumi's week summary (WI-110): the owner's edited text goes into What went well?, as
 * a draft; text already there is kept and the summary follows it. Nothing else changes.
 */
export async function keepWeekSummary(
  user: ScheduleUser,
  weekStart: string,
  summary: string,
) {
  if (!isMonday(weekStart)) throw new Error('A week starts on Monday.');
  const text = summary.trim();
  if (!text) throw new Error('Nothing to keep.');
  return locked(user.id, async (tx) => {
    const review = await ensureReview(tx, user.id, weekStart);
    const before = review.biggestWin?.trim();
    const biggestWin = (before ? `${before}\n\n${text}` : text).slice(0, 1000);
    return tx.weeklyReview.update({
      where: { id: review.id },
      data: { biggestWin },
    });
  });
}
/**
 * A priority chosen in the review of one week is a goal of the week after it (WI-152): the
 * same row Goal and Today show, so a goal is never kept twice.
 */
export async function addPriority(user: ScheduleUser, raw: unknown) {
  const { weekStart, ...data } = priorityInput.parse(raw);
  return locked(user.id, async (tx) => {
    await ensureReview(tx, user.id, weekStart);
    return addOwnGoalIn(tx, user, {
      ...data,
      weekStart: shiftDay(weekStart, 7),
      listed: true,
    });
  });
}
/** Removes a priority; the returned `weekStart` is the reviewed week, so Undo can add it back. */
export async function removePriority(user: ScheduleUser, id: string) {
  const g = await removeWeekGoal(user, id);
  return { ...g, weekStart: shiftDay(g.week, -7) };
}

/**
 * Generates next week's DailyPlans from routines using the existing generator (idempotent:
 * already-generated days are untouched). Persists Silsila data only; Google Calendar publishing
 * happens separately afterwards. Only next week (WI-156, ARCH-10): generation runs today to
 * Sunday, then the week after, never a week gone or one further ahead.
 */
export async function prepareNextWeek(
  user: ScheduleUser,
  monday: string,
  now = new Date(),
) {
  const b = weekBounds(monday, user.timezone);
  const next = shiftDay(currentWeek(now, user.timezone), 7);
  if (monday !== next)
    throw new UserError(
      `Prepare is for next week only, the week from ${weekdayDate(next)}.`,
    );
  let generated = 0;
  for (const day of b.days) {
    const before = await db().dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: date(day) } },
      select: { generatedAt: true },
    });
    if (before?.generatedAt) continue;
    await generatePlan(user, day);
    generated++;
  }
  const blocks = await db().timeBlock.count({
    where: {
      dailyPlan: {
        userId: user.id,
        date: { gte: date(b.monday), lte: date(b.sunday) },
      },
    },
  });
  return { generated, blocks };
}

/**
 * One week's review as written, or null (WI-157): its answers and whether it was closed. The
 * Close the week card and the read-only review read it.
 */
export const reviewOf = (userId: string, monday: string) =>
  db().weeklyReview.findUnique({
    where: { userId_weekStart: { userId, weekStart: date(monday) } },
  });

/**
 * Sunday from 17:00 only (WI-157: when Progress offers Close the week): true while this
 * week's review is open, with no query at other times.
 */
export async function weeklyReviewOpen(user: ScheduleUser, now = new Date()) {
  if (!isReviewDay(now, user.timezone)) return false;
  if (!closeWeekWindow(now, user.timezone).evening) return false;
  const week = currentWeek(now, user.timezone);
  const review = await db().weeklyReview.findUnique({
    where: { userId_weekStart: { userId: user.id, weekStart: new Date(week) } },
    select: { completedAt: true },
  });
  return weeklyPromptDue(now, user.timezone, review);
}
