'use server';
import { owner } from '@/server/db';
import { runAction } from '@/server/action';
import type { ActionState } from '@/lib/action-state';
import { setTimezone } from './service';

/** Settings → Account → Timezone (WI-153). */
export async function timezoneAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  return runAction(
    async () => {
      const user = await owner();
      const zone = await setTimezone(user, f.get('timezone'));
      // The owner row is cached with the session (WI-061); runAction drops the snapshots.
      return `Saved. Your days now follow ${zone}.`;
    },
    { area: 'settings' },
  );
}

/**
 * The first screen's step 1 (WI-153): the timezone, and whether Practice and Jobs are on. An
 * unticked box is not sent, so a missing one is off.
 */
export async function firstScreenAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  return runAction(
    async () => {
      const user = await owner();
      const zone = await setTimezone(user, f.get('timezone'), {
        practiceOn: f.get('practiceOn') === 'on',
        jobsOn: f.get('jobsOn') === 'on',
      });
      return `Saved. Your days follow ${zone}.`;
    },
    { area: 'settings' },
  );
}
