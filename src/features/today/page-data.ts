import { isExtraWork } from '@/features/schedule/row';
import 'server-only';
import { db, type owner } from '@/server/db';
import { everUsed } from './reads';
import { ownerWords } from '@/lib/action-error';
import { clockTime, dayBounds, dayKey } from '@/lib/time';
import { blockDone, trailStops } from './trail-domain';
import { shiftDay, weekOf } from '@/lib/day';
import { generateThroughSunday } from '@/features/schedule/service';
import { dateInput } from '@/features/schedule/domain';
import { blockTargets, ownKinds } from '@/features/schedule/page-data';
import { kindSuggestions } from '@/features/schedule/kinds';
import {
  jobSteps,
  jobTodaySummary,
  todaysInterviews,
} from '@/features/jobs/service';
import { dayJobSteps } from '@/features/jobs/domain';
import { openNotes } from '@/features/notes/service';
import { revisionDue } from '@/features/roadmap/service';
import { dsaSnapshot } from '@/features/dsa/service';
import { areasOf } from '@/features/areas/domain';
import { isDeleted } from '@/features/deletes/domain';
import { targets as ownerTargets } from '@/features/goals/service';
import { routineGoals, weekGoals } from '@/features/week/page-data';
import { ensureRoutineGoals } from '@/features/week/service';
import { keepDoneTimes, weekFact, weekOver } from '@/features/week/domain';
import { blockResolution, recordedMinutes } from '@/features/schedule/row';
import { doneBanner, forDay, homeHero, untimedGoals } from './home-goals';
import { dayPrint } from '@/features/day-print/domain';
import { closeDayOpen } from '@/features/close-day/domain';
import { ownReminders } from '@/features/notifications/own-reminder';
import { ownReminderWords } from '@/features/notifications/own-reminder-domain';
import { previewSlots, stopTime } from '@/features/close-day/service';
import {
  agendaEntries,
  daySummary,
  launcherState,
  recentFacts,
  type RoundLike,
} from './domain';

export type TodayOwner = Awaited<ReturnType<typeof owner>>;

/**
 * Everything Today shows outside its streamed parts, read in one place (WI-128). Everything
 * independent starts together; only the day's plan waits for the week's generation, and the
 * snapshots the streamed parts read start first so they load alongside (WI-061).
 */
