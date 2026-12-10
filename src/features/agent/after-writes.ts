import 'server-only';
import { revalidatePath } from 'next/cache';
import { forgetAll } from '@/server/memo';
import { syncSoon } from '@/features/calendar/background';
import type { ScheduleUser } from '@/server/lock';
import type { WriteAction } from './write-domain';
import { refreshFor } from './registry';

/**
 * After an answer that changed something (WI-102): the snapshots go, a new block reaches the
 * calendar, and the pages that show notes, blocks and rest days read again.
 */
export function afterWrites(user: ScheduleUser, actions: WriteAction[]) {
  if (!actions.length) return;
  forgetAll();
  if (actions.some((a) => a.tool === 'add_block')) syncSoon(user);
  // The pages each tool declares in the registry (WI-162).
  for (const path of refreshFor(actions.map((a) => a.tool)))
    revalidatePath(path);
}
