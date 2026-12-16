import 'server-only';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { dayKey, hhmm } from '@/lib/time';
import { localTime } from '@/lib/validation';
import { shiftDay, weekOf } from '@/lib/day';
import { saveBlockIn } from '@/features/schedule/editing';
import { executeIn } from '@/features/execution/service';
import {
  doneRefused,
  workedMs,
  goalChangeRefused,
  goalKind,
  goalWeek,
  ownGoalInput,
  weekOver,
} from '@/features/week/domain';
import {
  addOwnGoalIn,
  logGoalWorkIn,
  pinGoalDayIn,
  removeWeekGoalIn,
} from '@/features/week/service';
import {
  endedAt,
  floorMinute,
  recordPast,
  resolveTarget,
  startOccurrenceIn,
  windowFields,
} from './service';

type Tx = Prisma.TransactionClient;
const date = (d: string) => new Date(d);
const blank = (v: unknown) => (v === '' || v == null ? undefined : v);
const OPEN = {
  in: ['PLANNED', 'IN_PROGRESS'] as ('PLANNED' | 'IN_PROGRESS')[],
};
/** The kind a block is given when the owner chose none: never a guess at DSA. */
const NO_KIND = 'OTHER';

/**
 * Every goal works the same way (WI-152, ADR-036): Start, Done and Move, whether it is a
 * Practice problem, a roadmap item or the owner's own words. A goal needs no time: starting
 * it makes today's occurrence (or uses the one already there), and work done away from the
 * timer is recorded on the day it was done. The records underneath are the ones Silsila
 * already keeps: a block for the occurrence, a session for the time, and for a counted goal
 * its logged units.
 */
async function ownedGoal(tx: Tx, userId: string, id: string) {
  const g = await tx.weekGoal.findFirst({
    where: { id, userId },
    include: { review: { select: { weekStart: true } } },
  });
  if (!g) throw new Error('Goal not found in your workspace.');
  return g;
}
const targetOf = (g: {
  dsaProblemId: string | null;
  roadmapItemId: string | null;
}) =>
  g.dsaProblemId
    ? `problem:${g.dsaProblemId}`
    : g.roadmapItemId
      ? `lesson:${g.roadmapItemId}`
      : null;

/** The open occurrences of a goal on one day: by the goal's link, or by its problem or item. */
function openOccurrences(
  tx: Tx,
  userId: string,
  g: { id: string; dsaProblemId: string | null; roadmapItemId: string | null },
  day: string,
) {
  return tx.timeBlock.findMany({
    where: {
      dailyPlan: { userId, date: date(day) },
      status: OPEN,
      ...(g.dsaProblemId
        ? { dsaProblemId: g.dsaProblemId }
        : g.roadmapItemId
          ? { roadmapItemId: g.roadmapItemId }
          : { weekGoalId: g.id }),
    },
    orderBy: { plannedStart: 'asc' },
    include: { sessions: { select: { startedAt: true, endedAt: true } } },
  });
}

/**
 * Start a goal now. A problem's or an item's goal starts as its problem or lesson does. The
 * owner's own goal starts its occurrence on today's plan, or a new one from now for the
 * goal's length. A session already running for the goal is returned as it is.
 */
export async function startGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      goalId: z.string().min(1),
      minutes: z.preprocess(
        blank,
        z.coerce.number().int().min(5).max(180).optional(),
      ),
    })
    .parse(raw);
  return locked(user.id, (tx) => startGoalIn(tx, user, input, now));
}
/** `startGoal` inside the caller's owner lock (WI-162: Rumi's Start). */
export async function startGoalIn(
  tx: Tx,
  user: ScheduleUser,
  input: { goalId: string; minutes?: number },
  now: Date,
) {
  const g = await ownedGoal(tx, user.id, input.goalId);
  if (g.completedAt) throw new UserError('This goal is already done.');
  const minutes = input.minutes ?? g.durationMinutes ?? 25;
  const target = targetOf(g);
  if (target)
    return startOccurrenceIn(
      tx,
      user,
      await resolveTarget(tx, user.id, target),
      minutes,
      now,
    );
  const running = await tx.actualSession.findFirst({
    where: { userId: user.id, endedAt: null, task: { weekGoalId: g.id } },
    select: { taskId: true },
  });
  if (running?.taskId) return { blockId: running.taskId, minutes };
  const today = dayKey(now, user.timezone);
  const [planned] = await openOccurrences(tx, user.id, g, today);
  let blockId = planned?.id;
  // A routine starts from its day's row; a day it has none is not its day (WI-180 review).
  if (!blockId && g.routineKey)
    throw new UserError('This routine has no day today. Start it on its day.');
  if (!blockId) {
    const start = floorMinute(now);
    const made = await saveBlockIn(
      tx,
      user,
      {
        title: g.title,
        category: g.category ?? NO_KIND,
        goalId: g.goalId ?? undefined,
        priority: 2,
        description: '',
        ...windowFields(
          start,
          new Date(+start + minutes * 60_000),
          user.timezone,
        ),
      },
      true,
    );
    await tx.timeBlock.update({
      where: { id: made.id },
      data: { weekGoalId: g.id },
    });
    blockId = made.id;
  }
  await executeIn(tx, user, blockId, 'start', '', now);
  return { blockId, minutes };
}