export async function todayPage(
  user: TodayOwner,
  query: { date?: string },
  now: Date,
) {
  const today = dayKey(now, user.timezone);
  const day = dateInput.safeParse(query.date).success ? query.date! : today,
    bounds = dayBounds(day, user.timezone),
    isToday = day === today;
  let generationError = '';
  // The week's days are planned, then each routine is linked as one goal of its week (WI-180),
  // before the day and the week are read.
  // WI-181 (speed): the two checks run side by side; only when days were planned just now are
  // their new routine rows linked again, so a usual view waits one round trip, not two.
  const link = () => ensureRoutineGoals(user, weekOf(day), now).catch(() => 0);
  const planned = Promise.all([
    isToday
      ? generateThroughSunday(user, today).catch((error) => {
          generationError = ownerWords(error) ?? 'Unable to plan this week.';
          return false;
        })
      : Promise.resolve(false),
    link(),
  ]).then(([made]) => (made ? link() : 0));
  // The week's routines counted beside its goals (WI-178), read alongside them.
  const routinesRead = isToday
    ? planned.then(() => routineGoals(user.id, weekOf(today)))
    : Promise.resolve([]);
  // The week so far as facts (WI-059): yesterday's blocks and this week's time, today only.
  const yesterday = shiftDay(today, -1);
  const monday = shiftDay(
    today,
    -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7),
  );
  const from = monday < yesterday ? monday : yesterday;
  // Start the snapshots the streamed parts read, so they load alongside the page instead of
  // after it (WI-061). They are memoized: the parts take the same promises.
  // Practice and Jobs can be off (WI-153): an area that is off is not read.
  const areas = areasOf(user);
  // The day's job steps (WI-161): read beside the rest, from today on.
  const stepRows = areas.jobs && day >= today ? jobSteps(user, day) : null;
  stepRows?.catch(() => undefined);
  if (isToday)
    for (const preload of [
      areas.jobs ? jobTodaySummary(user, now) : null,
      revisionDue(user, now),
      areas.practice ? dsaSnapshot(user) : null,
    ])
      preload?.catch(() => undefined);
  const [
    plan,
    sessions,
    running,
    targetSet,
    routines,
    interviews,
    notes,
    stop,
    pastBlocks,
    weekSessions,
    weekRows,
    ownKindList,
  ] = await Promise.all([
    planned.then(() =>
      db().dailyPlan.findUnique({
        where: { userId_date: { userId: user.id, date: new Date(day) } },
        include: {
          blocks: {
            orderBy: { plannedStart: 'asc' },
            include: { sessions: { orderBy: { startedAt: 'asc' } } },
          },
          checkIn: true,
        },
      }),
    ),
    db().actualSession.findMany({
      where: {
        userId: user.id,
        startedAt: { lt: bounds.end },
        OR: [{ endedAt: null }, { endedAt: { gt: bounds.start } }],
      },
    }),
    db().actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      // With its sessions: a session started before midnight belongs to yesterday's goal,
      // which Home's launcher still has to stop (WI-166).
      include: {
        task: { include: { sessions: { orderBy: { startedAt: 'asc' } } } },
      },
    }),
    // Full rows: the block form lists them; the active one is Today's Target (WI-152).
    ownerTargets(user, now),
    db().routineBlock.count({ where: { userId: user.id } }),
    areas.jobs ? todaysInterviews(user, day) : [],
    isToday ? openNotes(user.id) : Promise.resolve([]),
    day <= today ? stopTime(user.id) : Promise.resolve(null),
    isToday
      ? db().timeBlock.findMany({
          where: {
            dailyPlan: {
              userId: user.id,
              date: { gte: new Date(from), lte: new Date(yesterday) },
            },
          },
          select: {
            status: true,
            plannedStart: true,
            plannedEnd: true,
            interviewRoundId: true,
            dailyPlan: { select: { date: true } },
            _count: { select: { sessions: true } },
          },
        })
      : Promise.resolve([]),
    isToday
      ? db().actualSession.findMany({
          where: {
            userId: user.id,
            startedAt: {
              gte: dayBounds(monday, user.timezone).start,
              lte: now,
            },
          },
          select: { startedAt: true, endedAt: true },
        })
      : Promise.resolve([]),
    // The goals of the day's week (WI-152): the week's list and the day's goals without a time.
    planned.then(() => weekGoals(user, weekOf(day), now)),
    // The kinds a goal is offered (WI-153): the owner's own first.
    ownKinds(user),
  ]);
  // A deleted block stays only for the calendar sync and Undo (WI-060).
  const blocks = (plan?.blocks ?? []).filter((b) => !isDeleted(b));
  // The Target on Today is the active one (WI-152): the owner's choice, else the nearest
  // still to come. The same rule as Goal and Rumi (`leadGoal`), so they never disagree.
  const goals = targetSet.goals;
  const nearestGoal = targetSet.lead;
  // The short-term goal beside it (WI-178).
  const shortGoal = targetSet.short;
  const facts = isToday
    ? recentFacts({
        past: pastBlocks.map((b) => ({
          day: b.dailyPlan.date.toISOString().slice(0, 10),
          status: b.status,
          plannedStart: b.plannedStart,
          plannedEnd: b.plannedEnd,
          sessions: b._count.sessions,
          interview: !!b.interviewRoundId,
        })),
        todayBlocks: blocks,
        sessions: weekSessions,
        monday,
        yesterday,
        now,
      })
    : null;
  const targets = await blockTargets(user, blocks);
  const rounds: RoundLike[] = interviews.map((r) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    applicationId: r.applicationId,
    company: r.application.company,
    scheduledStart: r.scheduledStart,
    scheduledEnd: r.scheduledEnd,
    openPrep: r.prepItems.filter((p) => p.kind === 'PREP' && !p.completed)
      .length,
    meetingUrl: r.meetingUrl,
  }));
  const summary = daySummary(blocks, sessions, bounds, now);
  // The launcher follows the session record first; a running session on another day is
  // reached through the shell strip, so only today's launcher shows it.
  // WI-166 (the final audit's T1-2): a session that crossed midnight runs on yesterday's goal.
  // The launcher is given that goal too, so its Stop and Done are the goal's own, not the
  // unlinked session's (which refused it). The day's list is not changed.
  const launcherBlocks =
    running?.task && !blocks.some((b) => b.id === running.taskId)
      ? [...blocks, running.task]
      : blocks;
  const state = isToday
    ? launcherState(
        launcherBlocks,
        running
          ? {
              id: running.id,
              startedAt: running.startedAt,
              category: running.category,
              taskId: running.taskId,
              title: running.task?.title ?? null,
              notes: running.notes,
            }
          : null,
        now,
      )
    : null;
  const reviewed = !!plan?.reviewedAt && !!plan.checkIn;
  // Close the Day (WI-029) takes over the review on a past day and from the stop time.
  const closing =
    !!stop &&
    closeDayOpen({
      day,
      today,
      now,
      zone: user.timezone,
      stopTime: stop,
      reviewed,
    });
  const preview = closing
    ? await previewSlots(user, blocks, today, now, day)
    : null;
  // The Day Print (WI-033): the closed day's picture; while it is open, today's live rings.
  const print = (letGo: boolean) =>
    dayPrint({
      day,
      bounds,
      sessions,
      letGo: letGo
        ? blocks.filter(
            (b) => b.status === 'SKIPPED' && b.skipReason === 'Let go',
          ).length
        : 0,
      rested: letGo ? !!plan?.restAt : false,
      now,
    });
  // Home (WI-152): the day's goals without a time, the four states of the top, and the one
  // acknowledgement after a goal. All derived from the records just read.
  const untimed = untimedGoals(weekRows, day, user.timezone, isToday);
  // An application's own step due this day, and today the late ones (WI-161, decision 4):
  // read from the application, never a goal, never counted.
  const jobStepsOfDay = stepRows ? dayJobSteps(await stepRows, day, today) : [];
  // The owner's reminders still to ring today (WI-162, Part 8, D19): rows beside the job steps.
  const remindersToday = isToday
    ? (await ownReminders(user, now, bounds.end)).map((r) => ({
        id: r.id,
        words: ownReminderWords(r.metadata) ?? r.body,
        when: clockTime(r.scheduledFor, user.timezone),
      }))
    : [];
  // A goal is counted once: by its row on the day's list when it has one, else here. A goal
  // with a session behind it that is still to finish today (two of five) is not done yet.
  const onList = (g: (typeof untimed)[number]) =>
    g.occurrences.some((o) => o.day === day);
  const unfinished = new Set(
    untimed
      .filter((g) => !g.done && onList(g) && forDay(g, day))
      .map((g) => g.id),
  );
  // Done is one rule for the count and the trail (`blockDone`): a completed block of a goal
  // still to finish is not done, and a let-go one was never counted (WI-171).
  // Work logged with Did something else is on the day, and is no goal of it (WI-182).
  const extra = blocks.filter(
    (b) => b.status !== 'CANCELLED' && isExtraWork(b),
  ).length;
  const goalsToday = {
    planned:
      summary.planned -
      extra +
      untimed.filter((g) => !onList(g) && (forDay(g, day) || g.done)).length,
    done:
      blocks.filter(
        (b) =>
          b.status !== 'CANCELLED' &&
          !isExtraWork(b) &&
          blockDone(b, unfinished),
      ).length + untimed.filter((g) => g.done && !onList(g)).length,
  };
  // WI-170 (ADR-045): the same goals as the day's count, as the stops of Home's trail.
  const trail = isToday
    ? trailStops({
        blocks: blocks
          .filter((b) => !isExtraWork(b))
          .map((b) => ({
            id: b.id,
            title: b.title,
            at: clockTime(b.plannedStart, user.timezone),
            start: b.plannedStart,
            over: b.plannedEnd <= now,
            status: b.status,
            weekGoalId: b.weekGoalId,
          })),
        untimed: untimed
          .filter((g) => !onList(g) && (forDay(g, day) || g.done))
          .map((g) => ({ id: g.id, title: g.title, done: g.done })),
        unfinished,
      })
    : null;
  // Each day's routine goal is one of the week's too (WI-178).
  const weekNow = isToday
    ? weekFact([...weekRows, ...(await routinesRead)], weekOf(today), today)
    : null;
  // The welcome is for a workspace that has never held anything. An owner whose day and week
  // happen to be empty (the last routine deleted, a quiet Saturday) keeps the usual Home; before
  // 2026-12-05 the welcome came back on such a day and went with the first goal. Asked only on
  // such a day: two short reads.
  const emptyNow =
    isToday && !routines && !blocks.length && !running && !weekRows.length;
  const firstRun = emptyNow && !(await everUsed(user));
  const passed = isToday
    ? blocks
        .filter(
          (b) =>
            !b.interviewRoundId && blockResolution(b, now) === 'not-recorded',
        )
        .sort((a, b) => +a.plannedStart - +b.plannedStart)
    : [];
  const hero =
    isToday && state
      ? homeHero({
          launcher: state.kind,
          passed,
          untimed,
          today,
          planned: goalsToday.planned,
        })
      : null;
  const banner = isToday
    ? doneBanner({
        blocks: blocks
          .filter((b) => !isExtraWork(b))
          .map((b) => ({
            id: b.id,
            title: b.title,
            status: b.status,
            completedAt: b.completedAt,
            weekGoalId: b.weekGoalId,
            minutes: recordedMinutes(b, now),
          })),
        goals: weekRows,
        now,
        today: goalsToday,
        week: weekNow,
      })
    : null;
  return {
    week: weekRows,
    // WI-156: the done times whose goal stays done offer no Not done.
    keepDone: keepDoneTimes(blocks, weekRows, {
      over: weekOver(weekOf(day), today),
      today,
      zone: user.timezone,
    }),
    untimed,
    jobSteps: jobStepsOfDay,
    reminders: remindersToday,
    goalsToday,
    // One count for the trail's line, bar, ticks and walker: its own stops (WI-170 audit).
    trail,
    hero,
    banner,
    user,
    now,
    today,
    day,
    bounds,
    isToday,
    generationError,
    yesterday,
    monday,
    plan,
    sessions,
    running,
    goals,
    routines,
    notes,
    blocks,
    launcherBlocks,
    targets,
    nearestGoal,
    shortGoal,
    facts,
    rounds,
    entries: agendaEntries(blocks, rounds),
    summary,
    state,
    launcherBlockId:
      state?.kind === 'running'
        ? (state.block?.id ?? null)
        : state?.kind === 'current' || state?.kind === 'next'
          ? state.block.id
          : null,
    // Until the first routine exists Today is a single card with one job.
    // Since WI-152 a goal with no time is no block: a day that has one is not a first run.
    firstRun,
    kinds: kindSuggestions(ownKindList, areasOf(user)),
    reviewed,
    closing,
    preview,
    closedPrint: reviewed && user.dayPrint !== false ? print(true) : null,
    livePrint: isToday && !reviewed ? print(false) : null,
  };
}
export type TodayView = Awaited<ReturnType<typeof todayPage>>;
