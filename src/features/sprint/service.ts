import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import { exportOwnerData } from '@/server/export';
import { UserError } from '@/lib/action-error';
import { dayBounds, dayKey, minutes } from '@/lib/time';
import { weekOf } from '@/lib/day';
import { categoryGroup } from '@/lib/categories';
import { readStreak } from '@/features/streak/service';
import { isPracticeLesson } from '@/features/streak/domain';
import { generateInTransaction } from '@/features/schedule/service';
import { DELETED } from '@/features/deletes/domain';
import {
  GOALS_NAMED,
  RESET_WORD,
  daysBetween,
  defaultSprintName,
  emptyStretch,
  type SprintReport,
} from './domain';

type Client = Prisma.TransactionClient;
type SprintUser = ScheduleUser & { sprintStartedOn?: Date | null };

const label = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The stretch now (WI-169): from the last Start fresh (or the first record) to today, summed
 * from the records. Read through `client`: the database, or Start fresh's own transaction.
 */
export async function stretchOf(
  user: SprintUser & { freshOn?: Date | null },
  now: Date,
  client: Client = db(),
): Promise<SprintReport> {
  const today = dayKey(now, user.timezone);
  const streak = await readStreak(user, now, client);
  // Start fresh deletes every record, so the stretch begins at the last Start fresh or at the
  // first record after it, whichever is earlier (a length chosen before any Start fresh begins
  // the day it was chosen; work already recorded still belongs to the stretch).
  // The first of each kind of record Start fresh deletes, so the stretch covers them all.
  const first = {
    orderBy: { createdAt: 'asc' as const },
    select: { createdAt: true },
  };
  const [firstGoal, firstApp, firstNote, firstTarget, firstRound] =
    await Promise.all([
      client.weekGoal.findFirst({ where: { userId: user.id }, ...first }),
      client.jobApplication.findFirst({ where: { userId: user.id }, ...first }),
      client.quickNote.findFirst({ where: { userId: user.id }, ...first }),
      client.goal.findFirst({ where: { userId: user.id }, ...first }),
      client.interviewRound.findFirst({
        where: { userId: user.id, scheduledStart: { lte: now } },
        orderBy: { scheduledStart: 'asc' },
        select: { scheduledStart: true },
      }),
    ]);
  const earliest =
    [
      user.sprintStartedOn ? label(user.sprintStartedOn) : null,
      streak.since,
      ...[firstGoal, firstApp, firstNote, firstTarget].map((r) =>
        r ? dayKey(r.createdAt, user.timezone) : null,
      ),
      firstRound ? dayKey(firstRound.scheduledStart, user.timezone) : null,
    ]
      .filter((d): d is string => !!d && d <= today)
      .sort()[0] ?? today;
  // Never before the last Start fresh, even when work is logged for a day before it.
  const floor = user.freshOn ? label(user.freshOn) : null;
  const startedOn = floor && floor > earliest ? floor : earliest;
  const since = dayBounds(startedOn, user.timezone).start;
  const [weekGoals, sessions, attempts, items, apps, rounds, targets, notes] =
    await Promise.all([
      client.weekGoal.findMany({
        where: {
          userId: user.id,
          OR: [
            { weekStart: { gte: new Date(weekOf(startedOn)) } },
            { completedAt: { gte: since } },
          ],
        },
        select: {
          title: true,
          listed: true,
          completedAt: true,
          carriedTo: { select: { id: true } },
        },
        orderBy: { completedAt: 'asc' },
      }),
      client.actualSession.findMany({
        where: {
          userId: user.id,
          startedAt: { gte: since },
          endedAt: { not: null },
        },
        select: { startedAt: true, endedAt: true, category: true },
      }),
      client.dsaAttempt.findMany({
        where: { userId: user.id, attemptedAt: { gte: since } },
        select: { problemId: true },
      }),
      client.roadmapItem.findMany({
        where: { userId: user.id, completedAt: { gte: since } },
        select: {
          dsaProblemId: true,
          practiceRole: true,
          roadmap: { select: { key: true } },
        },
      }),
      client.jobApplication.count({
        where: { userId: user.id, createdAt: { gte: since } },
      }),
      // Rounds held in the stretch: not those still ahead, nor the cancelled.
      client.interviewRound.count({
        where: {
          userId: user.id,
          scheduledStart: { gte: since, lte: now },
          status: { not: 'CANCELLED' },
        },
      }),
      client.goal.findMany({
        where: { userId: user.id, status: 'ACTIVE' },
        select: { title: true },
        orderBy: { createdAt: 'asc' },
      }),
      client.quickNote.count({ where: { userId: user.id } }),
    ]);
  const kinds = new Map<string, number>();
  let total = 0;
  for (const s of sessions) {
    const m = minutes(s.startedAt, s.endedAt!);
    total += m;
    const k = categoryGroup(s.category);
    kinds.set(k, (kinds.get(k) ?? 0) + m);
  }
  // A carried goal is one goal: the week it went on from is not counted again.
  // Every goal is one of its week's since WI-178, older "for one day only" rows too.
  const listed = weekGoals.filter((g) => g.completedAt || !g.carriedTo);
  const done = weekGoals.filter((g) => g.completedAt);
  const lessons = items.filter(isPracticeLesson).length;
  return {
    startedOn,
    endedOn: today,
    days: Math.max(1, daysBetween(startedOn, today) + 1),
    goals: { listed: listed.length, done: done.length },
    daysCounted: streak.counted.filter((d) => d >= startedOn).length,
    bestRun: streak.best,
    minutes: total,
    byKind: [...kinds]
      .map(([kind, m]) => ({ kind, minutes: m }))
      .filter((k) => k.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes),
    problemsSolved: new Set(attempts.map((a) => a.problemId)).size,
    attempts: attempts.length,
    lessonsDone: lessons,
    itemsDone: items.filter((i) => !i.dsaProblemId).length - lessons,
    applications: apps,
    rounds,
    goalsDone: done.slice(0, GOALS_NAMED).map((g) => g.title),
    targets: targets.map((t) => t.title),
    notes,
  };
}