const finishInput = z.object({
  goalId: z.string().min(1),
  requestId: z.uuid(),
  /** Units done, for a counted goal. */
  count: z.preprocess(
    blank,
    z.coerce.number().int().min(1).max(1000).optional(),
  ),
  /** Time spent, when the owner says so; logged ending at `endLocal` (now unless given). */
  minutes: z.preprocess(
    blank,
    z.coerce.number().int().min(5).max(600).optional(),
  ),
  endLocal: z.preprocess(blank, localTime.optional()),
});

/**
 * Done, with or without the timer: the owner's own goal is finished, or units of a counted
 * one are ("2 of 5"). Today's occurrence is marked done, so the day's work stays recorded; a
 * counted goal stays open until its units are done. Time is logged only when it is given.
 * A problem's or an item's goal is recorded on its problem or topic instead.
 */
/** A goal's times today as one span: their lengths together, ending at the last end. */
function timedSpan(timed: { plannedStart: Date; plannedEnd: Date }[]) {
  if (!timed.length) return { start: null, end: null };
  const end = Math.max(...timed.map((b) => +b.plannedEnd));
  const length = timed.reduce(
    (n, b) => n + (+b.plannedEnd - +b.plannedStart),
    0,
  );
  return { start: new Date(end - length), end: new Date(end) };
}

