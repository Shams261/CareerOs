import 'server-only';
import { memo } from '@/server/memo';
import { db } from '@/server/db';
import { dayKey, weekdayDate } from '@/lib/time';
import { UserError } from '@/lib/action-error';
import { localTime } from '@/lib/validation';
import { shiftDay } from '@/lib/day';
import { generatePlan } from '@/features/schedule/service';
import { dueWhere, revisionIsDue } from '@/features/dsa/domain';
import { inWeek } from '@/features/week/domain';
import {
  addOwnGoalIn,
  moveWeekGoal,
  removeWeekGoal,
  setWeekGoalDone,
} from '@/features/week/service';
import { locked, type ScheduleUser } from '@/server/lock';
import { ALL_AREAS, type Areas } from '@/features/areas/domain';
import {
  eligible as learningEligible,
  learningSuggestions,
} from '@/features/learning/domain';
import { isFocusCategory } from '@/features/schedule/domain';
import { z } from 'zod';
import {
  currentWeek,
  dsaWeek,
  isMonday,
  isReviewDay,
  jobWeek,
  learningWeek,
  priorityInput,
  reviewInput,
  routinePreview,
  scheduleWeek,
  type WeekBounds,
  weekBounds,
  weeklyPromptDue,
} from './domain';

const date = (d: string) => new Date(d);
const daysOf = (d: Date) => d.toISOString().slice(0, 10);

/** What a week's facts read of a block and a session: never more (WI-156, ARCH-8). */
const BLOCK_FIELDS = {
  id: true,
  title: true,
  category: true,
  status: true,
  plannedStart: true,
  plannedEnd: true,
  goalId: true,
  description: true,
  skipReason: true,
  interviewRoundId: true,
} as const;
const SESSION_FIELDS = {
  id: true,
  category: true,
  startedAt: true,
  endedAt: true,
  goalId: true,
  taskId: true,
} as const;

async function scheduleData(userId: string, b: WeekBounds) {
  const [plans, sessions] = await Promise.all([
    db().dailyPlan.findMany({
      where: { userId, date: { gte: date(b.monday), lte: date(b.sunday) } },
      select: { date: true, blocks: { select: BLOCK_FIELDS } },
    }),
    db().actualSession.findMany({
      where: {
        userId,
        startedAt: { lt: b.end },
        OR: [{ endedAt: null }, { endedAt: { gt: b.start } }],
      },
      select: SESSION_FIELDS,
    }),
  ]);
  const blocks = plans.flatMap((p) =>
    p.blocks.map((x) => ({ ...x, day: daysOf(p.date) })),
  );
  return { blocks, sessions };
}

/**
 * What one read of a week loads (WI-156, ARCH-8): the step shown and the areas that are on.
 * The head of every step needs the week's times and the review; Reflect and Next week the
 * goals; Next week the review before it; Details everything else, and an area that is off
 * none of its own. Without a scope everything is read.
 */
export type ReviewScope = {
  step: 'week' | 'reflect' | 'plan' | 'details';
  practice: boolean;
  jobs: boolean;
};
const FULL: ReviewScope = { step: 'details', practice: true, jobs: true };
const skip = <T>(value: T) => Promise.resolve(value);

/**
 * Everything the review page shows for one owner week. Metrics are LIVE: recomputed from source
 * history on every read, so a session logged later changes past weeks. Only the owner's writing
 * (review text and priorities) is stored. Reads are bounded to the week where the fact is the
 * week's, and select only the fields shown (never a job's description or pay).
 */
