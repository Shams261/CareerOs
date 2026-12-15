/**
 * Close the Day (WI-029): when the close is offered, which blocks are still left, and where
 * "Tomorrow" puts each of them. Pure; covered by tests/close-day-domain.test.ts.
 */
import { z } from 'zod';
import {
  clockTime,
  dayBounds,
  hhmm,
  repeatedInstant,
  weekdayDate,
} from '@/lib/time';
import { dateInput } from '@/features/schedule/domain';
import { shiftDay } from '@/lib/day';
import { blockResolution, type BlockLike } from '@/features/schedule/row';

/**
 * The day can be closed from this time on (WI-153): the evening wrap's hour, 21:00. It was the
 * retired daily reminder's time, 21:30 by default.
 */
export const STOP_DEFAULT = '21:00';
/** Today never asks to be closed before the evening, whatever time the reminder is set to. */
const CLOSE_FLOOR = '17:00';
export const NOTE_MAX = 1000;
/** Free-slot search steps through tomorrow in quarter hours. */
const STEP_MS = 15 * 60_000;

/**
 * Close the day replaces "See my day" on a past day, and on today from the owner's stop time
 * (`STOP_DEFAULT` since WI-153), never before 17:00. A reviewed day keeps its edit.
 */
export function closeDayOpen({
  day,
  today,
  now,
  zone,
  stopTime,
  reviewed,
}: {
  day: string;
  today: string;
  now: Date;
  zone: string;
  stopTime: string;
  reviewed: boolean;
}) {
  if (reviewed || day > today) return false;
  // A reminder set for the morning (07:30) once made Home say "Close the day" at breakfast.
  const from = stopTime < CLOSE_FLOOR ? CLOSE_FLOOR : stopTime;
  return day < today || +now >= +repeatedInstant(today, from, zone);
}

/**
 * What is left of a day and what the owner may do with it. A block without a recorded
 * session can go to tomorrow or be let go; a block with recorded time can be marked done or
 * let go (moving it would take its recorded time to another day). Settled blocks are not left.
 */
export type LeftKind = 'unrecorded' | 'recorded';
export function leftKind(block: BlockLike, now: Date): LeftKind | null {
  const r = blockResolution(block, now);
  if (r === 'not-recorded' || r === 'upcoming' || r === 'current')
    return 'unrecorded';
  if (r === 'needs-update' || r === 'in-progress' || r === 'paused')
    return 'recorded';
  return null;
}
export type Choice = 'tomorrow' | 'letgo' | 'done';
/**
 * An interview's block is an appointment with other people: moving it would move the
 * round, so Close the Day never offers Tomorrow for it (the result is logged in Jobs).
 */
export const choicesFor = (kind: LeftKind, appointment = false): Choice[] =>
  kind === 'recorded'
    ? ['done', 'letgo']
    : appointment
      ? ['letgo']
      : ['tomorrow', 'letgo'];

export type Interval = { start: Date; end: Date };
const overlaps = (a: Interval, b: Interval) =>
  +a.start < +b.end && +a.end > +b.start;

/**
 * Where "Tomorrow" puts a block: the same local start time on `target`, keeping its length;
 * when that is taken, the next free quarter hour later that day. Null when the day has no
 * room, so the owner picks a time from the block's row. `taken` are the target day's blocks.
 */
export function tomorrowSlot(
  block: { plannedStart: Date; plannedEnd: Date },
  target: string,
  zone: string,
  taken: Interval[],
  notBefore?: Date,
): (Interval & { same: boolean }) | null {
  const length = +block.plannedEnd - +block.plannedStart;
  const first = repeatedInstant(target, hhmm(block.plannedStart, zone), zone);
  const dayEnd = dayBounds(target, zone).end;
  const free = (slot: Interval) => !taken.some((t) => overlaps(slot, t));
  const same = { start: first, end: new Date(+first + length) };
  // Moved to today (WI-166): never to a time already gone; the search starts at the next
  // quarter hour from now.
  const floor = notBefore && +first < +notBefore ? +notBefore : null;
  if (floor === null && free(same)) return { ...same, same: true };
  const from =
    floor === null
      ? +first + STEP_MS
      : +first + Math.ceil((floor - +first) / STEP_MS) * STEP_MS;
  for (let at = from; at + length <= +dayEnd; at += STEP_MS) {
    const slot = { start: new Date(at), end: new Date(at + length) };
    if (free(slot)) return { ...slot, same: false };
  }
  return null;
}

/** "Moves to Mon, Oct 26 · 18:00" (and why, when the planned time is taken). */
export function moveLabel(
  slot: (Interval & { same: boolean }) | null,
  original: Date,
  target: string,
  zone: string,
) {
  if (!slot)
    return `${weekdayDate(target)} has no free time this long. Pick a time from its row.`;
  const at = `${weekdayDate(target)} · ${clockTime(slot.start, zone)}`;
  return slot.same
    ? `Moves to ${at}`
    : `Moves to ${at} (${clockTime(original, zone)} is taken)`;
}

/**
 * Where what is left goes: tomorrow when today is closed, today when an earlier day is
 * (WI-166, the final audit's T1-3: closing Friday on Saturday used to skip Saturday).
 */
export const closeTarget = (today: string, day: string = today) =>
  day < today ? today : shiftDay(today, 1);

/** The submitted close: the day, one line, and a choice per block still left. */
const closeDayInput = z.object({
  day: dateInput,
  note: z.string().trim().max(NOTE_MAX),
  choices: z.record(z.string(), z.enum(['tomorrow', 'letgo', 'done'])),
  versions: z.record(z.string(), z.string()),
  slots: z.record(z.string(), z.string()),
});

/** Reads `choice-<id>`, `version-<id>` and `slot-<id>` fields from the form. */
export function readCloseForm(entries: Iterable<[string, unknown]>) {
  const out = {
    day: '',
    note: '',
    choices: {} as Record<string, string>,
    versions: {} as Record<string, string>,
    slots: {} as Record<string, string>,
  };
  for (const [key, value] of entries) {
    const v = String(value);
    if (key === 'day') out.day = v;
    else if (key === 'note') out.note = v;
    else if (key.startsWith('choice-')) out.choices[key.slice(7)] = v;
    else if (key.startsWith('version-')) out.versions[key.slice(8)] = v;
    else if (key.startsWith('slot-')) out.slots[key.slice(5)] = v;
  }
  return closeDayInput.parse(out);
}

/** "Day closed · 2 moved to tomorrow · 1 let go · 1 marked done." ("to today" for an earlier day.) */
export function closedMessage(counts: Record<Choice, number>, toToday = false) {
  const parts = ['Day closed'];
  if (counts.tomorrow)
    parts.push(`${counts.tomorrow} moved to ${toToday ? 'today' : 'tomorrow'}`);
  if (counts.letgo) parts.push(`${counts.letgo} let go`);
  if (counts.done) parts.push(`${counts.done} marked done`);
  return `${parts.join(' · ')}.`;
}
