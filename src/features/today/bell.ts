import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { shiftDay } from '@/lib/day';

/**
 * The bell (2026-12-04, the owner's ask): two lists, never mixed. Notifications are what was
 * sent (read or not, seven days back, Rumi's reminders included); To do is what waits to be
 * done. A to-do is never "read away": it leaves when the work is done, and "Not today" only
 * rests it until tomorrow in this browser. Pure rules; the reads are in `reads.ts`.
 */
export const BELL_DAYS = 7;
export const BELL_COOKIE = 'silsila-bell-rest';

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

/** The cookie's value: the owner's day and the to-dos resting until tomorrow ("*": all). */
export function readRest(value: string | undefined, today: string) {
  const [day, list = ''] = (value ?? '').split('|');
  if (day !== today) return { all: false, ids: new Set<string>() };
  const ids = list.split(',').filter(Boolean);
  return { all: ids.includes('*'), ids: new Set(ids) };
}
export function writeRest(
  value: string | undefined,
  today: string,
  id: string,
) {
  const rest = readRest(value, today);
  const ids = id === '*' ? ['*'] : [...new Set([...rest.ids, id])].slice(-60);
  return `${today}|${ids.join(',')}`;
}

/** What the panel shows and what the bell counts. */
export function bellView<T extends { id: string }>(input: {
  notes: BellNote[];
  todos: T[];
  rest: { all: boolean; ids: Set<string> };
}) {
  const todos = input.rest.all
    ? []
    : input.todos.filter((t) => !input.rest.ids.has(t.id));
  const unread = input.notes.filter((n) => !n.readAt).length;
  return {
    notes: input.notes,
    todos,
    resting: input.todos.length - todos.length,
    unread,
    count: unread + todos.length,
  };
}
