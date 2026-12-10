'use server';
/** Actions on the owner's own reminders (WI-162, Part 8): Remove, from Home and Settings. */
import { z } from 'zod';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { removeOwnReminder } from './own-reminder';

/** Remove one of the owner's waiting reminders (WI-162, Part 8): Home and Settings, with Undo. */
export async function removeReminderAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const gone = await removeOwnReminder(
        await owner(),
        z.string().min(1).parse(form.get('id')),
        new Date(),
      );
      return {
        message: 'Reminder removed.',
        undo: { kind: 'restore-reminder', payload: gone },
      };
    },
    { area: 'reminders' },
  );
}
