import 'server-only';
import { formatInTimeZone } from 'date-fns-tz';
import type { Prisma } from '@/generated/prisma/client';
import { dayKey, hhmm } from '@/lib/time';
import { isSunday, shiftDay } from '@/lib/day';
import { isTestNamed } from '@/lib/test-data';
import { dailyQuote, dayPart } from '@/features/today/daily-line';
import { isDeleted } from '@/features/deletes/domain';
import {
  remindersDue,
  reminderText,
  wrapText,
  WRAP_HOUR,
  type ReminderStreak,
} from './domain';

/** The inbox's key shape (`reminderKey` in notifications), kept here so the two never import each other. */
const reminderKey = (
  userId: string,
  type: string,
  entity: string,
  occurrence: string,
) => `${userId}:${type}:${entity}:${occurrence}`;

const TYPE = {
  plan: 'STUDY_MORNING',
  soon: 'UPCOMING_BLOCK',
  late: 'STUDY_BLOCK',
} as const;

/**
 * Queues Rumi's reminders for one owner inside the reminder job's owner lock (WI-150). Each
 * is one inbox row per day (the plan) or per block and start time (soon, late), so a retry
 * never repeats one and a moved block is reminded again at its new time.
 */
export async function processRumiReminders(
  tx: Prisma.TransactionClient,
  user: { id: string; timezone: string },
  streak: ReminderStreak & {
    todayMinutes: number;
    commitment: { done: number; target: number };
    thisWeek: { solved: number };
  },
  now: Date,
) {
  const zone = user.timezone,
    day = dayKey(now, zone);
  const [plan, running] = await Promise.all([
    tx.dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: new Date(day) } },
      include: { blocks: { include: { sessions: { select: { id: true } } } } },
    }),
    tx.actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      select: { id: true },
    }),
  ]);
  const due = remindersDue({
    blocks: (plan?.blocks ?? [])
      .filter((b) => !isDeleted(b) && !isTestNamed(b.title))
      .map((b) => ({
        id: b.id,
        title: b.title,
        status: b.status,
        plannedStart: b.plannedStart,
        plannedEnd: b.plannedEnd,
        recorded: b.sessions.length > 0,
      })),
    now,
    running: !!running,
    off: !!plan?.restAt || !!plan?.reviewedAt,
  });
  const quote = dailyQuote(
    day,
    dayPart(Number(formatInTimeZone(now, zone, 'H'))),
  );
  for (const d of due) {
    const text = reminderText(d, { zone, now, streak, quote });
    const type = TYPE[d.kind];
    const dedupeKey =
      d.kind === 'plan'
        ? reminderKey(user.id, type, 'rumi-plan', day)
        : reminderKey(
            user.id,
            type,
            `rumi-${d.kind}-${d.block.id}`,
            d.block.plannedStart.toISOString(),
          );
    await tx.notificationLog.upsert({
      where: { dedupeKey },
      update: {},
      create: {
        userId: user.id,
        type,
        title: text.title,
        body: text.body,
        scheduledFor: now,
        dedupeKey,
        metadata: {
          push: text.push,
          source: 'rumi-reminder',
          ...(d.kind === 'plan' ? {} : { blockId: d.block.id }),
        },
      },
    });
  }
  // The evening wrap, once a day from 21:00 (WI-150); on a Sunday it carries the week.
  let wrapped = 0;
  if (Number(formatInTimeZone(now, zone, 'H')) >= WRAP_HOUR && !plan?.restAt) {
    const dedupeKey = reminderKey(user.id, 'STUDY_EVENING', 'rumi-wrap', day);
    const exists = await tx.notificationLog.findUnique({
      where: { dedupeKey },
      select: { id: true },
    });
    if (!exists) {
      const tomorrow = await tx.dailyPlan.findUnique({
        where: {
          userId_date: { userId: user.id, date: new Date(shiftDay(day, 1)) },
        },
        select: {
          blocks: {
            where: { status: 'PLANNED' },
            orderBy: { plannedStart: 'asc' },
            take: 1,
            select: { plannedStart: true },
          },
        },
      });
      const first = tomorrow?.blocks[0]?.plannedStart;
      const text = wrapText({
        streak,
        todayMinutes: streak.todayMinutes,
        tomorrowFirst: first ? hhmm(first, zone) : null,
        week: isSunday(day)
          ? { ...streak.commitment, solved: streak.thisWeek.solved }
          : null,
      });
      await tx.notificationLog.create({
        data: {
          userId: user.id,
          type: 'STUDY_EVENING',
          title: text.title,
          body: text.text,
          scheduledFor: now,
          dedupeKey,
          metadata: { push: text.text, source: 'rumi-reminder' },
        },
      });
      wrapped = 1;
    }
  }
  return due.length + wrapped;
}
