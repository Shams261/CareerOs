import 'server-only';
/**
 * The owner's reminder by words (WI-162, Part 8, D3, D10, D19): "remind me in 20 minutes to call
 * the recruiter" sets one row at once, in the owner's words, that rings at its minute even in
 * quiet hours (the answer says so); Undo removes it while it waits. "Cancel that reminder"
 * removes a waiting one (its id from get_goals); Undo puts it back while its time is to come.
 */
import { clockTime, dayKey, hhmm, weekdayDate } from '@/lib/time';
import { inQuietHours } from '@/features/nudges/domain';
import {
  reminderArgs,
  reminderInstant,
  reminderRefusal,
  type ReminderArgs,
} from '@/features/notifications/own-reminder-domain';
import {
  countWaiting,
  removeOwnReminderIn,
  setOwnReminderIn,
} from '@/features/notifications/own-reminder';
import { WRITE_UNDO, cancelReminderArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

/** "10:42", or "Wed 9 Dec · 10:42" on another day. */
const when = (at: Date, zone: string, today: string) => {
  const day = dayKey(at, zone);
  return day === today
    ? clockTime(at, zone)
    : `${weekdayDate(day)} · ${clockTime(at, zone)}`;
};

export const setReminder: WriteHandler = {
  async run({ tx, user, now, today }, args) {
    const a: ReminderArgs = reminderArgs.parse(args);
    let at: Date | null;
    try {
      at = reminderInstant(a, now, user.timezone);
    } catch (error) {
      // A time the clocks skip, in localInstant's words.
      return refused(error instanceof Error ? error.message : 'Not a time.');
    }
    const owner = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { remindOwn: true },
    });
    const refusal = reminderRefusal({
      at,
      now,
      waiting: await countWaiting(tx, user.id, now),
      on: owner.remindOwn,
    });
    if (refusal) return refused(refusal);
    const row = await setOwnReminderIn(tx, user, { words: a.words, at: at! });
    const [quiet, devices] = await Promise.all([
      tx.studyNudgeSetting.findUnique({
        where: { userId: user.id },
        select: { quietStart: true, quietEnd: true },
      }),
      tx.pushSubscription.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ]);
    const local = hhmm(at!, user.timezone);
    const notes = [
      inQuietHours(
        local,
        quiet?.quietStart ?? '22:00',
        quiet?.quietEnd ?? '07:30',
      )
        ? 'That is inside the owner’s quiet hours; it will still ring. Say so.'
        : null,
      devices
        ? null
        : 'No device has notifications on: it will show in the bell. Say so.',
    ].filter(Boolean);
    return {
      result: {
        done: true,
        set: 'reminder',
        day: dayKey(at!, user.timezone),
        at: local,
        ...(notes.length ? { note: notes.join(' ') } : {}),
      },
      action: action(
        'set_reminder',
        'Reminder set',
        `${when(at!, user.timezone, today)} · ${a.words}`,
        { kind: WRITE_UNDO.set_reminder, payload: { id: row.id } },
      ),
    };
  },
};

export const cancelReminder: WriteHandler = {
  async run({ tx, user, now, today }, args) {
    const a = cancelReminderArgs.parse(args);
    const gone = await removeOwnReminderIn(tx, user, a.reminderId, now);
    return {
      result: { done: true, removed: 'reminder' },
      action: action(
        'cancel_reminder',
        'Reminder removed',
        `${when(new Date(gone.at), user.timezone, today)} · ${gone.words}`,
        { kind: WRITE_UNDO.cancel_reminder, payload: gone },
      ),
    };
  },
};