export async function finishGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => finishGoalIn(tx, user, raw, now));
}
/** `finishGoal` inside the caller's owner lock (WI-162: Rumi's Done). */
export async function finishGoalIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now: Date,
) {
  const input = finishInput.parse(raw);
  const end = input.minutes ? endedAt(input.endLocal, user, now) : now;
  {
    const g = await ownedGoal(tx, user.id, input.goalId);
    if (goalKind(g) !== 'own')
      throw new UserError(
        'This goal follows its problem or topic. Record it there.',
      );
    const today = dayKey(now, user.timezone);
    // A week that ended, or a goal carried or dropped, keeps what it recorded (WI-156).
    const week = goalWeek(g);
    const refused = goalChangeRefused(g, 'done', {
      over: !!week && weekOver(week, today),
      today,
      zone: user.timezone,
    });
    if (refused) throw new UserError(refused);
    // A routine is done a day at a time (WI-180): each day's row has its own Done.
    if (g.routineKey)
      throw new UserError(
        'A routine is done a day at a time: press Done on that day’s row.',
      );
    // Done on its own day, once its time is over or work was recorded on it (WI-180, the
    // owner's rule of 2026-12-15). Minutes given with Done are the work.
    if (!g.target) {
      // A goal with only later days' times is for its first such day (WI-180 review).
      const times = await tx.timeBlock.findMany({
        where: {
          weekGoalId: g.id,
          status: { in: ['PLANNED', 'IN_PROGRESS'] },
        },
        include: { dailyPlan: true },
      });
      const timeDays = times
        .map((b) => b.dailyPlan.date.toISOString().slice(0, 10))
        .sort();
      const day = g.day
        ? g.day.toISOString().slice(0, 10)
        : timeDays.length && timeDays[0] > today
          ? timeDays[0]
          : null;
      // Today's times, the ones let go too (WI-182 walk-through: Skip, then Done on the goal,
      // finished an 11 PM goal in the morning).
      const timed = await tx.timeBlock.findMany({
        where: {
          weekGoalId: g.id,
          status: { in: ['PLANNED', 'IN_PROGRESS', 'SKIPPED'] },
          dailyPlan: { userId: user.id, date: new Date(today) },
        },
        include: { sessions: { select: { startedAt: true, endedAt: true } } },
      });
      if (
        timed.length &&
        timed.every((b) => b.status === 'SKIPPED') &&
        !input.minutes
      )
        throw new UserError(
          'Its time today was let go. Start it again to do it, or move it.',
        );
      const early = doneRefused(
        {
          day: day ?? (timed.length ? today : null),
          ...timedSpan(timed),
          // Minutes given with Done are work too.
          workedMs:
            timed.reduce((n, b) => n + workedMs(b.sessions, now), 0) +
            (input.minutes ?? 0) * 60_000,
        },
        now,
        user.timezone,
      );
      if (early) throw new UserError(early);
    }
    // A counted goal for a later day takes its units on that day (WI-180).
    if (g.target && g.day) {
      const later = doneRefused(
        { day: g.day.toISOString().slice(0, 10), end: null },
        now,
        user.timezone,
      );
      if (later) throw new UserError(later);
    }
    let progress: { done: number; target: number; left: number } | null = null;
    let added = 0;
    if (g.target) {
      if (!input.count) throw new UserError('Say how many you finished.');
      const logged = await logGoalWorkIn(
        tx,
        user,
        {
          goalId: g.id,
          count: input.count,
          requestId: input.requestId,
          day: today,
        },
        now,
      );
      progress = logged.progress;
      added = logged.added;
      // The same submission again: everything below was done the first time.
      if (!added)
        return { goalId: g.id, done: !progress.left, progress, added };
    } else if (g.completedAt)
      return { goalId: g.id, done: true, progress, added };
    else
      await tx.weekGoal.update({
        where: { id: g.id },
        data: { completedAt: now },
      });
    // Today's occurrences are done for today. A running session is stopped with it. One
    // more unit on a counted goal that still has units left does not close a time that has
    // not come and has no session on it (2026-12-05: "+1 done" at noon finished the 22:15
    // goal and the counts disagreed).
    const unitsLeft = !!g.target && !!progress?.left;
    for (const b of await openOccurrences(tx, user.id, g, today)) {
      if (unitsLeft && !b.sessions.length && +b.plannedStart > +now) continue;
      await tx.actualSession
        .updateMany({
          where: { taskId: b.id, endedAt: null },
          data: { endedAt: now },
        })
        .then(() =>
          tx.timeBlock.update({
            where: { id: b.id },
            data: { status: 'COMPLETED', completedAt: now, isOverride: true },
          }),
        );
    }
    if (input.minutes)
      await recordPast(
        tx,
        user,
        {
          title: g.title,
          category: g.category ?? NO_KIND,
          minutes: input.minutes,
          weekGoalId: g.id,
        },
        end,
      );
    return {
      goalId: g.id,
      done: g.target ? !progress!.left : true,
      progress,
      added,
    };
  }
}

/**
 * Move a goal to another day. What was done today stays on today: an occurrence with time on
 * it is closed as done for the day, an untouched one moves to the same time on the new day,
 * and the goal itself stays open there. A day after the goal's week carries it into that week.
 */
export async function moveGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => moveGoalIn(tx, user, raw, now));
}
/**
 * `moveGoal` inside the caller's owner lock (WI-162: Rumi's Move), with what it changed, so an
 * Undo can put the goal back: its day before, the times it moved (where they were) and the
 * times it closed for the day (their status before).
 */
