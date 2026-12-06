import { Check, X } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';
import { markRevisedAction, startRevisionAction } from './actions';
import { LADDER_DAYS, type LadderState } from './domain';
import { MUTED, ui } from '@/components/ui/classes';

type StepOutcome = LadderState['steps'][number]['outcome'];
// A step: its number in a circle, its name, its day. Missed is edged in red, the open one
// (due) is tinted; a waiting step is plain.
const STEP =
  'flex items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-[13px] text-ink-2';
const STEP_TONE: Record<StepOutcome, string> = {
  revised: 'border-divider bg-surface-2',
  missed: 'border-danger-soft bg-surface-2',
  due: 'border-primary bg-primary-soft',
  upcoming: 'border-divider bg-surface-2',
};
const STEP_N =
  'inline-grid size-[26px] flex-none place-items-center rounded-[50%] border text-[12px] font-bold';
const STEP_N_TONE: Record<StepOutcome, string> = {
  revised: 'border-success-soft bg-success-soft text-success-text',
  missed: 'border-danger-soft bg-danger-soft text-danger',
  due: 'border-primary bg-primary text-on-brand',
  upcoming: 'border-border bg-surface text-ink-2',
};
// The step's day says what became of it: red when missed, teal when it is due.
const STEP_DAY: Record<StepOutcome, string | undefined> = {
  revised: undefined,
  missed: 'font-semibold text-danger',
  due: 'font-semibold text-primary',
  upcoming: undefined,
};

/**
 * The revision ladder on a problem page (WI-094): three steps, 3 · 7 · 14 days from the day
 * it was solved, each Revised, Missed, Due today or waiting, and the one action that fits:
 * Mark revised on the open step, or Start revision on a problem attempted before the ladder.
 */
export function RevisionLadder({
  problemId,
  ladder,
  today,
}: {
  problemId: string;
  ladder: LadderState;
  today: string;
}) {
  if (ladder.state === 'unattempted') return null;
  return (
    <section
      className="mx-0 mt-0 mb-5 rounded-lg border border-border bg-surface px-4 py-3.5"
      aria-labelledby="ladder-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 [&_fieldset]:m-0 [&_fieldset]:p-0 [&_fieldset]:[border:0] [&_form]:m-0 [&_form]:p-0 [&_form]:[border:0]">
        <h2 id="ladder-heading" className="m-0 text-[15px]">
          Revision ladder{' '}
          <span className={MUTED}>· {LADDER_DAYS.join(' · ')} days</span>
        </h2>
        {ladder.state === 'none' && (
          <ActionForm action={startRevisionAction} label="Start revision">
            <input type="hidden" name="id" value={problemId} />
            <Button variant="secondary" size="small">
              Start revision
            </Button>
          </ActionForm>
        )}
        {ladder.step && (
          <ActionForm
            action={markRevisedAction}
            label={`Mark revision ${ladder.step} revised`}
          >
            <input type="hidden" name="id" value={problemId} />
            <input type="hidden" name="step" value={ladder.step} />
            <Button
              variant={ladder.state === 'due' ? 'primary' : 'secondary'}
              size="small"
            >
              Mark revised
            </Button>
          </ActionForm>
        )}
      </div>
      {ladder.state === 'none' ? (
        <p className={ui(MUTED, 'mx-0 mt-2 mb-0 text-[13px]')}>
          Start the ladder and the three revisions land on their days from
          today.
        </p>
      ) : (
        <ol className="mx-0 mt-3 mb-0 grid list-none grid-cols-[repeat(3,minmax(0,1fr))] gap-2.5 p-0 phone:grid-cols-[minmax(0,1fr)]">
          {ladder.steps.map((s) => (
            <li
              key={s.n}
              data-ladder-step={s.outcome}
              className={cn(STEP, STEP_TONE[s.outcome])}
            >
              <span
                className={cn(STEP_N, STEP_N_TONE[s.outcome])}
                aria-hidden="true"
              >
                {s.outcome === 'revised' ? (
                  <Check size={14} />
                ) : s.outcome === 'missed' ? (
                  <X size={14} />
                ) : (
                  s.n
                )}
              </span>
              <span className="grid min-w-0 gap-px">
                <b className="font-semibold text-ink">Revision {s.n}</b>
                <span className={STEP_DAY[s.outcome]}>
                  {s.outcome === 'revised'
                    ? `Revised · ${shortDate(s.due)}`
                    : s.outcome === 'missed'
                      ? `Missed · ${shortDate(s.due)}`
                      : s.outcome === 'due'
                        ? s.due === today
                          ? 'Due today'
                          : `Due · ${shortDate(s.due)}`
                        : shortDate(s.due)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
