'use server';
import { overlapNote } from '@/features/schedule/editing';
import { redirect } from 'next/navigation';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { dayKey } from '@/lib/time';
import { syncSoon } from '@/features/calendar/background';
import { ladderState, solvedText } from '@/features/dsa/domain';
import { logWork, quickAttempt, startTarget } from './service';
import {
  addDayGoal,
  finishGoal,
  moveGoal,
  moveRoutineDay,
  scheduleGoal,
  startGoal,
} from './goals';
import { progressWords } from '@/features/week/domain';
import { addLinkedGoal, addOwnGoal } from '@/features/week/service';
import { UserError } from '@/lib/action-error';
import { weekOf } from '@/lib/day';
import { weekdayDate } from '@/lib/time';
import { clockOf, to24 } from '@/lib/time-input';

const perform = (work: () => Promise<string>) =>
  runAction(work, {
    area: 'quicklog',
    // The block is saved; Google Calendar catches up after the response (ADR-010).
    after: async () => syncSoon(await owner()),
  });

/** Start now from a problem or a lesson, and open Focus already running. */
export async function startTargetAction(_state: ActionState, form: FormData) {
  let to = '';
  // The redirect stays outside `perform`, which would catch it; a refusal (another session
  // is running) shows beside the button instead.
  const started = await perform(async () => {
    const run = await startTarget(await owner(), Object.fromEntries(form));
    to = `/focus?block=${encodeURIComponent(run.blockId)}&minutes=${run.minutes}`;
    return 'Started.';
  });
  if (!started.ok) return started;
  redirect(to);
}

/** "How did it go?" in one tap: the attempt and its minutes; the first one sets the revisions. */
export async function quickAttemptAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const attempt = await quickAttempt(user, Object.fromEntries(form));
    const problem = await db().dsaProblem.findFirst({
      where: { id: attempt.problemId, userId: user.id },
    });
    const time = attempt.durationMinutes
      ? ` · ${attempt.durationMinutes} min`
      : '';
    const said = `Saved: ${solvedText[attempt.solvedIndependently]}${time}.`;
    if (!problem) return said;
    // The next revision still to complete, when its day is ahead (ADR-038).
    const today = dayKey(new Date(), user.timezone);
    const open = ladderState(problem, today).steps.find((s) => !s.done);
    return open && open.day > today
      ? `${said} Revision ${open.n} on ${weekdayDate(open.day)}.`
      : said;
  });
}

/** "Log what I did": work already done, as a completed block with its time. */
export async function logWorkAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await logWork(await owner(), Object.fromEntries(form));
    return `Logged ${Number(form.get('minutes'))} min · ${String(form.get('title') ?? '').trim()}.`;
  });
}

const focusUrl = (run: { blockId: string; minutes: number }) =>
  `/focus?block=${encodeURIComponent(run.blockId)}&minutes=${run.minutes}`;

/**
 * "Add a goal" (WI-152): a title is enough. "Add and start" opens Focus already running; a
 * refusal (another session is running) shows beside the button and the goal is not added.
 */
export async function addGoalAction(_state: ActionState, form: FormData) {
  let to = '';
  const added = await perform(async () => {
    const made = await addDayGoal(await owner(), Object.fromEntries(form));
    if (made.started && made.blockId)
      to = focusUrl({
        blockId: made.blockId,
        minutes: Number(form.get('durationMinutes')) || 25,
      });
    return `Added: ${made.title}.`;
  });
  if (!added.ok || !to) return added;
  redirect(to);
}

/**
 * The Goal page's one add box (2026-12-05): a goal for the week shown, on a day or on any day.
 * A time needs a day. When the week's seven are chosen, a goal for a day is still taken, as
 * that day's alone.
 */
export async function addBoardGoalAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const data = Object.fromEntries(form);
    let day = String(form.get('day') ?? '');
    // A time with "Any day" means today, while the week shown is this one.
    if (!day && form.get('startLocal')) {
      const today = dayKey(new Date(), user.timezone);
      if (weekOf(today) !== String(form.get('weekStart') ?? ''))
        throw new UserError('Choose a day for that time.');
      day = today;
    }
    if (!day) {
      const g = await addOwnGoal(user, { ...data, day: undefined });
      return `Added: ${g.title}.`;
    }
    const made = await addDayGoal(user, { ...data, day });
    return `Added: ${made.title}.${await overlapNote(user.id, made.blockId, user.timezone)}`;
  });
}

/** Start one of the goals now, and open Focus already running. */
export async function startGoalAction(_state: ActionState, form: FormData) {
  let to = '';
  const started = await perform(async () => {
    to = focusUrl(await startGoal(await owner(), Object.fromEntries(form)));
    return 'Started.';
  });
  if (!started.ok) return started;
  redirect(to);
}

/** Done, with or without the timer; a counted goal takes how many. */
export async function finishGoalAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const done = await finishGoal(await owner(), Object.fromEntries(form));
    const unit = String(form.get('unit') ?? '') || null;
    // The day's card says what was done, once, by name; this is only the press's answer.
    if (!done.progress) return 'Done.';
    const words = progressWords(done.progress, unit);
    return done.done ? `Done: ${words}.` : `Saved: ${words}.`;
  });
}

/** Move a goal to another day; what was done today stays on today. */
export async function moveGoalAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const moved = await moveGoal(await owner(), Object.fromEntries(form));
    return moved.carried
      ? `Carried to next week, on ${weekdayDate(moved.day)}.`
      : `Moved to ${weekdayDate(moved.day)}.`;
  });
}

/** One day of a routine's goal to a later day of its week (WI-180). */
export async function moveRoutineDayAction(
  _state: ActionState,
  form: FormData,
) {
  return perform(async () => {
    const moved = await moveRoutineDay(await owner(), Object.fromEntries(form));
    return `Moved to ${weekdayDate(moved.day)}.`;
  });
}

/** "Add to a day": with a time it is on that day's plan, without one it waits there. */
export async function scheduleGoalAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const planned = await scheduleGoal(user, Object.fromEntries(form));
    const at = String(form.get('startLocal') ?? '');
    return `On ${weekdayDate(planned.day)}${at ? ` at ${clockOf(to24(at) ?? at)}` : ''}.${await overlapNote(user.id, planned.blockId, user.timezone)}`;
  });
}

/**
 * "Add to this week" on a roadmap item or a lesson (WI-159, the owner's decision 4): the one way
 * to make it a goal, with a day and a time if the owner gives them. A time needs a day; the
 * goal is the week's linked goal, and the time is its occurrence on that day. A second press
 * says so plainly (WI-158).
 */
export async function addToWeekAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const day = String(form.get('day') ?? '');
    const at = String(form.get('startLocal') ?? '');
    if (at && !day) throw new UserError('Choose a day for that time.');
    const goal = await addLinkedGoal(
      user,
      { target: form.get('target'), ...(day ? { day } : {}) },
      new Date(),
      'answer',
    );
    if (goal.already) return 'Already in this week.';
    if (at)
      await scheduleGoal(user, {
        goalId: goal.id,
        day,
        startLocal: at,
        minutes: form.get('minutes') || undefined,
        allowOverlap: true,
      });
    if (!day) return 'Added to this week.';
    return `Added to this week, on ${weekdayDate(day)}${at ? ` at ${clockOf(to24(at) ?? at)}` : ''}.`;
  });
}
