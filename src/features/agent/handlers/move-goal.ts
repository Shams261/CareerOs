import 'server-only';
/**
 * Move by words (WI-162, Part 7): Goal's own Move (`moveGoalIn`) to a later day of the goal's
 * week; what was done today stays on today. Into next week is the Goal page's Move (it carries
 * the goal, which Undo could not take back). Undo puts the goal and its times back.
 */
import { weekdayDate } from '@/lib/time';
import { weekOf } from '@/lib/day';
import { moveGoalIn } from '@/features/quicklog/goals';
import { WRITE_UNDO, moveGoalArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const moveGoal: WriteHandler = {
  async run({ tx, user, now, today }, args) {
    const a = moveGoalArgs.parse(args);
    const g = await tx.weekGoal.findFirst({
      where: { id: a.goalId, userId: user.id },
      select: { title: true, weekStart: true },
    });
    if (!g) return refused('That goal is not one of the owner’s.');
    const week = g.weekStart
      ? g.weekStart.toISOString().slice(0, 10)
      : weekOf(today);
    if (weekOf(a.day) !== week)
      return refused(
        'Rumi moves a goal within its own week. Into next week, use Move on Goal.',
      );
    const moved = await moveGoalIn(tx, user, a, now);
    const versions = await tx.timeBlock.findMany({
      where: { id: { in: moved.before.moved.map((m) => m.id) } },
      select: { id: true, updatedAt: true },
    });
    const version = (id: string) =>
      versions.find((v) => v.id === id)!.updatedAt.toISOString();
    return {
      result: { done: true, moved: g.title, to: a.day },
      action: action(
        'move_goal',
        'Moved',
        `${weekdayDate(a.day)} · ${g.title}`,
        {
          kind: WRITE_UNDO.move_goal,
          payload: {
            goalId: moved.goalId,
            day: moved.before.day,
            moved: moved.before.moved.map((m) => ({
              ...m,
              version: version(m.id),
            })),
            closed: moved.before.closed.filter(
              (c) => c.status === 'PLANNED' || c.status === 'IN_PROGRESS',
            ),
          },
        },
      ),
    };
  },
};
