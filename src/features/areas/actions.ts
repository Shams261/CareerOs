'use server';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { UserError } from '@/lib/action-error';
import { AREAS, type AreaKey } from './domain';

const FIELD = { practice: 'practiceOn', jobs: 'jobsOn' } as const;

/**
 * Practice or Jobs on or off (WI-153). Only the owner's own switch changes: no problem,
 * application, round or goal is touched, so turning it back on shows everything as it was.
 */
export async function areaAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const area = String(form.get('area') ?? '');
      if (!(area in FIELD)) throw new UserError('Unknown area.');
      const key = area as AreaKey;
      const on = form.get('on') === '1';
      const user = await owner();
      await db().user.update({
        where: { id: user.id },
        data: { [FIELD[key]]: on },
      });
      // The owner row is cached with the session; runAction drops it with the snapshots.
      return `${AREAS[key].label} is ${on ? 'on' : 'off'}.`;
    },
    { area: 'settings' },
  );
}
