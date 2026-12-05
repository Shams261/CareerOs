'use server';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { setActiveTarget } from './service';

/** The owner chooses the Target that Today, Goal and Rumi work toward (WI-152). */
export async function activeTargetAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const id = String(form.get('id') ?? '');
      await setActiveTarget(await owner(), id);
      return id
        ? 'This is your active target now.'
        : 'Back to the nearest target.';
    },
    { area: 'goals' },
  );
}
