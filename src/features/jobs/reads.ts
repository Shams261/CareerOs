import 'server-only';
import { jobsFunnel, reachedStages } from './funnel';
import { memo } from '@/server/memo';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { type ScheduleUser } from '@/server/lock';
import { dayBounds, dayKey } from '@/lib/time';
import { isTestNamed } from '@/lib/test-data';
import { weekOf } from '@/lib/day';
import {
  attentionQueue,
  closedStages,
  followUpState,
  isOpen,
  needsAction,
} from './domain';

/** The jobs read models: the snapshot, an application, today's interviews and summary, the funnel (WI-132). */
const roundOrder = [{ scheduledStart: 'asc' as const }, { id: 'asc' as const }];

/** What a row on /jobs shows (WI-160, ARCH-7): never the description, compensation, notes or contacts. */
const rowSelect = (userId: string) =>
  ({
    id: true,
    company: true,
    role: true,
    stage: true,
    source: true,
    actionOwner: true,
    nextAction: true,
    nextActionDate: true,
    appliedAt: true,
    createdAt: true,
    rounds: {
      where: { userId },
      orderBy: roundOrder,
      select: {
        id: true,
        title: true,
        type: true,
        status: true,
        scheduledStart: true,
        scheduledEnd: true,
        timezone: true,
        aiPolicy: true,
        completedAt: true,
        prepItems: { select: { completed: true } },
      },
    },
    activities: {
      orderBy: [{ occurredAt: 'desc' as const }, { id: 'desc' as const }],
      take: 1,
      select: { occurredAt: true },
    },
  }) satisfies Prisma.JobApplicationSelect;

/**
 * The Jobs page's applications (WI-161: the list alone; the week's counts and the next job
 * goal left with their cards). A closed application's row is read only for the list that
 * shows it (`withClosed`); otherwise only its id, company and role, for the search to find it
 * (WI-160, ARCH-7; WI-167, T2-16).
 */
async function loadJobSnapshot(
  user: ScheduleUser,
  now: Date,
  withClosed: boolean,
) {
  const [apps, closedNames] = await Promise.all([
    db().jobApplication.findMany({
      where: withClosed
        ? { userId: user.id }
        : { userId: user.id, stage: { notIn: [...closedStages] } },
      select: rowSelect(user.id),
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
    }),
    withClosed
      ? null
      : db().jobApplication.findMany({
          where: { userId: user.id, stage: { in: [...closedStages] } },
          select: { id: true, company: true, role: true },
          orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        }),
  ]);
  return {
    apps: apps.map(({ activities: last, ...a }) => ({
      ...a,
      lastActivityAt: last[0]?.occurredAt ?? a.createdAt,
    })),
    /** Closed applications, whether or not their rows were read. */
    closed: closedNames?.length ?? apps.filter((a) => !isOpen(a.stage)).length,
    /** The closed ones' names while their rows are not read: the open list's search finds them. */
    closedNames: closedNames ?? [],
  };
}

/** One application with its rounds and history, memoized like the lists (WI-061). */
export const applicationDetail = (
  user: ScheduleUser,
  id: string,
  allActivity = false,
) =>
  memo(user.id, `application:${id}:${allActivity ? 'all' : 'recent'}`, () =>
    loadApplicationDetail(user, id, allActivity),
  );

/** The timeline's newest entries an application page reads unless the owner asks for all (WI-160). */
export const TIMELINE_READ = 50;

async function loadApplicationDetail(
  user: ScheduleUser,
  id: string,
  allActivity: boolean,
) {
  return db().jobApplication.findFirst({
    where: { id, userId: user.id },
    include: {
      rounds: {
        where: { userId: user.id },
        orderBy: roundOrder,
        include: {
          scheduleBlock: {
            select: { id: true, plannedStart: true, status: true },
          },
          // The result in the history names how it went (WI-161: "Through").
          activities: {
            where: { userId: user.id, type: 'INTERVIEW_RESULT' },
            orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
            take: 1,
            select: { note: true },
          },
          prepItems: {
            where: { userId: user.id },
            orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
            include: {
              learningTopic: { include: { subject: true } },
              dsaProblem: true,
              dsaTopic: true,
            },
          },
        },
      },
      activities: {
        where: { userId: user.id },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        // One more than shown tells the page there are older ones (ARCH-12).
        ...(allActivity ? {} : { take: TIMELINE_READ + 1 }),
        include: { interviewRound: { select: { title: true } } },
      },
      resources: { where: { userId: user.id } },
    },
  });
}

