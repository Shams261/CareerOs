import 'server-only';
/**
 * Units of a counted goal (WI-162, Part 7: "+1 on my reading goal", "2 problems ho gaye"), on a
 * card: units are append-only, so there is no Undo and the card says so. The goal's own writer
 * (`logGoalWorkIn`) with the card's request id, so a second press writes nothing.
 */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { logGoalWorkIn } from '@/features/week/service';
import { requestArgs } from '../request-domain';
import { refused, type CardHandler } from './card';
import { newRequestId } from './reopen';

export const addUnits: CardHandler = {
  async prepare({ user, card }, raw) {
    const a = requestArgs.add_units.parse(raw);
    const g = await db().weekGoal.findFirst({
      where: { id: a.goalId, userId: user.id },
      select: { title: true, target: true, targetUnit: true },
    });
    if (!g) return refused('That goal is not one of the owner’s.');
    if (!g.target)
      return refused('That goal does not count units: use finish_goal.');
    return card(
      [
        `+${a.count}${g.targetUnit ? ` ${g.targetUnit}` : ''} · ${g.title}`,
        `Of ${g.target}`,
      ],
      { requestId: randomUUID() },
    );
  },
  async apply({ tx, user, now, today }, c) {
    const a = requestArgs.add_units.parse(c.args);
    await logGoalWorkIn(
      tx,
      user,
      {
        goalId: a.goalId,
        count: a.count,
        requestId: c.snapshot.requestId ?? randomUUID(),
        day: today,
      },
      now,
    );
    return null;
  },
  reopen: newRequestId,
};
