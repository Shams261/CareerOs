import 'server-only';
/**
 * A routine by words (WI-162, Part 8.2: "set a routine every morning at 7 for DSA"), on a card,
 * since it touches many days (D2). The card says what the press will do now: the planned days
 * it joins and the ones it skips because the time is taken (ADR-015: future slots only, nothing
 * replaced). That is the service's own answer (`saveRoutineIn`), run in a transaction that is
 * rolled back, so the card and the press can never disagree. Undo removes the routine and its
 * untouched goals (`deleteRoutine`); a goal already started stays.
 */
import { db } from '@/server/db';
import { weekdayDate } from '@/lib/time';
import { clockOf } from '@/lib/time-input';
import { saveRoutineIn } from '@/features/schedule/editing';
import type { ScheduleUser } from '@/server/lock';
import { REQUEST_UNDO, requestArgs, ROUTINE_DAYS } from '../request-domain';
import { refused, type CardHandler } from './card';

type Args = (typeof requestArgs)['add_routine']['_output'];
const end = (start: string, minutes: number) => {
  const m =
    (Number(start.slice(0, 2)) * 60 + Number(start.slice(3)) + minutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** The routine as the Goal page's form would send it. A kind only when the owner said one. */
const routineOf = (a: Args) => ({
  title: a.title,
  category: a.kind ?? 'OTHER',
  priority: 2,
  weekdays: a.days.map((d) => ROUTINE_DAYS.indexOf(d)),
  startLocal: a.start,
  endLocal: end(a.start, a.minutes),
  enabled: true,
});
const daysWords = (days: Args['days']) => {
  const set = new Set(days);
  if (set.size === 7) return 'Every day';
  if (
    set.size === 5 &&
    ['mon', 'tue', 'wed', 'thu', 'fri'].every((d) => set.has(d as never))
  )
    return 'Every weekday';
  return ROUTINE_DAYS.filter((d) => set.has(d))
    .map((d) => d[0].toUpperCase() + d.slice(1))
    .join(', ');
};

class DryRun extends Error {
  constructor(public result: Awaited<ReturnType<typeof saveRoutineIn>>) {
    super('dry run');
  }
}
/** What the press would do now, from the service itself, rolled back. */
async function preview(user: ScheduleUser, a: Args, now: Date) {
  try {
    await db().$transaction(async (tx) => {
      throw new DryRun(
        await saveRoutineIn(tx, user, routineOf(a), { sync: false }, now),
      );
    });
  } catch (error) {
    if (error instanceof DryRun) return error.result;
    throw error;
  }
  return null;
}

export const addRoutine: CardHandler = {
  async prepare({ user, now, card }, raw) {
    const a = requestArgs.add_routine.parse(raw);
    let would;
    try {
      would = await preview(user, a, now);
    } catch (error) {
      // Another routine at that time: named by its time only, never its title.
      return refused(
        /overlap/i.test(error instanceof Error ? error.message : '')
          ? 'It overlaps another routine at that time. Offer another time; an overlap can be allowed on Goal → Routines.'
          : error instanceof Error
            ? error.message
            : 'That routine cannot be added.',
      );
    }
    const added = would?.addedDays ?? [];
    const skipped = would?.skippedDays ?? [];
    return card(
      [
        `${daysWords(a.days)} · ${clockOf(a.start)}–${clockOf(end(a.start, a.minutes))} · ${a.title}`,
        added.length
          ? `Adds ${added.length === 1 ? '1 goal' : `${added.length} goals`} to the days already planned (${weekdayDate(added[0])}${added.length > 1 ? ` to ${weekdayDate(added.at(-1)!)}` : ''}).`
          : 'Adds its goals from the next day that is planned.',
        ...(skipped.length
          ? [
              `${skipped.map(weekdayDate).join(', ')}: skipped, that time is taken.`,
            ]
          : []),
      ],
      {},
    );
  },
  async apply({ tx, user, now }, c) {
    const a = requestArgs.add_routine.parse(c.args);
    const saved = await saveRoutineIn(
      tx,
      user,
      routineOf(a),
      { sync: false },
      now,
    );
    return {
      kind: REQUEST_UNDO.add_routine,
      payload: { id: saved.routineId },
    };
  },
};
