'use server';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { UserError } from '@/lib/action-error';
import { isOtherReminder, OTHER_REMINDERS } from './domain';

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

/** Turn off a reminder that has no panel of its own (WI-152). It only ever turns one off. */
export async function turnOffReminderAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const user = await owner();
      const type = String(form.get('type') ?? '');
      if (!isOtherReminder(type)) throw new UserError('Unknown reminder.');
      await db().notificationPreference.updateMany({
        where: { userId: user.id, type },
        data: { enabled: false },
      });
      return `${OTHER_REMINDERS[type].label} reminder is off.`;
    },
    { area: 'reminders' },
  );
}
