import 'server-only';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { aiState } from '@/features/ai/service';
import { budgetLine } from '@/features/ai/domain';
import { targets } from '@/features/goals/service';

/**
 * What a roadmap week reads beside its items (WI-129, moved from the page). Since WI-158
 * (ARCH-6) the Targets come from the memoized `targets`, the kept cards are those of the week's
 * items only, an item form's links are read when it opens, and Grill Me's state streams on its
 * own (`grillState`).
 */
export async function weekPageReads(user: ScheduleUser, itemIds: string[]) {
  const [{ goals }, cards] = await Promise.all([
    targets(user),
    itemIds.length
      ? db().revisionCard.findMany({
          where: { userId: user.id, roadmapItemId: { in: itemIds } },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            roadmapItemId: true,
            question: true,
            change: true,
            points: true,
          },
        })
      : [],
  ]);
  return { goals, cards };
}

/**
 * Grill Me (WI-031): offered when the server has a key, the owner left it on, the provider check
 * holds, and the roadmap allows Study AI; then with the month's budget line. Null otherwise.
 */
export async function grillState(
  user: ScheduleUser,
  studyAi: boolean,
): Promise<{ budget: string } | null> {
  if (!studyAi) return null;
  const ai = await aiState(user);
  return ai.configured && ai.enabled && !ai.blocked
    ? { budget: budgetLine(ai.spent, ai.limit) }
    : null;
}
