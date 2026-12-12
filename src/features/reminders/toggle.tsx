'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { SwitchButton } from '@/components/ui/switch';
import { DSA_FORM } from '@/components/ui/classes';
import { reminderSwitchAction, revisionReminderAction } from './actions';

// WI-165: every on/off is the one switch; it acts at once and says nothing when it worked.
const TOGGLE = (on: boolean, label: string) => (
  <SwitchButton
    on={on}
    label={/reminders?$/i.test(label) ? label : `${label} reminder`}
  />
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
    <ActionForm action={reminderSwitchAction} label={label} toast quiet>
      <input type="hidden" name="which" value={which} />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      {TOGGLE(on, label)}
    </ActionForm>
  );
}

/** The Revision reminder on or off (WI-153). It sends the switch only (WI-164). */
export function RevisionToggle({ on }: { on: boolean }) {
  return (
    <ActionForm action={revisionReminderAction} label="Revision" toast quiet>
      <input type="hidden" name="toggle" value="1" />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      {TOGGLE(on, 'Revision')}
    </ActionForm>
  );
}

/** Revision's time, behind its row (WI-153). It sends the time only (WI-164). */
export function RevisionTimeForm({ time }: { time: string }) {
  return (
    <ActionForm
      action={revisionReminderAction}
      label="Revision time"
      className={DSA_FORM}
      closeOnSuccess
      broadcast="settings-reminders"
    >
      <label>
        Time
        <TimeField name="preferredTime" required defaultValue={time} />
      </label>
      <Button>Save</Button>
    </ActionForm>
  );
}
