import { ActionForm } from '@/components/action-form';
import { Disclosure } from '@/components/disclosure';
import { Button } from '@/components/ui/button';
import { adjustTimeAction } from '@/features/schedule/actions';

/**
 * "Done at 10:30 PM" with Adjust time beside it (WI-182, the owner's ask of 2026-12-16): Done
 * opens when the goal's time is over, and a goal that has to end sooner, or needs longer, has
 * its length changed here instead of being marked done early.
 * says it; `minutes` its length now. `line` says when Done opens.
 */
export function DoneAt({
  blockId,
  title,
  line,
  minutes,
  className,
  broadcast = true,
}: {
  blockId: string;
  title: string;
  /** "Done opens at 10:30 PM, when its time is done." */
  line: string;
  minutes: number;
  className?: string;
  /** Home shows the answer above its list; Focus has no such place and shows it here. */
  broadcast?: boolean;
}) {
  return (
    <div className={className} data-ui="done-at">
      <p className="m-0 text-row-2 text-meta">{line}</p>
      <Disclosure
        variant="link"
        label="Adjust time"
        srLabel={`Adjust time: ${title}`}
      >
        <ActionForm
          action={adjustTimeAction}
          label={`Adjust the time of ${title}`}
          broadcast={broadcast ? 'blocks' : undefined}
          closeOnSuccess
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="id" value={blockId} />
          <label className="m-0">
            Length in minutes
            <input
              name="minutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={600}
              step={1}
              required
              defaultValue={minutes}
              className="w-28"
            />
          </label>
          <Button variant="secondary">Save</Button>
        </ActionForm>
      </Disclosure>
    </div>
  );
}
