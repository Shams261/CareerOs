'use server';
import { cookies } from 'next/headers';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import { browserCookie } from '@/lib/cookie';
import type { ActionState } from '@/lib/action-state';
import { plural } from '@/lib/copy';
import { bridgeStreak, setWeeklyTarget } from './service';
import { BROKE_SEEN_COOKIE, RESTARTED_COOKIE } from './cookie';
import { restart } from './restart';

/** Bring yesterday's run back with a saved point and a reason. */
export async function bridgeStreakAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const other = String(form.get('other') ?? '').trim();
      const picked = String(form.get('reason') ?? '');
      const done = await bridgeStreak(await owner(), {
        reason: picked === 'Other' ? other : picked,
      });
      return `Streak kept: ${plural(done.was + 1, 'day')}. One point used.`;
    },
    { area: 'streak' },
  );
}

/** The broken run was shown once; it is not shown again for that gap. */
export async function seenBrokeAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      await owner();
      const day = String(form.get('day') ?? '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(day))
        (await cookies()).set(BROKE_SEEN_COOKIE, day, browserCookie(30));
      return 'Started again from today.';
    },
    { area: 'streak' },
  );
}

export async function weeklyTargetAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const n = await setWeeklyTarget(await owner(), Object.fromEntries(form));
      return `This week: ${plural(n, 'session')}.`;
    },
    { area: 'streak' },
  );
}

/** Restart after a gap of a week or more: old undecided blocks let go, old reminders read. */
export async function restartAction(): Promise<ActionState> {
  return runAction(
    async () => {
      const done = await restart(await owner());
      // Kept for the gap, not the day (WI-152): the offer came back the next morning.
      (await cookies()).set(RESTARTED_COOKIE, done.day, browserCookie(60));
      return `Restarted. ${plural(done.blocks, 'old goal')} let go, ${plural(done.reminders, 'reminder')} cleared. Today is day one.`;
    },
    { area: 'streak' },
  );
}