export async function moveGoalIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now: Date,
) {
  const input = z
    .object({
      goalId: z.string().min(1),
      day: z.iso.date(),
      /** The day its time is on now, when that is not today (Goal's rows of later days). */
      from: z.preprocess((v) => v || undefined, z.iso.date().optional()),
    })
    .parse(raw);
  const today = dayKey(now, user.timezone);
  if (input.day <= today)
    throw new UserError('Choose a later day to move it to.');
  {
    const g = await ownedGoal(tx, user.id, input.goalId);
    if (g.completedAt) throw new UserError('This goal is already done.');
    // A routine moves a day at a time, from that day's row on Goal (WI-180 review).
    if (g.routineKey)
      throw new UserError(
        'A routine moves a day at a time: use Move this day on Goal.',
      );
    // A time on a later day moves from that day (WI-182 walk-through: "Moved to Sat" left a
    // Friday goal on Friday, because only today's times were looked for).
    const from =
      input.from && input.from >= today
        ? input.from
        : g.day
          ? g.day.toISOString().slice(0, 10)
          : today;
    const before = {
      day: g.day ? g.day.toISOString().slice(0, 10) : null,
      moved: [] as {
        id: string;
        day: string;
        endDay: string;
        startLocal: string;
        endLocal: string;
      }[],
      closed: [] as { id: string; status: string }[],
    };
    let moved = 0;
    for (const b of await openOccurrences(tx, user.id, g, from)) {
      if (b.sessions.some((s) => !s.endedAt))
        throw new UserError(
          'Pause the running session before moving the goal.',
        );
      if (b.sessions.length) {
        before.closed.push({ id: b.id, status: b.status });
        await tx.timeBlock.update({
          where: { id: b.id },
          data: { status: 'COMPLETED', completedAt: now, isOverride: true },
        });
        continue;
      }
      before.moved.push({
        id: b.id,
        day: dayKey(b.plannedStart, user.timezone),
        endDay: dayKey(b.plannedEnd, user.timezone),
        startLocal: hhmm(b.plannedStart, user.timezone),
        endLocal: hhmm(b.plannedEnd, user.timezone),
      });
      const overnight =
        dayKey(b.plannedEnd, user.timezone) >
        dayKey(b.plannedStart, user.timezone);
      await saveBlockIn(
        tx,
        user,
        {
          id: b.id,
          title: b.title,
          description: b.description ?? '',
          category: b.category,
          goalId: b.goalId ?? '',
          priority: b.priority,
          day: input.day,
          startLocal: hhmm(b.plannedStart, user.timezone),
          endDay: overnight ? shiftDay(input.day, 1) : input.day,
          endLocal: hhmm(b.plannedEnd, user.timezone),
        },
        true,
        b.updatedAt.toISOString(),
      );
      moved += 1;
    }
    const goal = await pinGoalDayIn(tx, user, g.id, input.day, now);
    return {
      goalId: goal.id,
      day: input.day,
      carried: goal.id !== g.id,
      moved,
      before,
    };
  }
}

/**
 * Moves one day of a routine's goal to a later day of its week, at the same time (WI-180, the
 * owner's ask: a routine's day moves like any goal). It is the goal's one move of the week
 * (`countMoveIn`, through `saveBlockIn`). Under the owner lock.
 */
export async function moveRoutineDay(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({ blockId: z.string().min(1), day: z.iso.date() })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const b = await tx.timeBlock.findFirst({
      where: { id: input.blockId, dailyPlan: { userId: user.id } },
      include: { dailyPlan: true, sessions: { select: { id: true } } },
    });
    if (!b || !b.weekGoalId) throw new Error('This day no longer exists.');
    const from = b.dailyPlan.date.toISOString().slice(0, 10);
    const today = dayKey(now, user.timezone);
    if (
      input.day <= from ||
      input.day < today ||
      weekOf(input.day) !== weekOf(from)
    )
      throw new UserError('Choose a later day of this week.');
    if (b.status !== 'PLANNED' || b.sessions.length)
      throw new UserError('Only a day not started yet moves.');
    const overnight =
      dayKey(b.plannedEnd, user.timezone) >
      dayKey(b.plannedStart, user.timezone);
    await saveBlockIn(
      tx,
      user,
      {
        id: b.id,
        title: b.title,
        description: b.description ?? '',
        category: b.category,
        goalId: b.goalId ?? '',
        priority: b.priority,
        day: input.day,
        startLocal: hhmm(b.plannedStart, user.timezone),
        endDay: overnight ? shiftDay(input.day, 1) : input.day,
        endLocal: hhmm(b.plannedEnd, user.timezone),
      },
      true,
      b.updatedAt.toISOString(),
    );
    return { day: input.day };
  });
}

const dayGoalInput = ownGoalInput.extend({
  day: z.preprocess(blank, z.iso.date().optional()),
  /** A time makes an occurrence on the day; none leaves the goal for any time that day. */
  startLocal: z.preprocess(blank, localTime.optional()),
  allowOverlap: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
  /** "Add and start": the goal starts at once. */
  start: z.preprocess((v) => v === '1' || v === true, z.boolean()),
});

/**
 * "Add a goal" for a day. A title is enough: no target, no roadmap, no kind and no time are
 * needed. With a time it gets its occurrence on that day; without one it waits on that day
 * until it is started or done. `start` begins it at once.
 */