async function loadWeekReview(
  user: ScheduleUser,
  monday: string,
  now = new Date(),
  scope: ReviewScope = FULL,
) {
  const b = weekBounds(monday, user.timezone);
  const today = dayKey(now, user.timezone);
  const details = scope.step === 'details';
  const plan = scope.step === 'plan' || details;
  const goalsShown = scope.step !== 'week';
  const practice = details && scope.practice;
  const jobs = details && scope.jobs;
  const [
    { blocks, sessions },
    attempts,
    problems,
    activities,
    apps,
    rounds,
    jobActivities,
    owner,
    review,
    previous,
    commitments,
    priorities,
    earlier,
    goals,
  ] = await Promise.all([
    scheduleData(user.id, b),
    practice
      ? db().dsaAttempt.findMany({
          where: { userId: user.id, attemptedAt: { gte: b.start, lt: b.end } },
          select: {
            problemId: true,
            confidenceBefore: true,
            confidenceAfter: true,
          },
        })
      : skip([]),
    practice
      ? db().dsaProblem.findMany({
          where: { userId: user.id, hiddenAt: null },
          select: {
            id: true,
            title: true,
            confidence: true,
            attemptsCount: true,
            nextRevisionAt: true,
            revisionOutcomes: true,
            revisionStartedOn: true,
          },
        })
      : skip([]),
    details
      ? db().learningActivity.findMany({
          where: { userId: user.id, performedAt: { gte: b.start, lt: b.end } },
          select: {
            topicId: true,
            activityType: true,
            statusBefore: true,
            statusAfter: true,
          },
        })
      : skip([]),
    // The pipeline as it stands now: its stage and who acts next, nothing else.
    jobs
      ? db().jobApplication.findMany({
          where: { userId: user.id },
          select: {
            stage: true,
            appliedAt: true,
            actionOwner: true,
            nextActionDate: true,
          },
        })
      : skip([]),
    // The week's rounds, once: the counts and the notes written after them.
    jobs
      ? db().interviewRound.findMany({
          where: {
            userId: user.id,
            OR: [
              { scheduledStart: { gte: b.start, lt: b.end } },
              { completedAt: { gte: b.start, lt: b.end } },
            ],
          },
          select: {
            id: true,
            applicationId: true,
            title: true,
            type: true,
            status: true,
            scheduledStart: true,
            completedAt: true,
            topicsAsked: true,
            wentWell: true,
            toImprove: true,
            application: { select: { company: true } },
          },
          orderBy: { completedAt: 'asc' },
        })
      : skip([]),
    jobs
      ? db().jobActivity.findMany({
          where: { userId: user.id, occurredAt: { gte: b.start, lt: b.end } },
          select: { type: true, toStage: true, occurredAt: true },
        })
      : skip([]),
    details
      ? db().user.findUniqueOrThrow({
          where: { id: user.id },
          select: {
            currentDsaTopic: { select: { name: true } },
            currentSubject: { select: { name: true } },
          },
        })
      : skip(null),
    db().weeklyReview.findUnique({
      where: { userId_weekStart: { userId: user.id, weekStart: date(monday) } },
    }),
    plan
      ? db().weeklyReview.findUnique({
          where: {
            userId_weekStart: {
              userId: user.id,
              weekStart: date(shiftDay(monday, -7)),
            },
          },
        })
      : skip(null),
    // The goals of the reviewed week (its commitments) and of the week after it (WI-152):
    // the same rows Goal and Today show, read by their week.
    goalsShown ? listedGoals(user.id, monday) : skip([]),
    goalsShown ? listedGoals(user.id, shiftDay(monday, 7)) : skip([]),
    // The week before's own goals, for its review's card (WI-156: the card and its count name
    // the same week).
    plan
      ? db().weekGoal.findMany({
          where: {
            AND: [inWeek(user.id, shiftDay(monday, -7)), { listed: true }],
          },
          select: { completedAt: true },
        })
      : skip([]),
    details
      ? db().goal.findMany({
          where: { userId: user.id },
          select: { id: true, title: true },
        })
      : skip([]),
  ]);
  const schedule = scheduleWeek(blocks, sessions, b, now);
  const goalRows = goals
    .map((g) => ({
      goal: g.title,
      planned: blocks
        .filter((x) => x.goalId === g.id && x.status !== 'CANCELLED')
        .reduce(
          (n, x) =>
            n +
            Math.max(
              0,
              Math.min(+b.end, +x.plannedEnd) -
                Math.max(+b.start, +x.plannedStart),
            ) /
              60000,
          0,
        ),
      actual: sessions
        .filter((s) => s.goalId === g.id)
        .reduce(
          (n, s) =>
            n +
            Math.max(
              0,
              Math.min(+b.end, +(s.endedAt ?? now)) -
                Math.max(+b.start, +s.startedAt),
            ) /
              60000,
          0,
        ),
    }))
    .filter((g) => g.planned || g.actual)
    .map((g) => ({
      ...g,
      planned: Math.round(g.planned),
      actual: Math.round(g.actual),
    }));
  const reflections = rounds.filter(
    (r) =>
      r.status === 'COMPLETED' &&
      !!r.completedAt &&
      r.completedAt >= b.start &&
      r.completedAt < b.end &&
      (r.toImprove !== null || r.wentWell !== null || r.topicsAsked !== null),
  );
  return {
    bounds: b,
    today,
    isCurrent: today >= b.monday && today <= b.sunday,
    schedule,
    dsa: {
      ...dsaWeek(attempts, problems, today),
      topic: owner?.currentDsaTopic?.name ?? null,
    },
    learning: {
      ...learningWeek(activities),
      subject: owner?.currentSubject?.name ?? null,
    },
    jobs: jobWeek({ apps, rounds, activities: jobActivities }, b, today),
    reflections: reflections.map((r) => ({
      id: r.id,
      applicationId: r.applicationId,
      company: r.application.company,
      title: r.title,
      topicsAsked: r.topicsAsked,
      wentWell: r.wentWell,
      toImprove: r.toImprove,
    })),
    goals: goalRows,
    review,
    // Next week's goals, chosen in this review or anywhere else.
    priorities,
    commitments,
    // The review of the week before, as written, with that week's own goals (WI-156: before,
    // the card counted the goals that review chose, which are this week's).
    lastReview: previous
      ? { ...previous, week: shiftDay(monday, -7), goals: earlier }
      : null,
  };
}

