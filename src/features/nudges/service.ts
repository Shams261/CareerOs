import 'server-only';
import { db } from '@/server/db';
import type { Prisma } from '@/generated/prisma/client';
import { reminderKey } from '@/features/notifications/domain';
import { locked, type ScheduleUser } from '@/server/lock';
import { DEFAULT_NUDGES, type NudgeSetting } from './domain';

type Row = {
  morningEnabled: boolean;
  morningTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  days: number;
  onlyStudyDays: boolean;
  quietStart: string;
  quietEnd: string;
  pausedUntil: Date | null;
  studyCategories: string[];
  blockStartEnabled: boolean;
  blockStartMinutes: number;
  rumiLines: boolean;
  middayEnabled: boolean;
  middayTime: string;
  middayPausedUntil: Date | null;
  learnTimes?: boolean;
  pausedByFeedback?: string[];
  learnedNote?: string | null;
};
/** The stored row as pure settings (the pause date is a DATE label). */
export const nudgeSetting = (row: Row | null | undefined): NudgeSetting =>
  row
    ? {
        ...row,
        pausedUntil: row.pausedUntil
          ? row.pausedUntil.toISOString().slice(0, 10)
          : null,
        middayPausedUntil: row.middayPausedUntil
          ? row.middayPausedUntil.toISOString().slice(0, 10)
          : null,
        studyCategories: row.studyCategories.length
          ? row.studyCategories
          : DEFAULT_NUDGES.studyCategories,
      }
    : DEFAULT_NUDGES;

/** The three lines of a day (WI-101 adds the afternoon one). */
export type LineType = 'STUDY_MORNING' | 'STUDY_MIDDAY' | 'STUDY_EVENING';
const LINE_TYPES: LineType[] = [
  'STUDY_MORNING',
  'STUDY_MIDDAY',
  'STUDY_EVENING',
];
export const nudgeKey = (userId: string, type: LineType, day: string) =>
  reminderKey(userId, type, 'study', day);
const lineKeys = (userId: string, day: string) =>
  LINE_TYPES.map((t) => nudgeKey(userId, t, day));
/** Every block-start nudge of one owner-day, for counting and closing. */
const blockNudgesOf = (userId: string, day: string) => ({
  startsWith: `${userId}:STUDY_BLOCK:`,
  endsWith: `:${day}`,
});
/** Marks or clears a rest day. Resting reads today's open study nudges (they are answered). */
export async function setRestDay(
  user: ScheduleUser,
  day: string,
  rest: boolean,
  now = new Date(),
) {
  await locked(user.id, (tx) => setRestDayIn(tx, user, day, rest, now));
}
/** `setRestDay` inside a transaction that holds the owner lock (Rumi's rest_today, WI-102). */
export async function setRestDayIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  day: string,
  rest: boolean,
  now = new Date(),
) {
  await tx.dailyPlan.upsert({
    where: { userId_date: { userId: user.id, date: new Date(day) } },
    create: {
      userId: user.id,
      date: new Date(day),
      restAt: rest ? now : null,
    },
    update: { restAt: rest ? now : null },
  });
  if (rest) await closeNudges(tx, user.id, day, now);
}

/**
 * Marks the day's open study nudges read: resting or moving the block answers the check-in,
 * so its card leaves Today. Feedback, when given, stays as it was.
 */
export async function closeNudges(
  client: Pick<Prisma.TransactionClient, 'notificationLog'>,
  userId: string,
  day: string,
  now = new Date(),
) {
  await client.notificationLog.updateMany({
    where: {
      userId,
      readAt: null,
      OR: [
        { dedupeKey: { in: lineKeys(userId, day) } },
        { dedupeKey: blockNudgesOf(userId, day) },
      ],
    },
    data: { readAt: now },
  });
}

/** The presence beat: at most one write every two minutes. */
export async function markPresent(userId: string, now = new Date()) {
  await db().user.updateMany({
    where: {
      id: userId,
      OR: [
        { lastActiveAt: null },
        { lastActiveAt: { lt: new Date(+now - 120_000) } },
      ],
    },
    data: { lastActiveAt: now },
  });
}
