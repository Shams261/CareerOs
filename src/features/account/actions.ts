'use server';
import { owner } from '@/server/db';
import { runAction } from '@/server/action';
import type { ActionState } from '@/lib/action-state';
import { zoneLabel } from '@/lib/zones';
import { UserError } from '@/lib/action-error';
import {
  ZonePreview,
  checkZone,
  setTimezone,
  zoneChangeLines,
} from './service';

/**
 * Settings → Account → Timezone (WI-153). WI-164: a different zone is first shown with what it
 * moves (the day, the streak's days, the clock times of planned goals); the same form sent
 * again with that zone as its token saves it.
 */
export async function timezoneAction(
  _s: ActionState,
  f: FormData,
): Promise<ActionState> {
  return runAction(
    async () => {
      const user = await owner();
      const zone = checkZone(f.get('timezone'));
      // WI-166 (T2-8): an unchanged zone is said in the open panel, never closed in silence.
      if (zone === user.timezone)
        throw new UserError(
          `Your days already follow ${zoneLabel(zone)}. Choose another timezone, or close.`,
        );
      if (f.get('token') !== zone)
        throw new ZonePreview(
          zone,
          await zoneChangeLines(user, zone, new Date()),
        );
      await setTimezone(user, zone);
      // The owner row is cached with the session (WI-061); runAction drops the snapshots.
      return `Saved. Your days now follow ${zoneLabel(zone)}.`;
    },
    {
      area: 'settings',
      known: (error) =>
        error instanceof ZonePreview
          ? { message: error.message, token: error.token, preview: error.lines }
          : undefined,
    },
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