export type ResetInput = {
  confirm: string;
  keep: boolean;
  name?: string;
  note?: string;
  nextDays: number | null;
  requestId: string;
};

/**
 * Start fresh (WI-169, ADR-044), under the owner lock in one transaction. With `keep`, the
 * stretch's summary and export are frozen into a `Sprint` first. Then the stretch's activity
 * goes; roadmaps, problems and learning topics stay at zero; routines, settings, Rumi's memory,
 * the calendar connection and kept sprints stay. Today is planned again from the routines, its
 * passed times left out. The deleted goals' Google events are queued for the sync to delete;
 * the count is returned.
 */
export async function resetWorkspace(
  user: ScheduleUser,
  input: ResetInput,
  now = new Date(),
) {
  if (input.confirm.trim() !== RESET_WORD)
    throw new UserError(`Type ${RESET_WORD} to start fresh.`);
  return locked(user.id, async (tx) => {
    const row = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        id: true,
        timezone: true,
        sprintStartedOn: true,
        freshRequestId: true,
        freshOn: true,
      },
    });
    // The same press delivered twice (a retry, a double click) does nothing the second time.
    if (row.freshRequestId === input.requestId) {
      const kept = await tx.sprint.findUnique({
        where: {
          userId_requestId: { userId: user.id, requestId: input.requestId },
        },
        select: { id: true },
      });
      return { sprintId: kept?.id ?? null, events: 0, already: true as const };
    }
    const today = dayKey(now, row.timezone);
    let sprintId: string | null = null;
    const report = input.keep ? await stretchOf(row, now, tx) : null;
    // A stretch with nothing in it is not kept (a second tab's press after the first one).
    if (report && !emptyStretch(report)) {
      const kept = await tx.sprint.count({ where: { userId: user.id } });
      const data = await exportOwnerData(user.id, now, tx);
      const sprint = await tx.sprint.create({
        data: {
          userId: user.id,
          name: input.name?.trim() || defaultSprintName(kept, report),
          note: input.note?.trim() || null,
          startedOn: new Date(report.startedOn),
          endedOn: new Date(report.endedOn),
          days: report.days,
          report: report as unknown as Prisma.InputJsonValue,
          data: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
          requestId: input.requestId,
        },
        select: { id: true },
      });
      sprintId = sprint.id;
    }
    // The deleted goals' Google events are queued on the connection, in the same transaction:
    // the next sync passes delete them and keep any that failed (sync never deletes an event
    // whose goal is gone by itself). Only events in Silsila's own calendar are queued.
    const conn = await tx.calendarConnection.findUnique({
      where: { userId: user.id },
      select: { id: true, calendarId: true },
    });
    const synced = conn?.calendarId
      ? await tx.timeBlock.findMany({
          where: {
            dailyPlan: { userId: user.id },
            externalCalendarId: conn.calendarId,
            externalCalendarEventId: { not: null },
          },
          select: { externalCalendarEventId: true },
        })
      : [];
    const eventIds = synced.map((b) => b.externalCalendarEventId!);
    if (conn && eventIds.length)
      await tx.$executeRaw`UPDATE "CalendarConnection" SET "pendingEventDeletes" = ARRAY(SELECT DISTINCT unnest("pendingEventDeletes" || ${eventIds}::text[])) WHERE id = ${conn.id}`;
    const own = { where: { userId: user.id } };
    await wipeActivity(tx, user.id, own);
    // Notifications: today's that were already sent stay (their dedupe keys keep the reminder
    // job from sending them again), and so do the owner's own reminders still to ring.
    await tx.notificationLog.deleteMany({
      where: {
        userId: user.id,
        NOT: [
          {
            sentAt: { not: null },
            scheduledFor: { gte: dayBounds(today, row.timezone).start },
          },
          { type: 'REMINDER', sentAt: null, scheduledFor: { gt: now } },
        ],
      },
    });
    await tx.user.update({
      where: { id: user.id },
      data: {
        sprintStartedOn: new Date(today),
        sprintDays: input.nextDays,
        freshRequestId: input.requestId,
        freshOn: new Date(today),
        currentDsaTopicId: null,
        currentDsaPhase: null,
        currentRoadmapId: null,
        currentRoadmapPart: null,
        activeGoalId: null,
        shortGoalId: null,
      },
    });
    // Today again from the routines, from the next time on.
    const plan = await generateInTransaction(tx, row, today);
    await tx.timeBlock.updateMany({
      // A time already begun goes too: its reminders were for the goal that was cleared.
      where: { dailyPlanId: plan.id, plannedStart: { lte: now } },
      data: { status: 'CANCELLED', skipReason: DELETED },
    });
    return {
      sprintId,
      events: eventIds.length,
      already: false as const,
    };
  });
}

