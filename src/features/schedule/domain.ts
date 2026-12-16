import { z } from 'zod';
import { localInstant, wallTimeExists } from '../../lib/time';
import { localTime } from '../../lib/validation';
import { shiftDay } from '../../lib/day';
import { categoryKey } from '../../lib/categories';
export const dateInput = z.iso.date();
export const blockInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  goalId: z.string().optional(),
  description: z.string().max(1000).default(''),
  priority: z.coerce.number().int().min(1).max(3),
  day: dateInput,
  endDay: dateInput,
  startLocal: localTime,
  endLocal: localTime,
  // WI-147: what the block is for, "problem:<id>" or "lesson:<id>". Absent leaves an edited
  // block's target as it is; empty clears it.
  target: z
    .string()
    .max(80)
    .regex(/^$|^(problem|lesson):[A-Za-z0-9_-]+$/, 'Unknown target.')
    .optional(),
});
export const routineInput = z
  .object({
    id: z.string().optional(),
    title: z.string().trim().min(1).max(160),
    category: z.string().trim().min(1).max(80),
    goalId: z.string().optional(),
    description: z.string().max(1000).default(''),
    priority: z.coerce.number().int().min(1).max(3),
    weekdays: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, 'Choose at least one day.')
      .max(7)
      .transform((v) => [...new Set(v)].sort()),
    startLocal: localTime,
    endLocal: localTime,
    enabled: z.boolean(),
  })
  // An end before the start means "past midnight" (22:00–06:00). An end just before the start
  // (20:00–19:30) is a slip: it planned a goal of 23h 30m (2026-12-05).
  .refine(
    (r) => {
      const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
      const length = (m(r.endLocal) - m(r.startLocal) + 1440) % 1440 || 1440;
      return length <= 12 * 60;
    },
    {
      message:
        'The end time is before the start, which makes this longer than 12 hours. Check the two times.',
    },
  );
export type RoutineInput = z.infer<typeof routineInput>;
export function interval(
  day: string,
  start: string,
  endDay: string,
  end: string,
  zone: string,
) {
  const plannedStart = localInstant(day, start, zone),
    plannedEnd = localInstant(endDay, end, zone);
  if (plannedEnd <= plannedStart)
    throw new Error(
      'End must be after start. Choose the next end date for an overnight goal.',
    );
  return { plannedStart, plannedEnd };
}
export function routineOccurrence(
  routine: {
    weekdays?: number[];
    weekday?: number;
    startLocal: string;
    endLocal: string;
    enabled: boolean;
  },
  day: string,
  zone: string,
) {
  dateInput.parse(day);
  if (
    !routine.enabled ||
    !(routine.weekdays ?? [routine.weekday]).includes(
      new Date(`${day}T12:00:00Z`).getUTCDay(),
    )
  )
    return null;
  const endDay =
    routine.endLocal <= routine.startLocal ? shiftDay(day, 1) : day;
  // ADR-003 never shifts a time that does not exist into a plan. On the spring-forward day a
  // routine whose start or end falls in the gap is left out for that day (WI-145), instead
  // of an error that stopped the whole week's generation.
  if (
    !wallTimeExists(day, routine.startLocal, zone) ||
    !wallTimeExists(endDay, routine.endLocal, zone)
  )
    return null;
  return interval(day, routine.startLocal, endDay, routine.endLocal, zone);
}
export function overlaps(
  a: { start: Date; end: Date },
  b: { start: Date; end: Date },
) {
  return a.start < b.end && b.start < a.end;
}
/**
 * Focus time excludes Work, Gym and Personal; every other (custom) category counts. "Work",
 * "work" and WORK are one kind (WI-153: the suggestions now offer the word forms).
 */
export const isFocusCategory = (category: string) =>
  !['WORK', 'GYM', 'PERSONAL'].includes(categoryKey(category));
export function routineOverlaps(
  a: {
    weekdays: number[];
    startLocal: string;
    endLocal: string;
    enabled: boolean;
  },
  b: {
    weekdays: number[];
    startLocal: string;
    endLocal: string;
    enabled: boolean;
  },
) {
  if (!a.enabled || !b.enabled) return false;
  const minute = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const ranges = (r: typeof a) =>
    r.weekdays.map((d) => {
      const start = d * 1440 + minute(r.startLocal);
      let end = d * 1440 + minute(r.endLocal);
      if (end <= start) end += 1440;
      return { start, end };
    });
  return ranges(a).some((x) =>
    ranges(b).some((y) =>
      [-10080, 0, 10080].some(
        (offset) => x.start < y.end + offset && y.start + offset < x.end,
      ),
    ),
  );
}
