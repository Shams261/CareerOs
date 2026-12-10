import 'server-only';
/**
 * Done by words (WI-162, Part 7): the owner's own goal, through Home's Done (`finishGoalIn`,
 * WI-156's rules). A counted goal takes its units on a card (`add_units`); a problem's or an
 * item's goal is recorded there. Undo is Not done, on the day it was done.
 */
import { randomUUID } from 'node:crypto';
import { finishGoalIn } from '@/features/quicklog/goals';
import { WRITE_UNDO, finishGoalArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const finishGoal: WriteHandler = {
  async run({ tx, user, now }, args) {
    const a = finishGoalArgs.parse(args);
    const g = await tx.weekGoal.findFirst({
      where: { id: a.goalId, userId: user.id },
      select: { title: true, target: true, completedAt: true },
    });
    if (!g) return refused('That goal is not one of the owner’s.');
    if (g.completedAt) return refused('That goal is already done.');
    if (g.target)
      return refused(
        'That goal counts units: offer add_units with how many were done.',
      );
    await finishGoalIn(
      tx,
      user,
      { goalId: a.goalId, requestId: randomUUID(), minutes: a.minutes },
      now,
    );
    return {
      result: { done: true, finished: g.title },
      action: action('finish_goal', 'Done', g.title, {
        kind: WRITE_UNDO.finish_goal,
        payload: { goalId: a.goalId },
      }),
    };
  },
};
