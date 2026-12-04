'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { rumiRemindersAction, turnOffReminderAction } from './actions';

/** One button that turns Rumi's reminders on or off (WI-150). */
export function RumiRemindersToggle({ on }: { on: boolean }) {
  return (
    <ActionForm action={rumiRemindersAction} label="Rumi’s reminders" toast>
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      <Button variant="secondary" className="small" aria-pressed={on}>
        {on ? 'Turn off' : 'Turn on'}
      </Button>
    </ActionForm>
  );
}

/** Turn off a reminder that has no panel of its own (WI-152). */
export function TurnOffReminder({
  type,
  label,
}: {
  type: string;
  label: string;
}) {
  return (
    <ActionForm
      action={turnOffReminderAction}
      label={`Turn off: ${label}`}
      toast
    >
      <input type="hidden" name="type" value={type} />
      <Button
        variant="secondary"
        className="small"
        aria-label={`Turn off: ${label}`}
      >
        Turn off
      </Button>
    </ActionForm>
  );
}
