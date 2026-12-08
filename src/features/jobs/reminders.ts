import 'server-only';
import type { Tx } from './owned';

/**
 * A job reminder follows its record (WI-160, ARCH-3). Once a round is rescheduled or its result
 * recorded, or a follow-up is changed, done or closed, the reminders already queued about it
 * leave the bell: marked read, as a block's are (`clearBlockReminders`), so a read row is never
 * pushed and the reminder job does not queue the same moment again. A round's new time has a
 * new key, so its reminders come again.
 *
 * The key is `reminderKey(userId, type, entity, occurrence)` (`notifications/domain.ts`): a
 * record's own rows start with `${userId}:${type}:${id}:`. The prefix is matched exactly,
 * never with `contains`, so one id never reaches another record's rows.
 */
export const jobReminderPrefix = (
  userId: string,
  type: 'INTERVIEW' | 'JOB_FOLLOW_UP',
  id: string,
) => `${userId}:${type}:${id}:`;

/** Marks the unread reminders about these applications and rounds read; returns their ids. */
export async function clearJobReminders(
  tx: Tx,
  userId: string,
  records: { applications?: string[]; rounds?: string[] },
  now: Date,
) {
  const OR = [
    ...(records.applications ?? []).map((id) => ({
      type: 'JOB_FOLLOW_UP' as const,
      dedupeKey: { startsWith: jobReminderPrefix(userId, 'JOB_FOLLOW_UP', id) },
    })),
    ...(records.rounds ?? []).map((id) => ({
      type: 'INTERVIEW' as const,
      dedupeKey: { startsWith: jobReminderPrefix(userId, 'INTERVIEW', id) },
    })),
  ];
  if (!OR.length) return [];
  const rows = await tx.notificationLog.findMany({
    where: { userId, readAt: null, OR },
    select: { id: true },
  });
  const ids = rows.map((r) => r.id);
  if (ids.length)
    await tx.notificationLog.updateMany({
      where: { id: { in: ids }, userId },
      data: { readAt: now },
    });
  return ids;
}