/** Scheduled interviews starting within the owner's calendar day. */
async function loadTodaysInterviews(user: ScheduleUser, day: string) {
  const bounds = dayBounds(day, user.timezone);
  return db().interviewRound.findMany({
    where: {
      userId: user.id,
      status: 'SCHEDULED',
      scheduledStart: { gte: bounds.start, lt: bounds.end },
      application: {
        userId: user.id,
        stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
      },
    },
    // What Home and the bell show (WI-160, ARCH-7): never the round's notes or reflection, nor
    // the application's description, compensation, notes or contacts.
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      applicationId: true,
      scheduledStart: true,
      scheduledEnd: true,
      timezone: true,
      meetingUrl: true,
      application: { select: { company: true } },
      prepItems: {
        select: { id: true, title: true, completed: true, kind: true },
        orderBy: { ordering: 'asc' },
      },
    },
    orderBy: { scheduledStart: 'asc' },
  });
}

/**
 * The bell's job to-dos (WI-160, ARCH-7): open applications with only what a to-do names and
 * what decides it. Null when the owner has no open application.
 */
async function loadJobTodaySummary(user: ScheduleUser, now = new Date()) {
  const apps = await db().jobApplication.findMany({
    where: { userId: user.id, stage: { notIn: [...closedStages] } },
    select: {
      id: true,
      company: true,
      stage: true,
      actionOwner: true,
      nextAction: true,
      nextActionDate: true,
      rounds: {
        where: { userId: user.id },
        orderBy: roundOrder,
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          scheduledStart: true,
          scheduledEnd: true,
          timezone: true,
        },
      },
    },
  });
  if (!apps.length) return null;
  const today = dayKey(now, user.timezone);
  return {
    actionRequired: apps.filter(needsAction).length,
    followUpsDue: apps.filter((a) =>
      ['overdue', 'today'].includes(followUpState(a, today).state),
    ).length,
    attention: attentionQueue(apps, now, user.timezone),
  };
}

/**
 * The open applications with a dated step up to `to` (WI-161): what Home's and Goal's day lists
 * show as job steps (`dayJobSteps`). Only the step and the company: nothing else is read.
 */
async function loadJobSteps(user: ScheduleUser, to: string) {
  return db().jobApplication.findMany({
    where: {
      userId: user.id,
      stage: { notIn: [...closedStages] },
      nextActionDate: { not: null, lte: new Date(to) },
      OR: [{ actionOwner: 'ME' }, { stage: 'OFFER' }],
    },
    select: {
      id: true,
      company: true,
      stage: true,
      nextAction: true,
      nextActionDate: true,
      actionOwner: true,
    },
    orderBy: [{ nextActionDate: 'asc' }, { company: 'asc' }],
  });
}
/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const jobSteps = (user: ScheduleUser, to: string) =>
  memo(user.id, `job-steps:${to}`, () => loadJobSteps(user, to));

/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const jobSnapshot = (
  user: ScheduleUser,
  now = new Date(),
  withClosed = false,
) =>
  memo(
    user.id,
    `jobs:${dayKey(now, user.timezone)}:${withClosed ? 'all' : 'open'}`,
    () => loadJobSnapshot(user, now, withClosed),
  );

/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const jobTodaySummary = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `jobs-today:${dayKey(now, user.timezone)}`, () =>
    loadJobTodaySummary(user, now),
  );

/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const todaysInterviews = (user: ScheduleUser, day: string) =>
  memo(user.id, `interviews:${day}`, () => loadTodaysInterviews(user, day));

/**
 * The applications as the funnel reads them (WI-056): stage, dates, stage history and rounds,
 * test records left out. Memoized like the Jobs snapshot; any write drops it.
 */
async function loadFunnel(user: ScheduleUser, now: Date) {
  const apps = await db().jobApplication.findMany({
    where: { userId: user.id },
    select: {
      company: true,
      role: true,
      stage: true,
      appliedAt: true,
      createdAt: true,
      // The stage it was added at counts as reached, like a later move (WI-160, ARCH-8); a
      // move that was undone does not (WI-167, T2-4), so the entries come oldest first.
      activities: {
        where: {
          type: { in: ['CREATED', 'STAGE_CHANGED'] },
          toStage: { not: null },
        },
        orderBy: [{ occurredAt: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        select: { fromStage: true, toStage: true, note: true },
      },
      // A round still to come has not been reached.
      rounds: {
        where: { scheduledStart: { lte: now } },
        select: { type: true, status: true },
      },
    },
  });
  return jobsFunnel(
    apps
      .filter((a) => !isTestNamed(a.company, a.role))
      .map((a) => ({
        stage: a.stage,
        appliedOn: a.appliedAt ? a.appliedAt.toISOString().slice(0, 10) : null,
        addedOn: dayKey(a.createdAt, user.timezone),
        history: reachedStages(
          a.activities.map((x) => ({ ...x, toStage: x.toStage! })),
        ),
        rounds: a.rounds,
      })),
    dayKey(now, user.timezone),
    weekOf,
  );
}

export const funnelSnapshot = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `jobs-funnel:${dayKey(now, user.timezone)}`, () =>
    loadFunnel(user, now),
  );
