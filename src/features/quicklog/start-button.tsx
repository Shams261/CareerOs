'use client';
import { Play } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { startTargetAction } from './actions';

/**
 * Start now from a problem or a lesson (WI-149): one press makes the block, starts the
 * session and opens Focus. The length is a small choice beside the button.
 */
export function StartTarget({
  target,
  title,
  variant = 'primary',
}: {
  /** "problem:<id>" or "lesson:<id>". */
  target: string;
  title: string;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <ActionForm action={startTargetAction} label={`Start ${title}`} toast>
      <input type="hidden" name="target" value={target} />
      {/* One row: the form itself stacks its feedback under its fields. */}
      <div className="flex items-center gap-2">
        <label>
          <span className="sr-only">Session length</span>
          <select
            name="minutes"
            defaultValue="25"
            className="h-10 min-h-10 rounded-md px-2 text-[0.9rem]"
          >
            {[15, 25, 45, 60, 90].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
        <Button variant={variant}>
          <Play size={15} aria-hidden="true" /> Start
        </Button>
      </div>
    </ActionForm>
  );
}
