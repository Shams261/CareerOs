import 'server-only';
/**
 * This week's goals in one press (WI-162, Part 7: "is hafte ke teen goal set karo: A, B, C").
 * Each through the Goal page's own add (`addOwnGoalIn`), all in one transaction; one Undo
 * removes them all while untouched. Refused when the week would list more than seven.
 */
import { weekOf } from '@/lib/day';
import { db } from '@/server/db';
import { addOwnGoalIn } from '@/features/week/service';
import { MAX_WEEK_GOALS, inWeek } from '@/features/week/domain';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { refused, when, type CardHandler, type Tx } from './card';

const listed = (
  userId: string,
  week: string,
  client: Pick<Tx, 'weekGoal'> = db(),
) =>
  client.weekGoal.count({ where: { ...inWeek(userId, week), listed: true } });

export const addGoals: CardHandler = {
  async prepare({ user, today, card }, raw) {
    const { goals } = requestArgs.add_goals.parse(raw);
    if (goals.some((g) => g.day && g.day < today))
      return refused('A goal is for today or a later day.');
    const week = weekOf(today);
    if (goals.some((g) => g.day && weekOf(g.day) !== week))
      return refused('This card adds goals to this week only.');
    const have = await listed(user.id, week);
    if (have + goals.length > MAX_WEEK_GOALS)
      return refused(
        `This week lists ${have} of ${MAX_WEEK_GOALS} goals, so ${goals.length} more do not fit. Say which to leave out, or remove one on Goal first.`,
      );
    const lines = goals.map((g) =>
      g.day ? `${g.title} · ${when(g.day, today)}` : g.title,
    );
    // A card holds six lines: up to five goals one a line, more as one line.
    return card(
      [
        `${goals.length === 1 ? '1 goal' : `${goals.length} goals`} for this week`,
        ...(lines.length <= 5 ? lines : [lines.join('; ').slice(0, 300)]),
      ],
      { week },
    );
  },
  async apply({ tx, user, now, today }, c) {
    const { goals } = requestArgs.add_goals.parse(c.args);
    const week = weekOf(today);
    if ((await listed(user.id, week, tx)) + goals.length > MAX_WEEK_GOALS)
      throw new Error(
        `This week already lists ${MAX_WEEK_GOALS} goals. Remove one on Goal first.`,
      );
    const ids: string[] = [];
    for (const g of goals) {
      const made = await addOwnGoalIn(
        tx,
        user,
        { title: g.title, weekStart: week, day: g.day },
        now,
      );
      ids.push(made.id);
    }
    return {
      kind: REQUEST_UNDO.add_goals,
      payload: { goals: ids.map((goalId) => ({ goalId })) },
    };
  },
};
