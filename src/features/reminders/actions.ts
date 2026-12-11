'use server';
import { z } from 'zod';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { localTime } from '@/lib/validation';
import { saveLearningReminder } from '@/features/learning/service';
import { MOMENT_FIELD, MOMENT_LABEL } from './domain';

/** Plan, Goal or Wrap on or off (WI-153): each of Rumi's moments has its own switch. */
export async function reminderSwitchAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const user = await owner();
      const which = z
        .enum(['plan', 'goal', 'wrap', 'own'])
        .parse(form.get('which'));
      const on = form.get('on') === '1';
      // WI-162 (Part 8): the fifth switch, the reminders the owner asks Rumi for.
      if (which === 'own') {
        await db().user.update({
          where: { id: user.id },
          data: { remindOwn: on },
        });
        return `Your reminders are ${on ? 'on' : 'off'}.`;
      }
      await db().user.update({
        where: { id: user.id },
        data: { [MOMENT_FIELD[which]]: on },
      });
      return `${MOMENT_LABEL[which]} reminder is ${on ? 'on' : 'off'}.`;
    },
    { area: 'reminders' },
  );
}

/**
 * The Revision reminder (WI-153): one switch and one time for its two rows, roadmap items and
 * topics, and Practice problems. WI-164: the switch sends only the switch and the time form only
 * the time; the other is kept as it is stored.
 */
export async function revisionReminderAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      if (form.has('toggle')) {
        const enabled = form.get('on') === '1';
        await saveLearningReminder(await owner(), { enabled });
        return `Revision reminder is ${enabled ? 'on' : 'off'}.`;
      }
      const preferredTime = localTime.parse(form.get('preferredTime'));
      await saveLearningReminder(await owner(), { preferredTime });
      return `Revision reminder at ${preferredTime}.`;
    },
    { area: 'reminders' },
  );
}
