import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { prepareNextWeekAction } from './actions';

/**
 * Next week from the routines, on Goal while next week is shown unplanned. The form leaves once
 * the week is planned, so its message goes to Goal's "week" outlet (WI-157).
 */
export function PrepareNextWeekForm({ monday }: { monday: string }) {
  return (
    <ActionForm
      action={prepareNextWeekAction}
      label="Prepare next week"
      broadcast="week"
    >
      <input type="hidden" name="monday" value={monday} />
      <Button variant="secondary">Prepare next week from my routines</Button>
    </ActionForm>
  );
}
