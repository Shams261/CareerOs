import 'server-only';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { dayKey } from '@/lib/time';
import { leadGoal } from './lead';

/**
 * The owner's Targets and the one that is active (WI-152): the same answer for Today, Goal and
 * Rumi (`leadGoal`). Since WI-178 the active one is the long-term goal, and the owner may set a
 * short-term goal beside it (`shortGoalId`); the short one is never chosen as the long one. A
 * read-only snapshot; every write drops it.
 */
export const targets = (user: ScheduleUser, now = new Date()) => {
  const today = dayKey(now, user.timezone);
  return memo(user.id, `targets:${today}`, async () => {
    const [owner, goals] = await Promise.all([
      db().user.findUnique({
        where: { id: user.id },
        select: { activeGoalId: true, shortGoalId: true },
      }),
      db().goal.findMany({
        where: { userId: user.id },
        orderBy: [{ status: 'asc' }, { priority: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    const chosenId = owner?.activeGoalId ?? null;
    const short =
      goals.find((g) => g.id === owner?.shortGoalId && g.status === 'ACTIVE') ??
      null;
    const long = goals.filter((g) => g.id !== short?.id);
    return {
      goals,
      chosenId,
      lead: leadGoal(long, today, chosenId),
      short,
    };
  });
};

/** The active Target alone, as Rumi is told it. */
export async function activeTarget(user: ScheduleUser, now = new Date()) {
  const { lead } = await targets(user, now);
  return lead
    ? {
        title: lead.title,
        targetDate: lead.targetDate?.toISOString().slice(0, 10) ?? null,
        targetRole: lead.targetRole,
      }
    : null;
}

/**
 * The owner chooses which Target is the active one; an empty id goes back to the nearest
 * upcoming one. Only an active Target of the owner's own can be chosen.
 */
export async function setActiveTarget(user: ScheduleUser, goalId: string) {
  return locked(user.id, async (tx) => {
    if (goalId) {
      const goal = await tx.goal.findFirst({
        where: { id: goalId, userId: user.id },
        select: { status: true },
      });
      if (!goal) throw new Error('Target not found in your workspace.');
      if (goal.status !== 'ACTIVE')
        throw new UserError(
          'Only an active target can be the one you work toward.',
        );
    }
    await tx.user.update({
      where: { id: user.id },
      data: { activeGoalId: goalId || null },
    });
  });
}
