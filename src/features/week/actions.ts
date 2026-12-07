'use server';
import { z } from 'zod';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { plural } from '@/lib/copy';
import {
  addLinkedGoal,
  pinGoalDay,
  removeWeekGoal,
  setWeekGoalDone,
  settleGoal,
  settleWeek,
} from './service';
import { closeWeekWindow } from './close';

const perform = (work: () => Promise<string>) =>
  runAction(work, { area: 'week' });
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
      .enum(['done', 'undo', 'remove', 'day', 'anyday'])
      .parse(form.get('op'));
    if (op === 'remove') {
      const g = await removeWeekGoal(user, id(form));
      return `Removed: ${g.title}.`;
    }
    if (op === 'day' || op === 'anyday') {
      await pinGoalDay(user, {
        goalId: id(form),
        day: op === 'day' ? form.get('day') : '',
      });
      return op === 'day'
        ? 'Added to that day.'
        : 'Left for any day this week.';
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
      if (decision === 'drop') return 'Dropped.';
      // On a Sunday evening, Close the week carries a goal to next week (WI-157).
      const to = g.weekStart?.toISOString().slice(0, 10);
      return to && to > closeWeekWindow(new Date(), user.timezone).thisWeek
        ? 'Carried to next week.'
        : 'Carried to this week.';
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
