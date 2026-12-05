import 'server-only';
import { BELL_DAYS } from './bell';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';

/**
 * The bell's notifications: what was sent in the last seven days and is not read yet, Rumi's
 * reminders included, newest first. A read or cleared one leaves the bell at once (2026-12-05,
 * the owner's ask: after Clear the panel is empty); the row itself stays in the database.
 * One statement.
 */
export const bellNotifications = (user: ScheduleUser, now: Date) =>
  db().notificationLog.findMany({
    where: {
      userId: user.id,
      readAt: null,
      scheduledFor: {
        lte: now,
        gte: new Date(+now - BELL_DAYS * 86_400_000),
      },
    },
    orderBy: { scheduledFor: 'desc' },
    take: 60,
    select: {
      id: true,
      title: true,
      body: true,
      scheduledFor: true,
      readAt: true,
    },
  });

/** A learning focus for the first-run steps: any roadmap item or practice problem begun. */
export const hasLearningFocus = (user: ScheduleUser) =>
  Promise.all([
    db().roadmapItem.count({
      where: { userId: user.id, status: { not: 'NOT_STARTED' } },
      take: 1,
    }),
    db().dsaAttempt.count({ where: { userId: user.id }, take: 1 }),
  ]).then(([items, attempts]) => items + attempts > 0);

/**
 * Whether this workspace has ever held a goal: any planned goal of any day, or any goal of any
 * week. Home's welcome is only for a workspace where this is false (2026-12-05).
 */
export async function everUsed(user: { id: string }) {
  const [block, goal] = await Promise.all([
    db().timeBlock.findFirst({
      where: { dailyPlan: { userId: user.id } },
      select: { id: true },
    }),
    db().weekGoal.findFirst({
      where: { userId: user.id },
      select: { id: true },
    }),
  ]);
  return !!block || !!goal;
}
