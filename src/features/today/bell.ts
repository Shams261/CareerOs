import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { shiftDay } from '@/lib/day';

/**
 * The bell (2026-12-04, the owner's ask): two lists, never mixed. Notifications are what was
 * sent (read or not, seven days back, Rumi's reminders included); To do is what waits to be
 * done. Clearing a to-do takes it off the bell in this browser (the owner asked for a way to
 * clear them); the work itself is not marked done, and it is still on its own page. Pure rules;
 * the reads are in `reads.ts`.
 */
export const BELL_DAYS = 7;
export const BELL_COOKIE = 'silsila-bell-cleared';

export type BellNote = {
  id: string;
  title: string;
  body: string;
  scheduledFor: Date;
  readAt: Date | null;
};

/** "09:12", "Yesterday 21:00", "Mon 30 Nov 08:05". */
export function bellWhen(at: Date, now: Date, zone: string) {
  const day = dayKey(at, zone),
    today = dayKey(now, zone),
    time = hhmm(at, zone);
  if (day === today) return time;
  if (day === shiftDay(today, -1)) return `Yesterday ${time}`;
  return `${weekdayDate(day)} ${time}`;
}

/**
 * A to-do's key: what it is and when it came due. Clearing one clears that instance for good
 * in this browser; when the same thing comes due again (a new date), it is a new to-do.
 */
export const todoKey = (t: { id: string; due: number }) => `${t.id}@${t.due}`;
const KEPT = 80;

/** The cookie's value: the keys of the to-dos the owner cleared, newest last. */
export const readCleared = (value: string | undefined) =>
  new Set((value ?? '').split(',').filter(Boolean));
export function addCleared(value: string | undefined, keys: string[]) {
  return [...new Set([...readCleared(value), ...keys])].slice(-KEPT).join(',');
}

/** What the panel shows and what the bell counts. */
export function bellView<T extends { id: string; due: number }>(input: {
  notes: BellNote[];
  todos: T[];
  cleared: Set<string>;
}) {
  const todos = input.todos.filter((t) => !input.cleared.has(todoKey(t)));
  const unread = input.notes.filter((n) => !n.readAt).length;
  return {
    notes: input.notes,
    todos,
    cleared: input.todos.length - todos.length,
    unread,
    count: unread + todos.length,
  };
}
