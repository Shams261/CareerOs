import 'server-only';
import { formatInTimeZone } from 'date-fns-tz';
import type { Prisma } from '@/generated/prisma/client';
import { dayKey, hhmm } from '@/lib/time';
import { isSunday, shiftDay, weekOf } from '@/lib/day';
import { isTestNamed } from '@/lib/test-data';
import { dailyQuote, dayPart } from '@/features/today/daily-line';
import { isDeleted } from '@/features/deletes/domain';
import { weekFact } from '@/features/week/domain';
import { inWeek } from '@/features/week/domain';
import { routineGoals } from '@/features/week/page-data';
import { daysCounted, type Dot } from '@/features/streak/domain';
import {
  momentOn,
  remindersDue,
  reminderText,
  wrapDelivery,
  wrapText,
  WRAP_HOUR,
  type ReminderStreak,
  type ReminderSwitches,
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
 * is one inbox row per day (the plan) or per goal and start time (soon, late), so a retry
 * never repeats one and a moved goal is reminded again at its new time. `quiet` is the owner's
 * quiet hours at this moment: the evening wrap then stays in the inbox (WI-152). Each moment
 * has its own switch (WI-153): Plan, Goal (soon and late) and Wrap.
 */
export async function processRumiReminders(
  tx: Prisma.TransactionClient,
  user: {
    id: string;
    timezone: string;
    practiceOn?: boolean;
  } & ReminderSwitches,
  streak: ReminderStreak & {
    todayMinutes: number;
    week: { dot: Dot }[];
  },
  now: Date,
  quiet = false,
) {
  const zone = user.timezone,
    day = dayKey(now, zone);
  const [plan, running, goals] = await Promise.all([
    tx.dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: new Date(day) } },
      include: { blocks: { include: { sessions: { select: { id: true } } } } },
    }),
    tx.actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      select: { id: true },
    }),
    // This week's goals as counts (WI-152): the plan and the wrap say where the week stands.
    tx.weekGoal.findMany({
      where: inWeek(user.id, weekOf(day)),
      select: { completedAt: true },
    }),
  ]);
  const week = weekFact(
    [
      ...goals.map((g) => ({ done: !!g.completedAt })),
      // Each day's routine goal is one of the week's (WI-178).
      ...(await routineGoals(user.id, weekOf(day), tx)),
    ],
    weekOf(day),
    day,
  );
  const blocks = (plan?.blocks ?? [])
    .filter((b) => !isDeleted(b) && !isTestNamed(b.title))
    .map((b) => ({
      id: b.id,
      title: b.title,
      status: b.status,
      plannedStart: b.plannedStart,
      plannedEnd: b.plannedEnd,
      recorded: b.sessions.length > 0,
    }));
  const due = remindersDue({
    blocks,
    now,
    running: !!running,
    off: !!plan?.restAt || !!plan?.reviewedAt,
  }).filter((d) => momentOn(user, d.kind));
  const quote = dailyQuote(
    day,
    dayPart(Number(formatInTimeZone(now, zone, 'H'))),
  );
  for (const d of due) {
    const text = reminderText(d, {
      zone,
      now,
      streak,
      quote,
      week,
      practice: user.practiceOn !== false,
    });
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
        // WI-166: in the owner's quiet hours the plan and a goal's reminder wait in the bell.
        inAppOnly: quiet,
        metadata: {
          push: text.push,
          source: 'rumi-reminder',
          ...(d.kind === 'plan' ? {} : { blockId: d.block.id }),
        },
      },
    });
  }
  // The evening wrap, once a day from 21:00 (WI-150), with where the week's goals stand. It
  // reaches the lock screen only as a recovery (WI-152): something planned today still has no
  // record and nothing was logged. Otherwise it is the day's summary in the inbox.
  let wrapped = 0;
  const delivery = wrapDelivery({
    unrecorded: blocks.filter((b) => b.status === 'PLANNED' && !b.recorded)
      .length,
    todayCounts: streak.todayCounts,
    running: !!running,
    rested: !!plan?.restAt,
    closed: !!plan?.reviewedAt,
    quiet,
  });
  if (
    momentOn(user, 'wrap') &&
    Number(formatInTimeZone(now, zone, 'H')) >= WRAP_HOUR &&
    (delivery === 'push' || delivery === 'inbox')
  ) {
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
        week: isSunday(day) ? { counted: daysCounted(streak.week) } : null,
        goals: week,
        practice: user.practiceOn !== false,
      });
      await tx.notificationLog.create({
        data: {
          userId: user.id,
          type: 'STUDY_EVENING',
          title: text.title,
          body: text.text,
          scheduledFor: now,
          dedupeKey,
          inAppOnly: delivery === 'inbox',
          metadata: { push: text.text, source: 'rumi-reminder' },
        },
      });
      wrapped = 1;
    }
  }
  return due.length + wrapped;
}
