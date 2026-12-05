'use server';
import { cookies } from 'next/headers';
import { browserCookie } from '@/lib/cookie';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { owner } from '@/server/db';
import { forgetAll } from '@/server/memo';
import { failure, runAction } from '@/server/action';
import { dayKey } from '@/lib/time';
import { BELL_COOKIE, writeRest } from './bell';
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
 * "Not today" on a to-do in the bell, or "Hide all for today": it rests until the owner's
 * tomorrow in this browser. Nothing is recorded; the work is still to do.
 */
export async function restToDoAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  return runAction(
    async () => {
      const user = await owner();
      const id = z.string().min(1).max(120).parse(f.get('id'));
      const jar = await cookies();
      jar.set(
        BELL_COOKIE,
        writeRest(
          jar.get(BELL_COOKIE)?.value,
          dayKey(new Date(), user.timezone),
          id,
        ),
        browserCookie(2),
      );
      return id === '*' ? 'Hidden until tomorrow.' : 'Not today.';
    },
    { area: 'today' },
  );
}