/** Carry-forward items as they stand now, each linking to its own module (no copies). */
export async function carryForward(
  user: ScheduleUser,
  now = new Date(),
  areas: Areas = ALL_AREAS,
) {
  const today = dayKey(now, user.timezone);
  const [problems, topics, apps] = await Promise.all([
    // Problems with a revision due (ADR-038): a step whose day is today or gone, not completed.
    // An area that is off reads nothing of its own (WI-156).
    !areas.practice
      ? skip([])
      : db().dsaProblem.findMany({
          where: { userId: user.id, hiddenAt: null, ...dueWhere(today) },
          orderBy: { nextRevisionAt: 'asc' },
          select: {
            id: true,
            title: true,
            attemptsCount: true,
            nextRevisionAt: true,
            revisionStartedOn: true,
            revisionOutcomes: true,
          },
        }),
    db().learningTopic.findMany({
      where: { userId: user.id, nextReviewDate: { lt: date(today) } },
      include: { subject: true },
      orderBy: { nextReviewDate: 'asc' },
    }),
    !areas.jobs
      ? skip([])
      : db().jobApplication.findMany({
          where: {
            userId: user.id,
            stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
            nextActionDate: { lt: date(today) },
          },
          orderBy: { nextActionDate: 'asc' },
          select: {
            id: true,
            company: true,
            nextAction: true,
            nextActionDate: true,
          },
        }),
  ]);
  return {
    dsa: problems.filter((p) => revisionIsDue(p, today)),
    learning: topics.filter((t) => learningEligible(t)),
    jobs: apps,
  };
}

/**
 * Context for planning the following week. Read-only: nothing is scheduled or changed here. An
 * area that is off runs none of its reads (WI-156, ARCH-8).
 */