/** The stretch's activity, deleted or set back to zero. */
async function wipeActivity(
  tx: Client,
  userId: string,
  own: { where: { userId: string } },
) {
  await tx.calendarSyncConflict.deleteMany(own);
  await tx.weekGoalEntry.deleteMany(own);
  await tx.weekGoal.deleteMany(own);
  await tx.weeklyReview.deleteMany(own);
  await tx.quickNote.deleteMany(own);
  await tx.noticedAnswer.deleteMany(own);
  await tx.agentConversation.deleteMany(own);
  await tx.patternCompletion.deleteMany(own);
  await tx.roadmapPartCompletion.deleteMany(own);
  await tx.dsaAttempt.deleteMany(own);
  await tx.learningActivity.deleteMany(own);
  await tx.streakRepair.deleteMany(own);
  await tx.jobActivity.deleteMany(own);
  await tx.interviewPrepItem.deleteMany(own);
  await tx.interviewRound.deleteMany(own);
  await tx.jobApplication.deleteMany(own);
  await tx.actualSession.deleteMany(own);
  await tx.dailyCheckIn.deleteMany(own);
  await tx.dailyPlan.deleteMany(own);
  await tx.goal.deleteMany(own);
  await tx.dsaProblem.updateMany({
    ...own,
    data: {
      revisionStage: 0,
      revisionManual: false,
      confidence: 'RED',
      lastAttemptedAt: null,
      nextRevisionAt: null,
      revisionStartedOn: null,
      revisionOutcomes: [],
      attemptsCount: 0,
    },
  });
  await tx.roadmapItem.updateMany({
    ...own,
    data: {
      status: 'NOT_STARTED',
      completedAt: null,
      nextRevisionAt: null,
      revisionStage: 0,
      lastRevisedAt: null,
      revisionStartedOn: null,
      revisionOutcomes: [],
      askedInInterview: false,
      askedNote: null,
    },
  });
  await tx.learningTopic.updateMany({
    ...own,
    data: {
      status: 'NOT_STARTED',
      understanding: 0,
      recall: 0,
      application: 0,
      interview: 0,
      lastReviewedAt: null,
      nextReviewDate: null,
      reviewManual: false,
    },
  });
}

/** Keep going (WI-169): the sprint's length is removed; it runs until the next Start fresh. */
export async function keepGoing(user: ScheduleUser) {
  await db().user.update({
    where: { id: user.id },
    data: { sprintDays: null },
  });
}

/** The sprint's length, chosen in Settings: 7, 14 or 30 days, or none. */
export async function setSprintDays(
  user: ScheduleUser,
  days: number | null,
  now = new Date(),
) {
  await locked(user.id, async (tx) => {
    const row = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { sprintStartedOn: true, sprintDays: true, timezone: true },
    });
    const today = dayKey(now, row.timezone);
    const start = row.sprintStartedOn ? label(row.sprintStartedOn) : null;
    const gone = start ? daysBetween(start, today) : 0;
    // A length needs a first day. It counts from today without a Start fresh yet, once the
    // sprint's own length has run out (a new sprint is chosen), or when the length chosen would
    // already be over.
    const restart =
      !!days &&
      (!start || (!!row.sprintDays && gone >= row.sprintDays) || gone >= days);
    await tx.user.update({
      where: { id: user.id },
      data: {
        sprintDays: days,
        sprintStartedOn: restart ? new Date(today) : row.sprintStartedOn,
      },
    });
  });
}

/** Delete a kept sprint, for good. */
export async function deleteSprint(user: ScheduleUser, id: string) {
  const { count } = await db().sprint.deleteMany({
    where: { id, userId: user.id },
  });
  if (!count) throw new UserError('This sprint is already gone.');
}
