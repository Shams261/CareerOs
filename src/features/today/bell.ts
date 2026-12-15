import { clockTime, dayKey, weekdayDate } from '@/lib/time';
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
    time = clockTime(at, zone);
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
/**
 * The bell's job rows as one (WI-174, the owner's choice after the walk-through of 2026-12-13):
 * Jobs lists every move with its own button, so the bell says only how many wait there. One job
 * to-do stays itself; two or more become "Jobs · 5 job updates", which opens Jobs. Clearing
 * that row clears it until a job to-do comes due earlier (its key is the earliest due).
 */
export function oneJobsRow<
  T extends {
    id: string;
    due: number;
    source: string;
    tier: number;
    notificationIds: string[];
  },
>(todos: T[], cleared: Set<string>): (T | JobsRow)[] {
  const jobs = todos.filter((t) => t.source === 'job');
  if (jobs.length < 2) return todos;
  const row: JobsRow = {
    id: 'jobs',
    source: 'job',
    label: 'Jobs',
    // Not "moves": Jobs counts its moves its own way (yours and theirs); this is the bell's count.
    title: `${jobs.length} job updates`,
    context: 'Each with its own button on Jobs',
    href: '/jobs',
    tier: Math.min(...jobs.map((j) => j.tier)) as JobsRow['tier'],
    due: Math.min(...jobs.map((j) => j.due)),
    notificationIds: jobs.flatMap((j) => j.notificationIds),
  };
  const rest = todos.filter((t) => t.source !== 'job');
  if (cleared.has(todoKey(row))) return rest;
  // In the bell's order: the row takes the place of the first job to-do.
  const at = todos.indexOf(jobs[0]);
  const before = todos.slice(0, at).filter((t) => t.source !== 'job');
  return [...before, row, ...rest.slice(before.length)];
}

export type JobsRow = {
  id: 'jobs';
  source: 'job';
  label: 'Jobs';
  title: string;
  context: string;
  href: '/jobs';
  tier: 1 | 2 | 3 | 4;
  due: number;
  notificationIds: string[];
};

/** The bell's label in words: what is new and what waits, never "new" for a to-do. */
export function bellLabel(unread: number, todos: number) {
  const parts = [
    unread ? `${unread} new` : '',
    todos ? `${todos} to do` : '',
  ].filter(Boolean);
  if (!parts.length) return 'Notifications: nothing new';
  // The badge shows the sum; with both kinds the name says it first, so what is seen is what
  // is read out (axe's label-content-name-mismatch, seen in CI on 2026-12-14).
  return unread && todos
    ? `Notifications: ${unread + todos}, ${parts.join(', ')}`
    : `Notifications: ${parts.join(', ')}`;
}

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
