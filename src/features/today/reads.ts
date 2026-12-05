import 'server-only';
import { BELL_DAYS } from './bell';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';

/**
 * The bell's notifications (2026-12-04): everything that was sent in the last seven days,
 * read or not, Rumi's reminders included, newest first. One statement.
 */
export const bellNotifications = (user: ScheduleUser, now: Date) =>
  db().notificationLog.findMany({
    where: {
      userId: user.id,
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
