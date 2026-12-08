import 'server-only';
/** The Target card (WI-118): a goal the owner states, with its date and role if they said. */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { saveGoalIn } from '@/features/roadmap/service';
import { goalInput } from '@/features/roadmap/domain';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { changed, refused, when, type CardHandler } from './card';
import { newRequestId } from './reopen';

export const setGoal: CardHandler = {
  async prepare({ user, today, card }, raw) {
    const a = raw as {
      title: string;
      targetDate?: string;
      targetRole?: string;
    };
    if (a.targetDate && a.targetDate < today)
      return refused('That target date has passed.');
    // WI-150: one goal per target date. The audit found the same goal made twice in other
    // words; an active goal for that date (or with the same title) is edited, not repeated.
    const existing = await db().goal.findFirst({
      where: {
        userId: user.id,
        status: 'ACTIVE',
        OR: [
          { title: { equals: a.title.trim(), mode: 'insensitive' } },
          ...(a.targetDate ? [{ targetDate: new Date(a.targetDate) }] : []),
        ],
      },
      select: { title: true },
    });
    if (existing)
      return refused(
        `You already have this goal: “${existing.title}”. Edit it from Today instead of adding another.`,
      );
    return card(
      [
        a.title,
        a.targetDate ? `By ${when(a.targetDate, today)}` : 'No target date',
        ...(a.targetRole ? [`Role: ${a.targetRole}`] : []),
      ],
      { requestId: randomUUID() },
    );
  },
  async apply({ tx, user, today }, c) {
    const a = requestArgs.set_goal.parse(c.args);
    if (a.targetDate && a.targetDate < today) throw new Error(changed);
    const goal = await saveGoalIn(
      tx,
      user,
      goalInput.parse({
        title: a.title,
        category: 'Career',
        targetDate: a.targetDate ?? '',
        targetRole: a.targetRole ?? '',
      }),
    );
    return { kind: REQUEST_UNDO.set_goal, payload: { id: goal.id } };
  },
  reopen: newRequestId,
};
