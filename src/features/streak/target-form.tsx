'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { weeklyTargetAction } from './actions';

/** The week's commitment, the owner's own number (WI-150). */
export function WeeklyTargetForm({ target }: { target: number }) {
  return (
    <ActionForm
      action={weeklyTargetAction}
      label="The week’s commitment"
      className="flex flex-wrap items-end gap-2"
    >
      <div className="flex flex-col gap-1">
        <label
          htmlFor="weekly-target"
          className="m-0 text-[0.85rem] text-ink-2"
        >
          Sessions a week
        </label>
        <select
          id="weekly-target"
          name="target"
          defaultValue={String(target)}
          className="h-10 min-h-10 rounded-md px-2 text-[0.9rem]"
        >
          {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <Button variant="secondary">Save</Button>
    </ActionForm>
  );
}
