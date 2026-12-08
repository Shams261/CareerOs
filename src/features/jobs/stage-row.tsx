'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { stageAction } from './actions';
import { closedStages, label, pipelineStages, type Stage } from './domain';

// The stages as a progress line, not as buttons (WI-160, UX-8): plain words between small
// chevrons, the ones passed in teal, the current one bold; nothing in it looks pressable.
const STEP = 'text-[13px] whitespace-nowrap';
const STEP_AHEAD = 'text-meta';
const STEP_DONE = 'text-primary';
const STEP_NOW = 'font-bold text-ink';

/**
 * The application's stage (WI-096): the stages as a progress line, then "Move to" with its own
 * Move button. Choosing a stage no longer saves it (WI-160, WCAG 3.2.2: an arrow key on a
 * focused select moved the stage); Move does, and the answer and Undo show in the `stage`
 * outlet under the row. Keyed by the stage by its caller, so a result that moves the
 * application remounts it with the new value.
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
  const steps = open ? pipelineStages : [...pipelineStages, stage];
  return (
    <div className="mx-0 my-2.5 grid gap-2">
      <ol
        className="m-0 flex list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 p-0"
        aria-label="Stages"
      >
        {steps.map((s, i) => (
          <li
            key={s}
            className={`${STEP} ${s === stage ? STEP_NOW : open && i < at ? STEP_DONE : STEP_AHEAD}`}
            aria-current={s === stage ? 'step' : undefined}
          >
            {i > 0 && (
              <span aria-hidden="true" className="mr-1.5 text-meta">
                ›
              </span>
            )}
            {label(s)}
          </li>
        ))}
      </ol>
      <ActionForm
        action={stageAction}
        label="Move the application"
        className="flex flex-wrap items-center gap-2 [&_fieldset]:contents"
        broadcast="stage"
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="requestId" value={requestId} />
        <label className="m-0 flex items-center gap-2 text-[14px] font-semibold">
          Move to
          <select
            name="stage"
            defaultValue=""
            required
            className="m-0 min-h-8 w-auto py-[3px] pr-[26px] pl-2.5 text-[14px] phone:min-h-11"
          >
            <option value="" disabled>
              Choose a stage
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
        <Button variant="secondary" size="small" className="phone:min-h-11">
          Move
        </Button>
      </ActionForm>
    </div>
  );
}
