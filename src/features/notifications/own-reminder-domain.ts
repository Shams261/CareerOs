/**
 * The owner's own reminder (WI-162, Part 8, decisions D3, D10, D19): one-off, in the owner's
 * words, at "now + minutes" or at a day and a local time. Pure rules: when it rings, what is
 * refused, and how its row is recognised. A repeating reminder is a routine (8.2), never this.
 * Covered by tests/rumi-reminder.test.ts.
 */
import { z } from 'zod';
import { localInstant } from '@/lib/time';

/** Marks a row the owner asked for; its lock-screen line is the owner's words (ADR-042). */
export const OWN_REMINDER = 'owner-reminder';
/** At most this many waiting at once. */
const REMINDERS_WAITING_MAX = 20;
/** At most this far ahead. */
const REMINDER_AHEAD_DAYS = 30;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const reminderArgs = z
  .object({
    words: z.string().trim().min(1).max(200),
    minutes: z
      .number()
      .int()
      .min(1)
      .max(REMINDER_AHEAD_DAYS * 24 * 60)
      .optional(),
    day: z.iso.date().optional(),
    time: HHMM.optional(),
  })
  .strict();
export type ReminderArgs = z.infer<typeof reminderArgs>;

/**
 * When it rings: now plus the minutes (to the minute), or the day's local time (a time the DST
 * gap skips is refused, with `localInstant`'s words). Null when neither was given.
 */
export function reminderInstant(a: ReminderArgs, now: Date, zone: string) {
  if (a.minutes) {
    const at = new Date(+now + a.minutes * 60_000);
    at.setSeconds(0, 0);
    return at;
  }
  if (a.day && a.time) return localInstant(a.day, a.time, zone);
  return null;
}

/** Why a reminder cannot be set, or null. */
export function reminderRefusal({
  at,
  now,
  waiting,
  on,
}: {
  at: Date | null;
  now: Date;
  waiting: number;
  on: boolean;
}) {
  if (!on)
    return 'Your reminders are off. Turn them on in Settings → Reminders.';
  if (!at) return 'Say when: in how many minutes, or a day and a time.';
  if (+at <= +now) return 'That time has passed.';
  if (+at - +now > REMINDER_AHEAD_DAYS * 86_400_000)
    return `A reminder is at most ${REMINDER_AHEAD_DAYS} days ahead.`;
  if (waiting >= REMINDERS_WAITING_MAX)
    return `${REMINDERS_WAITING_MAX} reminders are already waiting. Remove one first.`;
  return null;
}

/** The row's own words, when it is the owner's reminder. */
export function ownReminderWords(metadata: unknown) {
  if (!metadata || typeof metadata !== 'object') return null;
  const m = metadata as Record<string, unknown>;
  return m.source === OWN_REMINDER && typeof m.push === 'string' && m.push
    ? m.push
    : null;
}
