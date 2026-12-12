'use client';
import { ActionForm } from '@/components/action-form';
import { cn } from '@/lib/utils';
import { weekdayDate } from '@/lib/time';
import { revisionStepAction } from './actions';
import type { LadderState } from './domain';

// The step and its day on the left (side by side, stacked on a phone), the status at the end.
const ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-t-divider py-2.5 first:border-t-0 [&_form]:m-0 [&_label]:m-0';
const STEP =
  'grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-4 phone:grid-cols-1 phone:gap-y-0.5';

/**
 * A problem's revisions (ADR-038, WI-155): three rows, Revision 1 to 3, each on its fixed day
 * (3, 7 and 14 days after the first solve) with a status the owner sets: Completed or Not
 * completed, in any order, and back. A day that has passed stays Not completed and is due.
 */
export function RevisionTable({
  problemId,
  ladder,
  attempted,
}: {
  problemId: string;
  ladder: LadderState;
  /** Attempted before the ladder existed: the next answer starts it. */
  attempted: boolean;
}) {
  return (
    <section
      className="mb-6 rounded-xl border border-border bg-surface px-5 py-4 [box-shadow:var(--shadow-sm)] phone:px-4"
      aria-labelledby="revisions-heading"
    >
      <h2
        id="revisions-heading"
        className="m-0 mb-2 text-[17px] leading-snug font-semibold tracking-[-0.01em]"
      >
        Revisions
      </h2>
      {!ladder.steps.length ? (
        <p className="m-0 text-[0.95rem] text-ink-2">
          {attempted
            ? 'Revision dates start with your next answer.'
            : 'Revision dates start when you solve it.'}
        </p>
      ) : (
        <ol className="m-0 list-none p-0" aria-label="Revision dates">
          {ladder.steps.map((s) => (
            <li key={s.n} className={ROW} data-revision-step={s.n}>
              <span className={STEP}>
                <b className="font-semibold text-ink">Revision {s.n}</b>
                <span
                  className={cn(
                    'text-[0.95rem] whitespace-nowrap tabular-nums',
                    s.due ? 'font-semibold text-warning-text' : 'text-ink-2',
                  )}
                >
                  {weekdayDate(s.day)}
                  {s.due && ' · due'}
                </span>
              </span>
              <ActionForm
                action={revisionStepAction}
                label={`Revision ${s.n}`}
                toast
              >
                <input type="hidden" name="id" value={problemId} />
                <input type="hidden" name="step" value={s.n} />
                <label>
                  <span className="sr-only">Revision {s.n} status</span>
                  <select
                    // A fresh select when the saved status changes, so it shows the saved one.
                    key={String(s.done)}
                    name="status"
                    defaultValue={s.done ? 'done' : 'open'}
                    className="m-0 h-10 min-h-10 w-auto rounded-md px-2 py-0 text-[0.9rem]"
                    onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  >
                    {/* The app's word (WI-167, UX-11); ADR-038's states are Completed and
                        Not completed, stored as "done" and "". */}
                    <option value="open">Not done</option>
                    <option value="done">Done</option>
                  </select>
                </label>
              </ActionForm>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
