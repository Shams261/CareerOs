'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { rumiRemindersAction } from './actions';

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