export async function addDayGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = dayGoalInput.parse(raw);
  const today = dayKey(now, user.timezone);
  const day = input.day ?? today;
  if (input.start && day !== today)
    throw new UserError('A goal can only start now when it is for today.');
  // A past day keeps what it always could (the day's review and Log time need it): a goal at
  // the time it was planned for. It is that day's alone, never one of a week's goals.
  if (day < today) {
    if (!input.startLocal)
      throw new UserError('A past day needs the time the goal was for.');
    const past = await locked(user.id, (tx) =>
      saveBlockIn(
        tx,
        user,
        {
          title: input.title,
          category: input.category ?? NO_KIND,
          goalId: input.goalId ?? undefined,
          priority: 2,
          description: '',
          ...timedWindow(day, input.startLocal!, input.durationMinutes ?? 30),
        },
        input.allowOverlap,
      ),
    );
    return {
      goalId: null,
      blockId: past.id as string | undefined,
      started: false,
      title: input.title,
    };
  }
  return locked(user.id, (tx) => addDayGoalIn(tx, user, input, now));
}
/**
 * `addDayGoal` for today or a later day, inside the caller's owner lock (WI-162: Rumi's "add a
 * goal"). A past day is the page's alone (`addDayGoal`).
 */
export async function addDayGoalIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now: Date,
) {
  const input = dayGoalInput.parse(raw);
  const today = dayKey(now, user.timezone);
  const day = input.day ?? today;
  if (day < today) throw new UserError('That day has passed.');
  if (input.start && day !== today)
    throw new UserError('A goal can only start now when it is for today.');
  {
    const timed = !!input.startLocal && !input.start;
    const goal = await addOwnGoalIn(
      tx,
      user,
      {
        ...input,
        weekStart: weekOf(day),
        // An occurrence holds the day of a timed goal; an untimed one waits on its day.
        day: timed ? undefined : day,
      },
      now,
    );
    let blockId: string | undefined;
    if (timed) {
      const minutes = input.durationMinutes ?? 30;
      const made = await saveBlockIn(
        tx,
        user,
        {
          title: goal.title,
          category: goal.category ?? NO_KIND,
          goalId: goal.goalId ?? undefined,
          priority: 2,
          description: '',
          ...timedWindow(day, input.startLocal!, minutes),
        },
        input.allowOverlap,
      );
      await tx.timeBlock.update({
        where: { id: made.id },
        data: { weekGoalId: goal.id },
      });
      blockId = made.id;
    }
    if (input.start)
      blockId = (await startGoalIn(tx, user, { goalId: goal.id }, now)).blockId;
    return {
      goalId: goal.id as string | null,
      blockId,
      started: input.start,
      title: goal.title,
    };
  }
}

/**
 * "Add to a day": one of the week's goals goes on a day of its week. With a time it gets an
 * occurrence there (a block that names the goal, or its problem or lesson); without one it
 * waits on that day. Scheduled on three days it is still one goal.
 */
export async function scheduleGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      goalId: z.string().min(1),
      day: z.iso.date(),
      startLocal: z.preprocess(blank, localTime.optional()),
      minutes: z.preprocess(
        blank,
        z.coerce.number().int().min(5).max(600).optional(),
      ),
      allowOverlap: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
    })
    .parse(raw);
  if (input.day < dayKey(now, user.timezone))
    throw new UserError('Choose today or a later day.');
  return locked(user.id, async (tx) => {
    const g = await ownedGoal(tx, user.id, input.goalId);
    if (g.completedAt) throw new UserError('This goal is already done.');
    if (!input.startLocal) {
      await pinGoalDayIn(tx, user, g.id, input.day, now);
      return { goalId: g.id, day: input.day, blockId: undefined };
    }
    const week = g.weekStart?.toISOString().slice(0, 10);
    if (week && (input.day < week || input.day >= shiftDay(week, 7)))
      throw new UserError('Choose a day in the goal’s week.');
    const target = targetOf(g);
    const t = target ? await resolveTarget(tx, user.id, target) : null;
    const made = await saveBlockIn(
      tx,
      user,
      {
        title: t?.title.slice(0, 160) ?? g.title,
        category: t?.category ?? g.category ?? NO_KIND,
        goalId: g.goalId ?? undefined,
        priority: 2,
        description: '',
        ...timedWindow(
          input.day,
          input.startLocal,
          input.minutes ?? g.durationMinutes ?? 30,
        ),
        ...(t ? { target: t.target } : {}),
      },
      input.allowOverlap,
    );
    if (!t)
      await tx.timeBlock.update({
        where: { id: made.id },
        data: { weekGoalId: g.id },
      });
    return { goalId: g.id, day: input.day, blockId: made.id };
  });
}

