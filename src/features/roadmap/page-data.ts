import 'server-only';
import type { ScheduleUser } from '@/server/lock';
import { aiState } from '@/features/ai/service';
import { budgetLine } from '@/features/ai/domain';
import { targets } from '@/features/goals/service';

/**
 * What a roadmap part reads beside its items (WI-129, moved from the page): the Targets for the
 * Edit roadmap form, from the memoized `targets` (WI-158, ARCH-5). The kept cards and this
 * week's goals of the part's rows are read by `itemCards` and `itemWeekGoals` (WI-159).
 */
export async function weekPageReads(user: ScheduleUser) {
  const { goals } = await targets(user);
  return { goals };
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
