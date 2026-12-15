'use server';
import { z } from 'zod';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import {
  addLinkedGoal,
  pinGoalDay,
  removeWeekGoal,
  setWeekGoalDone,
  settleGoal,
  settleWeek,
  setBigThree,
  addBigThree,
} from './service';
import { closeWeekWindow } from './close';

const perform = (
  work: () => Promise<string | { message: string; undo?: ActionState['undo'] }>,
) => runAction(work, { area: 'week' });
const id = (form: FormData) => z.string().min(1).parse(form.get('id'));

/**
 * "Add to this week" on a problem or a roadmap item. A second press is told so plainly, as the
 * button's own answer, never as a warning over another message (WI-158, UX-7).
 */
export async function addLinkedGoalAction(_s: ActionState, form: FormData) {
  return perform(async () => {
    const goal = await addLinkedGoal(
      await owner(),
      Object.fromEntries(form),
      new Date(),
      'answer',
    );
    return goal.already
      ? 'Already in this week.'
      : 'Added to this week’s goals.';
  });
}

/** One change to a goal of the week: done, not done, removed, or put on a day. */
export async function weekGoalAction(_s: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const op = z
      .enum(['done', 'undo', 'remove', 'day', 'anyday', 'big', 'unbig'])
      .parse(form.get('op'));
    // The week's Big 3 (WI-179): a star on, or off.
    if (op === 'big' || op === 'unbig') {
      await setBigThree(user, id(form), op === 'big');
      return op === 'big'
        ? 'Made one of this week’s Big 3.'
        : 'Taken off the Big 3.';
    }
    if (op === 'remove') {
      const g = await removeWeekGoal(user, id(form));
      // WI-167 (T1-9): Goal's Remove has the Undo Home's has.
      return {
        message: `Removed: ${g.title}.`,
        undo: { kind: 'restore-week-goal', payload: g.undo },
      };
    }
    if (op === 'day') {
      const day = z.iso.date().parse(form.get('day'));
      await pinGoalDay(user, { goalId: id(form), day });
      // Said as what happened, with the day (WI-167, T1-15): it was moved, not added.
      return `Moved to ${weekdayDate(day)}.`;
    }
    if (op === 'anyday') {
      await pinGoalDay(user, { goalId: id(form), day: '' });
      return 'Left for any day this week.';
    }
    await setWeekGoalDone(user, id(form), op === 'done');
    return op === 'done' ? 'Goal done.' : 'Back to open.';
  });
}

/** Carry or Drop, for one goal of a week that ended or for all that are left. */
export async function settleAction(_s: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const decision = z.enum(['carry', 'drop']).parse(form.get('decision'));
    const one = form.get('id');
    if (one) {
      const g = await settleGoal(user, String(one), decision);
      // The same answer from a tab left open is told as it stands (WI-167, T1-6); the other
      // answer is refused by the service in words.
      const already = 'already' in g && g.already;
      if (decision === 'drop') return already ? 'Already dropped.' : 'Dropped.';
      // On a Sunday evening, Close the week carries a goal to next week (WI-157).
      const to = g.weekStart?.toISOString().slice(0, 10);
      const where =
        to && to > closeWeekWindow(new Date(), user.timezone).thisWeek
          ? 'next week'
          : 'this week';
      return already ? `Already carried to ${where}.` : `Carried to ${where}.`;
    }
    const n = await settleWeek(
      user,
      z.iso.date().parse(form.get('weekStart')),
      decision,
    );
    return decision === 'carry'
      ? `${plural(n, 'goal')} carried to this week.`
      : `${plural(n, 'goal')} dropped.`;
  });
}

/** A goal typed into an empty Big 3 place (WI-181). */
export async function addBigThreeAction(_s: ActionState, form: FormData) {
  return perform(async () => {
    const g = await addBigThree(await owner(), Object.fromEntries(form));
    return `Big 3: ${g.title}.`;
  });
}
