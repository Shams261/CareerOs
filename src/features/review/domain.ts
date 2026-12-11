import { z } from 'zod';

import { dayKey, repeatedInstant } from '../../lib/time';

import { dateInput } from '../schedule/domain';

import { shiftDay, weekDays, weekOf } from '@/lib/day';

export const currentWeek = (now: Date, zone: string) =>
  weekOf(dayKey(now, zone));
export const isMonday = (day: string) =>
  dateInput.safeParse(day).success &&
  new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
/** Instants of the owner's week: 168h normally, 167h/169h across DST changes. */
export function weekBounds(monday: string, zone: string) {
  if (!isMonday(monday)) throw new Error('A week starts on Monday.');
  return {
    monday,
    sunday: shiftDay(monday, 6),
    days: weekDays(monday),
    start: repeatedInstant(monday, '00:00', zone),
    end: repeatedInstant(shiftDay(monday, 7), '00:00', zone),
    /** Local midnight of each day plus the week's end: eight instants. */
    edges: Array.from({ length: 8 }, (_, i) =>
      repeatedInstant(shiftDay(monday, i), '00:00', zone),
    ),
  };
}
/** Sunday is the review day: the Today prompt and the reminder use it. */
export const isReviewDay = (now: Date, zone: string) =>
  new Date(`${dayKey(now, zone)}T12:00:00Z`).getUTCDay() === 0;

/** Sunday Today prompt: shown only on the review day while this week's review is open. */
export const weeklyPromptDue = (
  now: Date,
  zone: string,
  review: { completedAt: Date | null } | null,
) => isReviewDay(now, zone) && !review?.completedAt;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);
/**
 * A review's answer: emptied when sent blank, left as it is when not sent (WI-157: the Close
 * the week card asks two of the five, and the other three keep what was written).
 */
const answer = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null));
export const reviewInput = z.object({
  weekStart: z.string().refine(isMonday, 'A week starts on Monday.'),
  biggestWin: answer,
  biggestBlocker: answer,
  lessons: answer,
  nextWeekChange: answer,
  carryForward: answer,
  intent: z.enum(['draft', 'complete']).default('draft'),
});
export const priorityInput = z.object({
  weekStart: z.string().refine(isMonday, 'A week starts on Monday.'),
  title: z.string().trim().min(1).max(160),
  category: text(60),
  goalId: text(60),
  target: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    z.coerce.number().int().min(1).max(1000).optional(),
  ),
  targetUnit: text(40),
});

/**
 * The week a `?week=` asks for (WI-097): a real day snaps to its Monday; a string that only
 * looks like a date (2026-13-99, 2026-02-30) or anything else falls back, never throws.
 */
export function reviewWeekParam(week: string | undefined, fallback: string) {
  if (!week || !dateInput.safeParse(week).success) return fallback;
  const d = new Date(`${week}T12:00:00Z`);
  if (Number.isNaN(+d) || d.toISOString().slice(0, 10) !== week)
    return fallback;
  return weekOf(week);
}
