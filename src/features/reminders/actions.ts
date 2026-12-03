'use server';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';

/** Rumi's reminders on or off (WI-150). */
export async function rumiRemindersAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const user = await owner();
      const on = form.get('on') === '1';
      await db().user.update({
        where: { id: user.id },
        data: { rumiReminders: on },
      });
      return on ? 'Rumi’s reminders are on.' : 'Rumi’s reminders are off.';
    },
    { area: 'reminders' },
  );
}