/** A window of `minutes` from a local time on a day; it may end on the next day. */
function timedWindow(day: string, startLocal: string, minutes: number) {
  const [h, m] = startLocal.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    day,
    startLocal,
    endDay: total >= 1440 ? shiftDay(day, 1) : day,
    endLocal: `${pad(Math.floor((total % 1440) / 60))}:${pad(total % 60)}`,
  };
}

/**
 * Undo of goals Rumi added (WI-162, audit J): each goes, with its planned times, only while it
 * is as it was added: not done, no units logged, never started, its time not changed since
 * (`version`, the time's `updatedAt` when Rumi added it). The rest stay, and the words say so.
 */
export async function removeAddedGoalsIn(
  tx: Tx,
  user: ScheduleUser,
  goals: { goalId: string; blockId?: string; version?: string }[],
  now: Date,
) {
  let removed = 0;
  let kept = 0;
  for (const p of goals) {
    const g = await tx.weekGoal.findFirst({
      where: { id: p.goalId, userId: user.id },
      select: { completedAt: true, _count: { select: { entries: true } } },
    });
    if (!g) continue;
    const touched = await tx.timeBlock.count({
      where: {
        weekGoalId: p.goalId,
        dailyPlan: { userId: user.id },
        OR: [
          { sessions: { some: {} } },
          { status: { notIn: ['PLANNED', 'CANCELLED'] } },
        ],
      },
    });
    const block = p.blockId
      ? await tx.timeBlock.findFirst({
          where: { id: p.blockId, dailyPlan: { userId: user.id } },
          select: { updatedAt: true },
        })
      : null;
    if (
      g.completedAt ||
      g._count.entries ||
      touched ||
      (block && p.version && block.updatedAt.toISOString() !== p.version)
    ) {
      kept += 1;
      continue;
    }
    await removeWeekGoalIn(tx, user, p.goalId, now);
    removed += 1;
  }
  if (!removed && kept)
    throw new UserError(
      'It was started or changed since, so Undo leaves it. Remove it on Goal if you want it gone.',
    );
  return { removed, kept };
}

/**
 * Undo of Rumi's Move (WI-162): the goal goes back to its day, its times back to where they
 * were, and the times the Move closed for the day back to their status. Refused once the goal
 * is done, or a moved time was started or changed since.
 */
export async function moveGoalBackIn(
  tx: Tx,
  user: ScheduleUser,
  p: {
    goalId: string;
    day: string | null;
    moved: {
      id: string;
      day: string;
      endDay: string;
      startLocal: string;
      endLocal: string;
      version: string;
    }[];
    closed: { id: string; status: string }[];
  },
) {
  const g = await ownedGoal(tx, user.id, p.goalId);
  if (g.completedAt) throw new UserError('This goal is done, so it stays.');
  for (const m of p.moved) {
    const b = await tx.timeBlock.findFirst({
      where: { id: m.id, dailyPlan: { userId: user.id } },
      include: { sessions: { select: { id: true } } },
    });
    if (
      !b ||
      b.status !== 'PLANNED' ||
      b.sessions.length ||
      b.updatedAt.toISOString() !== m.version
    )
      throw new UserError(
        'Its time was started or changed since, so Undo leaves it. Move it on Goal.',
      );
    await saveBlockIn(
      tx,
      user,
      {
        id: b.id,
        title: b.title,
        description: b.description ?? '',
        category: b.category,
        goalId: b.goalId ?? '',
        priority: b.priority,
        day: m.day,
        startLocal: m.startLocal,
        endDay: m.endDay,
        endLocal: m.endLocal,
      },
      true,
      b.updatedAt.toISOString(),
    );
  }
  for (const c of p.closed)
    await tx.timeBlock.updateMany({
      where: { id: c.id, dailyPlan: { userId: user.id } },
      data: {
        status: c.status as 'PLANNED' | 'IN_PROGRESS',
        completedAt: null,
      },
    });
  await tx.weekGoal.update({
    where: { id: g.id },
    data: { day: p.day ? new Date(p.day) : null },
  });
}
