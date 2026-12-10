'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { DSA_FORM } from '@/components/ui/classes';
import { reminderSwitchAction, revisionReminderAction } from './actions';

const TOGGLE = (on: boolean, label: string) => (
  <Button
    variant="secondary"
    size="small"
    aria-pressed={on}
    aria-label={`${on ? 'Turn off' : 'Turn on'}: ${label}`}
  >
    {on ? 'Turn off' : 'Turn on'}
  </Button>
);

/** Plan, Goal or Wrap on or off (WI-153), one button each. */
export function ReminderToggle({
  which,
  label,
  on,
}: {
  which: 'plan' | 'goal' | 'wrap' | 'own';
  label: string;
  on: boolean;
}) {
  return (
    <ActionForm action={reminderSwitchAction} label={label} toast>
      <input type="hidden" name="which" value={which} />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      {TOGGLE(on, label)}
    </ActionForm>
  );
}

/** The Revision reminder on or off (WI-153); its saved time travels with it. */
export function RevisionToggle({ on, time }: { on: boolean; time: string }) {
  return (
    <ActionForm action={revisionReminderAction} label="Revision" toast>
      <input type="hidden" name="toggle" value="1" />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      <input type="hidden" name="preferredTime" value={time} />
      {TOGGLE(on, 'Revision')}
    </ActionForm>
  );
}

/** Revision's time, behind its row (WI-153). Saving keeps the switch as it is. */
export function RevisionTimeForm({ on, time }: { on: boolean; time: string }) {
  return (
    <ActionForm
      action={revisionReminderAction}
      label="Revision time"
      className={DSA_FORM}
      closeOnSuccess
    >
      <input type="hidden" name="on" value={on ? '1' : '0'} />
      <label>
        Time
        <input name="preferredTime" type="time" required defaultValue={time} />
      </label>
      <Button>Save</Button>
    </ActionForm>
  );
}
