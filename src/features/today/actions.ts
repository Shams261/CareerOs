'use server';
import { cookies } from 'next/headers';
import { browserCookie } from '@/lib/cookie';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { owner } from '@/server/db';
import { forgetAll } from '@/server/memo';
import { failure, runAction } from '@/server/action';
import { BELL_COOKIE, addCleared } from './bell';
import { syncSoon } from '@/features/calendar/background';
import type { ActionState } from '@/lib/action-state';
import { dateInput } from '@/features/schedule/domain';
import { FIRST_STEPS_COOKIE } from './first-steps-cookie';
import { letGoDay } from './let-go';

/** "Skip for now" on the empty account's three steps (WI-065): hidden for 30 days. */
export async function hideFirstStepsAction() {
  await owner();
  (await cookies()).set(FIRST_STEPS_COOKIE, '1', browserCookie(30));
  revalidatePath('/today');
}

/** "Let go of yesterday's goals" under Today's top (WI-059, WI-152), with Undo. */
export async function letGoDayAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  try {
    const user = await owner();
    const day = dateInput.parse(f.get('day'));
    const ids = await letGoDay(user, day);
    forgetAll();
    syncSoon(user);
    for (const path of ['/today', '/calendar', '/review']) revalidatePath(path);
    if (!ids.length) return { ok: true, message: 'Nothing left to let go of.' };
    return {
      ok: true,
      message: `Let go of ${ids.length} goal${ids.length === 1 ? '' : 's'}.`,
      undo: { kind: 'blocks-reset', payload: { ids } },
    };
  } catch (error) {
    return {
      message:
        error instanceof z.ZodError
          ? 'Could not let them go. Try again.'
          : failure(error, 'today', 'Could not let them go. Try again.'),
    };
  }
}

/**
 * "Clear" on a to-do in the bell, or "Clear all": it leaves the bell in this browser. Nothing
 * is recorded and the work is not marked done; it stays on its own page.
 */
export async function clearToDoAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  return runAction(
    async () => {
      await owner();
      const keys = z
        .array(z.string().min(1).max(160))
        .min(1)
        .max(80)
        .parse(f.getAll('key'));
      const jar = await cookies();
      jar.set(
        BELL_COOKIE,
        addCleared(jar.get(BELL_COOKIE)?.value, keys),
        browserCookie(365),
      );
      return 'Cleared.';
    },
    { area: 'today' },
  );
}
