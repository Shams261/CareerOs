import 'server-only';
/**
 * The owner's own reminder (WI-162, Part 8): a `NotificationLog` row of type `REMINDER` with
 * the owner's words, set by Rumi or removed from Home, Settings or Rumi. The per-minute cron's
 * `deliverPending` pushes it at its minute (never held back by quiet hours); until then every
 * reader that lists notifications leaves it out (they read `scheduledFor <= now`). With the
 * owner's switch off (`User.remindOwn`, WI-164) it does not ring: at its minute it becomes
 * in-app only and waits in the bell. Removing works only while it waits; a rung one stays as rung.
 */
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { OWN_REMINDER, ownReminderWords } from './own-reminder-domain';

type Tx = Prisma.TransactionClient;
type Client = Pick<Tx, 'notificationLog'>;

/** The owner's reminders still to ring, soonest first, up to `until` when given. */
export function waitingReminders(
  client: Client,
  userId: string,
  now: Date,
  until?: Date,
) {
  return client.notificationLog.findMany({
    where: {
      userId,
      type: 'REMINDER',
      readAt: null,
      scheduledFor: { gt: now, ...(until ? { lt: until } : {}) },
    },
    orderBy: { scheduledFor: 'asc' },
    take: 50,
    select: { id: true, body: true, scheduledFor: true, metadata: true },
  });
}
export const countWaiting = (client: Client, userId: string, now: Date) =>
  client.notificationLog.count({
    where: {
      userId,
      type: 'REMINDER',
      readAt: null,
      scheduledFor: { gt: now },
    },
  });

/** Writes the reminder: the bell's "Reminder" with the words, and the words on the lock screen. */
export function setOwnReminderIn(
  tx: Tx,
  user: ScheduleUser,
  { words, at }: { words: string; at: Date },
) {
  return tx.notificationLog.create({
    data: {
      userId: user.id,
      type: 'REMINDER',
      title: 'Reminder',
      body: words,
      scheduledFor: at,
      dedupeKey: `reminder:${user.id}:${randomUUID()}`,
      inAppOnly: false,
      metadata: { source: OWN_REMINDER, push: words },
    },
    select: { id: true, scheduledFor: true, body: true },
  });
}

/**
 * Removes one waiting reminder of the owner's and returns its words and time (for Undo). A
 * reminder that rang, or another owner's, is refused.
 */
export async function removeOwnReminderIn(
  tx: Tx,
  user: ScheduleUser,
  id: string,
  now: Date,
) {
  const row = await tx.notificationLog.findFirst({
    where: { id, userId: user.id, type: 'REMINDER' },
    select: { id: true, scheduledFor: true, metadata: true, body: true },
  });
  if (!row) throw new UserError('That reminder is no longer there.');
  if (+row.scheduledFor <= +now) throw new UserError('It already rang.');
  await tx.notificationLog.delete({ where: { id: row.id } });
  return {
    words: ownReminderWords(row.metadata) ?? row.body,
    at: row.scheduledFor.toISOString(),
  };
}
export const removeOwnReminder = (user: ScheduleUser, id: string, now: Date) =>
  locked(user.id, (tx) => removeOwnReminderIn(tx, user, id, now));

/** Puts a removed reminder back, while its time is still to come (Undo of a Remove). */
export async function restoreOwnReminder(
  user: ScheduleUser,
  { words, at }: { words: string; at: string },
  now: Date,
) {
  if (Date.parse(at) <= +now)
    throw new UserError('Its time has passed, so it stays removed.');
  return locked(user.id, (tx) =>
    setOwnReminderIn(tx, user, { words, at: new Date(at) }),
  );
}

/** The owner's waiting reminders for one owner, outside a lock (pages). */
export const ownReminders = (user: ScheduleUser, now: Date, until?: Date) =>
  waitingReminders(db(), user.id, now, until);