export async function nextWeekContext(
  user: ScheduleUser,
  monday: string,
  now = new Date(),
  areas: Areas = ALL_AREAS,
) {
  const b = weekBounds(monday, user.timezone);
  const today = dayKey(now, user.timezone);
  const [routines, plans, problems, topics, owner, rounds, followUps, apps] =
    await Promise.all([
      db().routineBlock.findMany({
        where: { userId: user.id },
        select: {
          id: true,
          title: true,
          category: true,
          weekdays: true,
          startLocal: true,
          endLocal: true,
          enabled: true,
        },
      }),
      db().dailyPlan.findMany({
        where: {
          userId: user.id,
          date: { gte: date(b.monday), lte: date(b.sunday) },
        },
        select: {
          date: true,
          generatedAt: true,
          blocks: {
            where: { status: { not: 'CANCELLED' } },
            orderBy: { plannedStart: 'asc' },
            select: {
              title: true,
              category: true,
              plannedStart: true,
              plannedEnd: true,
            },
          },
        },
      }),
      areas.practice
        ? db().dsaProblem.findMany({
            where: {
              userId: user.id,
              hiddenAt: null,
              attemptsCount: { gt: 0 },
            },
            select: {
              id: true,
              title: true,
              confidence: true,
              attemptsCount: true,
              nextRevisionAt: true,
              revisionOutcomes: true,
              revisionStartedOn: true,
            },
          })
        : skip([]),
      db().learningTopic.findMany({
        where: { userId: user.id },
        include: { subject: true },
        orderBy: [{ ordering: 'asc' }, { title: 'asc' }],
      }),
      db().user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          currentSubjectId: true,
          currentDsaTopic: { select: { name: true } },
          currentSubject: { select: { name: true } },
        },
      }),
      areas.jobs
        ? db().interviewRound.findMany({
            where: {
              userId: user.id,
              status: 'SCHEDULED',
              scheduledStart: { gte: b.start, lt: b.end },
            },
            select: {
              id: true,
              applicationId: true,
              title: true,
              scheduledStart: true,
              application: { select: { id: true, company: true } },
              prepItems: {
                select: {
                  kind: true,
                  completed: true,
                  learningTopic: { select: { id: true, title: true } },
                },
              },
            },
            orderBy: { scheduledStart: 'asc' },
          })
        : skip([]),
      areas.jobs
        ? db().jobApplication.findMany({
            where: {
              userId: user.id,
              stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
              nextActionDate: { gte: date(b.monday), lte: date(b.sunday) },
            },
            orderBy: { nextActionDate: 'asc' },
            select: {
              id: true,
              company: true,
              nextAction: true,
              nextActionDate: true,
            },
          })
        : skip([]),
      areas.jobs
        ? db().jobApplication.count({
            where: {
              userId: user.id,
              actionOwner: 'ME',
              stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
            },
          })
        : skip(0),
    ]);
  const preview = routinePreview(routines, monday, user.timezone);
  // A generated day shows its real blocks (including one-off overrides) instead of the template.
  const days = preview.map((p) => {
    const plan = plans.find((x) => daysOf(x.date) === p.day && x.generatedAt);
    return plan
      ? {
          day: p.day,
          generated: true,
          items: plan.blocks.map((x) => ({
            title: x.title,
            category: x.category,
            start: x.plannedStart,
            end: x.plannedEnd,
          })),
        }
      : { day: p.day, generated: false, items: p.items };
  });
  const inWeek = (d: Date | null) => {
    const s = d && daysOf(d);
    return !!s && s >= b.monday && s <= b.sunday;
  };
  const suggestions = learningSuggestions(
    topics,
    owner.currentSubjectId,
    today,
  );
  return {
    bounds: b,
    days,
    generatedDays: days.filter((d) => d.generated).length,
    /** Routines that Prepare would place (WI-156: no Prepare without one). */
    routines: routines.filter((r) => r.enabled).length,
    dsa: {
      topic: owner.currentDsaTopic?.name ?? null,
      // Practice's one rule for due (ADR-038), asked on the week's Sunday (WI-156): what is
      // due by then, those due now included.
      revisionsDue: problems.filter((p) => revisionIsDue(p, b.sunday)).length,
      weak: problems.filter((p) => p.confidence !== 'GREEN').slice(0, 5),
    },
    learning: {
      subject: owner.currentSubject?.name ?? null,
      reviewsDue: topics.filter(
        (t) => learningEligible(t) && inWeek(t.nextReviewDate),
      ).length,
      needsReview: topics
        .filter((t) => learningEligible(t) && t.status === 'NEEDS_REVISION')
        .slice(0, 5),
      nextTopic: suggestions.next ?? null,
    },
    jobs: {
      interviews: rounds.map((r) => ({
        id: r.id,
        applicationId: r.applicationId,
        company: r.application.company,
        title: r.title,
        start: r.scheduledStart,
        prepDone: r.prepItems.filter((p) => p.kind === 'PREP' && p.completed)
          .length,
        prepTotal: r.prepItems.filter((p) => p.kind === 'PREP').length,
        topics: r.prepItems.flatMap((p) =>
          p.learningTopic ? [p.learningTopic] : [],
        ),
      })),
      followUps,
      actionRequired: apps,
      searchBlocks: days.flatMap((d) =>
        d.items
          .filter((i) =>
            ['JOB_SEARCH', 'INTERVIEW'].includes(
              i.category.trim().toUpperCase(),
            ),
          )
          .map((i) => ({ day: d.day, ...i })),
      ),
    },
  };
}

