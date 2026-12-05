'use client';
import { ActionForm } from '@/components/action-form';
import { stageAction } from './actions';
import { closedStages, label, pipelineStages, type Stage } from './domain';

// A stage as a small pill: quiet ahead, tinted once passed, filled where the application is
// now; a closed application's last pill is filled in the secondary ink.
const PILL =
  'rounded-[999px] border px-[9px] py-[3px] text-[12px] whitespace-nowrap';
const PILL_AHEAD = 'border-border bg-surface text-meta';
const PILL_DONE = 'border-primary-soft bg-primary-soft text-primary';
const PILL_NOW = 'border-primary bg-primary font-bold text-on-brand';
const PILL_CLOSED = 'border-ink-2 bg-ink-2 font-bold text-on-brand';

/**
 * The application's stage as the pipeline (WI-096): one row of the stages, the ones passed
 * tinted, the current one filled, and "Move to" at its end, a select that saves on choice.
 * The answer and Undo show in the `stage` outlet under the row. Keyed by the stage by its
 * caller, so a result that moves the application remounts it with the new value.
 */
export function StageRow({
  id,
  stage,
  requestId,
}: {
  id: string;
  stage: Stage;
  /** Minted on the server so the hidden field matches between render and hydration. */
  requestId: string;
}) {
  const open = !closedStages.includes(stage);
  const at = pipelineStages.indexOf(stage);
  return (
    <ActionForm
      action={stageAction}
      className="mx-0 my-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-2 [&_fieldset]:contents"
      broadcast="stage"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="requestId" value={requestId} />
      <ol className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label="Stage">
        {pipelineStages.map((s, i) => (
          <li
            key={s}
            className={`${PILL} ${s === stage ? PILL_NOW : open && i < at ? PILL_DONE : PILL_AHEAD}`}
            aria-current={s === stage ? 'step' : undefined}
          >
            {label(s)}
          </li>
        ))}
        {!open && (
          <li className={`${PILL} ${PILL_CLOSED}`} aria-current="step">
            {label(stage)}
          </li>
        )}
      </ol>
      <label className="m-0">
        <span className="sr-only">Move to</span>
        <select
          name="stage"
          defaultValue=""
          className="m-0 min-h-8 w-auto py-[3px] pr-[26px] pl-2.5 text-[13px] font-semibold text-primary"
          onChange={(e) => {
            if (e.target.value) e.target.form?.requestSubmit();
          }}
        >
          <option value="" disabled>
            Move to…
          </option>
          {[...pipelineStages, ...closedStages]
            .filter((s) => s !== stage)
            .map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
        </select>
      </label>
      <button
        type="submit"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      >
        Move
      </button>
    </ActionForm>
  );
}
