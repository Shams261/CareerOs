'use client';
import { Play } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { startTargetAction } from './actions';

/**
 * Start now from a problem or a lesson (WI-149): one press makes the block, starts the
 * session and opens Focus. The length is a small choice beside the button; a `compact` Start
 * (a row of a list, WI-155) takes the usual 25 minutes and has no choice beside it.
 */
export function StartTarget({
  target,
  title,
  variant = 'primary',
  compact = false,
  minutes = 25,
}: {
  /** "problem:<id>" or "lesson:<id>". */
  target: string;
  title: string;
  variant?: 'primary' | 'secondary';
  compact?: boolean;
  /** The length chosen first (WI-159: a roadmap item's estimate when it is one of them). */
  minutes?: number;
}) {
  return (
    <ActionForm action={startTargetAction} label={`Start ${title}`} toast>
      <input type="hidden" name="target" value={target} />
      {compact ? (
        <>
          <input type="hidden" name="minutes" value="25" />
          <Button
            variant={variant}
            size="small"
            className="gap-1"
            aria-label={`Start ${title}`}
          >
            <Play size={14} aria-hidden="true" /> Start
          </Button>
        </>
      ) : (
        // One row: the form itself stacks its feedback under its fields. The length and Start
        // are one height, 40px (44px for a finger), as the buttons beside them.
        <div className="flex items-center gap-2">
          <label className="m-0 flex">
            <span className="sr-only">Session length</span>
            <select
              name="minutes"
              defaultValue={String(minutes)}
              className="m-0 h-10 min-h-10 w-auto rounded-md py-0 pr-8 pl-3 text-[13px] font-semibold text-ink pointer-coarse:h-11 pointer-coarse:min-h-11"
            >
              {[15, 25, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <Button
            variant={variant}
            className="min-h-10 gap-1.5 py-0 pointer-coarse:min-h-11"
          >
            <Play size={15} aria-hidden="true" /> Start
          </Button>
        </div>
      )}
    </ActionForm>
  );
}