/** Focused preparation and applications for the two previous weeks plus this one. */
export async function recentTrend(
  user: ScheduleUser,
  monday: string,
  now = new Date(),
  areas: Areas = ALL_AREAS,
) {
  const weeks = [-14, -7, 0].map((o) =>
    weekBounds(shiftDay(monday, o), user.timezone),
  );
  const [sessions, apps] = await Promise.all([
    db().actualSession.findMany({
      where: {
        userId: user.id,
        startedAt: { lt: weeks[2].end },
        OR: [{ endedAt: null }, { endedAt: { gt: weeks[0].start } }],
      },
      select: { category: true, startedAt: true, endedAt: true },
    }),
    areas.jobs
      ? db().jobApplication.findMany({
          where: {
            userId: user.id,
            appliedAt: {
              gte: date(weeks[0].monday),
              lte: date(weeks[2].sunday),
            },
          },
          select: { appliedAt: true },
        })
      : skip([]),
  ]);
  return weeks.map((w) => ({
    monday: w.monday,
    focus: Math.round(
      sessions
        .filter((s) => isFocusCategory(s.category))
        .reduce(
          (n, s) =>
            n +
            Math.max(
              0,
              Math.min(+w.end, +(s.endedAt ?? now)) -
                Math.max(+w.start, +s.startedAt),
            ) /
              60000,
          0,
        ),
    ),
    applications: apps.filter((a) => {
      const d = daysOf(a.appliedAt!);
      return d >= w.monday && d <= w.sunday;
    }).length,
  }));
}

/**
 * Past reviews, newest first, each with its own week's goals (WI-156, PM-4): "23 – 29 Nov · 3
 * of 5 goals done" says what Progress says of that week. Two statements: the reviews, and one
 * `groupBy` of their weeks' listed goals (before, one count per review).
 */
export async function reviewHistory(userId: string) {
  // One more than shown: a row written before WI-152 is filed under the review a week earlier.
  const reviews = await db().weeklyReview.findMany({
    where: { userId },
    orderBy: { weekStart: 'desc' },
    take: 13,
    select: { id: true, weekStart: true, completedAt: true },
  });
  const counts = reviews.length
    ? await db().weekGoal.groupBy({
        by: ['weekStart', 'reviewId'],
        where: {
          userId,
          listed: true,
          OR: [
            { weekStart: { in: reviews.map((r) => r.weekStart) } },
            { weekStart: null, reviewId: { in: reviews.map((r) => r.id) } },
          ],
        },
        _count: { _all: true, completedAt: true },
      })
    : [];
  const reviewWeek = new Map(reviews.map((r) => [r.id, daysOf(r.weekStart)]));
  const tally = new Map<string, { total: number; done: number }>();
  for (const c of counts) {
    const week = c.weekStart
      ? daysOf(c.weekStart)
      : c.reviewId && reviewWeek.has(c.reviewId)
        ? shiftDay(reviewWeek.get(c.reviewId)!, 7)
        : null;
    if (!week) continue;
    const t = tally.get(week) ?? { total: 0, done: 0 };
    t.total += c._count._all;
    t.done += c._count.completedAt;
    tally.set(week, t);
  }
  return reviews.slice(0, 12).map((r) => ({
    weekStart: r.weekStart,
    completedAt: r.completedAt,
    goals: tally.get(daysOf(r.weekStart)) ?? { total: 0, done: 0 },
  }));
}

// ---------------------------------------------------------------- mutations

async function ensureReview(
  tx: Parameters<Parameters<typeof locked>[1]>[0],
  userId: string,
  weekStart: string,
) {
  return tx.weeklyReview.upsert({
    where: { userId_weekStart: { userId, weekStart: date(weekStart) } },
    create: { userId, weekStart: date(weekStart) },
    update: {},
  });
}
/** Saves the written review (one row per owner-week). Completing keeps the text editable. */
export async function saveReview(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const { weekStart, intent, ...text } = reviewInput.parse(raw);
  return locked(user.id, async (tx) => {
    const review = await ensureReview(tx, user.id, weekStart);
    return tx.weeklyReview.update({
      where: { id: review.id },
      data: {
        ...text,
        ...(intent === 'complete' && !review.completedAt
          ? { completedAt: now }
          : {}),
      },
    });
  });
}
/**
 * Keep on Rumi's week summary (WI-110): the owner's edited text goes into What went well?, as
 * a draft; text already there is kept and the summary follows it. Nothing else changes.
 */
