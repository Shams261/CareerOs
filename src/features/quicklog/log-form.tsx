'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { logWorkAction } from './actions';
import { KIND_LIST } from '@/features/schedule/kinds';

const LENGTHS = [15, 25, 45, 60, 90, 120] as const;
/** A chip that is a native radio: its look follows `:checked`, so a draft restores it. */
const CHIP =
  'm-0 flex min-h-10 cursor-pointer items-center rounded-pill border border-border bg-surface px-3.5 text-[0.92rem] font-medium text-ink-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary';

/**
 * "Log what I did" (WI-149; WI-152): work already done, in three answers: what, how long and
 * when it ended. It ends now unless another time is given, so work from this morning can be
 * logged this afternoon. The kind is the owner's own word and is never guessed as DSA. It is
 * saved as a finished goal with its time, so the day and the week count it like a session that
 * ran in Focus.
 */
export function LogWorkForm() {
  return (
    <ActionForm
      action={logWorkAction}
      label="Did something else"
      className="flex flex-col gap-4"
      resetOnSuccess
      closePanelOnSuccess
      broadcast="blocks"
      draft="log-work"
    >
      <label>
        What did you work on?
        <input
          name="title"
          required
          maxLength={160}
          autoFocus
          placeholder="Five maths questions, a chapter of a book, a run…"
        />
      </label>
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[0.9rem] text-ink-2">
          How long
        </legend>
        {LENGTHS.map((m) => (
          <label key={m} className={CHIP}>
            <input
              type="radio"
              className="sr-only"
              name="minutes"
              value={m}
              defaultChecked={m === 45}
            />
            {m < 60 ? `${m} min` : m === 60 ? '1 hour' : `${m / 60} hours`}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
        <label>
          Ended at <span className="font-normal text-meta">(now if empty)</span>
          <TimeField name="endLocal" />
        </label>
        <label>
          Kind <span className="font-normal text-meta">(optional)</span>
          <input
            name="category"
            maxLength={60}
            list={KIND_LIST}
            placeholder="Study, reading, exercise…"
          />
        </label>
      </div>
      <Button>Save as done</Button>
    </ActionForm>
  );
}