export async function keepWeekSummary(
  user: ScheduleUser,
  weekStart: string,
  summary: string,
) {
  if (!isMonday(weekStart)) throw new Error('A week starts on Monday.');
  const text = summary.trim();
  if (!text) throw new Error('Nothing to keep.');
  return locked(user.id, async (tx) => {
    const review = await ensureReview(tx, user.id, weekStart);
    const before = review.biggestWin?.trim();
    const biggestWin = (before ? `${before}\n\n${text}` : text).slice(0, 1000);
    return tx.weeklyReview.update({
      where: { id: review.id },
      data: { biggestWin },
    });
  });
}
/** Marks the week's review completed without touching the reflection text. */
export async function completeReview(
  user: ScheduleUser,
  weekStart: string,
  now = new Date(),
) {
  if (!isMonday(weekStart)) throw new Error('A week starts on Monday.');
  return locked(user.id, async (tx) => {
    const review = await ensureReview(tx, user.id, weekStart);
    if (review.completedAt) return review;
    return tx.weeklyReview.update({
      where: { id: review.id },
      data: { completedAt: now },
    });
  });
}
/** The listed goals of a week, in order. */
function listedGoals(userId: string, weekStart: string) {
  return db().weekGoal.findMany({
    where: { AND: [inWeek(userId, weekStart), { listed: true }] },
    orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
  });
}
/**
 * A priority chosen in the review of one week is a goal of the week after it (WI-152): the
 * same row Goal and Today show, so a goal is never kept twice.
 */
export async function addPriority(user: ScheduleUser, raw: unknown) {
  const { weekStart, ...data } = priorityInput.parse(raw);
  return locked(user.id, async (tx) => {
    await ensureReview(tx, user.id, weekStart);
    return addOwnGoalIn(tx, user, {
      ...data,
      weekStart: shiftDay(weekStart, 7),
      listed: true,
    });
  });
}
export const movePriority = moveWeekGoal;
export const setPriorityDone = setWeekGoalDone;
/** Removes a priority; the returned `weekStart` is the reviewed week, so Undo can add it back. */
export async function removePriority(user: ScheduleUser, id: string) {
  const g = await removeWeekGoal(user, id);
  return { ...g, weekStart: shiftDay(g.week, -7) };
}

/**
 * Generates next week's DailyPlans from routines using the existing generator (idempotent:
 * already-generated days are untouched). Persists Silsila data only; Google Calendar publishing
 * happens separately afterwards. Only next week (WI-156, ARCH-10): generation runs today to
 * Sunday, then the week after, never a week gone or one further ahead.
 */
export async function prepareNextWeek(
  user: ScheduleUser,
  monday: string,
  now = new Date(),
) {
  const b = weekBounds(monday, user.timezone);
  const next = shiftDay(currentWeek(now, user.timezone), 7);
  if (monday !== next)
    throw new UserError(
      `Prepare is for next week only, the week from ${weekdayDate(next)}.`,
    );
  let generated = 0;
  for (const day of b.days) {
    const before = await db().dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: date(day) } },
      select: { generatedAt: true },
    });
    if (before?.generatedAt) continue;
    await generatePlan(user, day);
    generated++;
  }
  const blocks = await db().timeBlock.count({
    where: {
      dailyPlan: {
        userId: user.id,
        date: { gte: date(b.monday), lte: date(b.sunday) },
      },
    },
  });
  return { generated, blocks };
}

/** Days of a week already planned (WI-156): what "already planned" may claim. */
export const plannedDays = (userId: string, monday: string) =>
  db().dailyPlan.count({
    where: {
      userId,
      generatedAt: { not: null },
      date: { gte: date(monday), lte: date(shiftDay(monday, 6)) },
    },
  });

export async function saveWeeklyReminder(user: ScheduleUser, raw: unknown) {
  const input = z
    .object({ enabled: z.boolean(), preferredTime: localTime })
    .parse(raw);
  return locked(user.id, (tx) =>
    tx.notificationPreference.upsert({
      where: { userId_type: { userId: user.id, type: 'WEEKLY_REVIEW' } },
      create: {
        ...input,
        userId: user.id,
        type: 'WEEKLY_REVIEW',
        timezone: user.timezone,
      },
      update: { ...input, timezone: user.timezone },
    }),
  );
}
/** Cached for a few seconds per owner and week; every write drops it. */
export const weekReview = (
  user: ScheduleUser,
  monday: string,
  now = new Date(),
  scope: ReviewScope = FULL,
) =>
  memo(
    user.id,
    `review:${monday}:${dayKey(now, user.timezone)}:${scope.step}:${+scope.practice}${+scope.jobs}`,
    () => loadWeekReview(user, monday, now, scope),
  );

/** Sunday only: true while this week's review is open, with no query on other days. */
export async function weeklyReviewOpen(user: ScheduleUser, now = new Date()) {
  if (!isReviewDay(now, user.timezone)) return false;
  const week = currentWeek(now, user.timezone);
  const review = await db().weeklyReview.findUnique({
    where: { userId_weekStart: { userId: user.id, weekStart: new Date(week) } },
    select: { completedAt: true },
  });
  return weeklyPromptDue(now, user.timezone, review);
}
