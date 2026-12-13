'use client';
import { useEffect, useRef, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { CHIP_CHOICE, CHIPS, CHOICE, LABEL, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { startFreshAction } from './actions';
import {
  RESET_WORD,
  SPRINT_LENGTHS,
  emptyStretch,
  stretchLine,
  type SprintReport,
} from './domain';

const STEP = 'm-0 mb-1 text-[13px] font-semibold text-meta';
const BOX =
  'rounded-md border border-border bg-surface-2 px-4 py-3 text-[14.5px] text-ink';

/**
 * Start fresh (WI-169), one panel in three steps: what this stretch held; keep it as a sprint
 * or not, and the next sprint's length; then the word RESET. The button is off until the word
 * is typed, and the server checks it again. Nothing is asked of a browser dialog.
 */
export function StartFreshForm({
  stretch,
  defaultName,
  sprintDays,
}: {
  stretch: SprintReport;
  defaultName: string;
  sprintDays: number | null;
}) {
  const empty = emptyStretch(stretch);
  const [step, setStep] = useState(1);
  const [keep, setKeep] = useState<'yes' | 'no'>(empty ? 'no' : 'yes');
  const [typed, setTyped] = useState('');
  // One id for this panel's press: a second delivery of the same press keeps nothing twice.
  const [requestId] = useState(() => crypto.randomUUID());
  // Next and Back hide the step that held the focus: it moves to the new step's heading, and
  // on the last step to the box for the word.
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    const target = panel.current?.querySelector<HTMLElement>(
      step === 3 ? 'input[name=confirm]' : `[data-step="${step}"]`,
    );
    target?.focus();
  }, [step]);
  const go = (n: number) => {
    moved.current = true;
    setStep(n);
  };
  const lower =
    typed.trim() !== RESET_WORD && typed.trim().toUpperCase() === RESET_WORD;
  return (
    <div ref={panel}>
      <ActionForm action={startFreshAction} label="Start fresh">
        <input type="hidden" name="requestId" value={requestId} />
        <input type="hidden" name="keep" value={keep} />
        <section hidden={step !== 1} aria-label="This sprint">
          <p className={STEP} data-step="1" tabIndex={-1}>
            Step 1 of 3 · This sprint
          </p>
          <p className={BOX} data-testid="stretch-line">
            {empty ? 'Nothing recorded yet.' : stretchLine(stretch)}
          </p>
          <p className="mt-3 text-[14px] text-ink-2">
            Start fresh clears your Target, goals, plans, recorded time, streak,
            notes, reminders, Practice attempts, Jobs and Rumi chats, and stops
            a running session. Roadmaps, Practice problems and routines stay,
            back at zero. Your settings, your own reminders still to ring,
            Rumi’s memory and sign-in stay.
          </p>
          <Button type="button" className="mt-4" onClick={() => go(2)}>
            Next
          </Button>
        </section>
        <section hidden={step !== 2} aria-label="Keep it?">
          <p className={STEP} data-step="2" tabIndex={-1}>
            Step 2 of 3 · Keep it?
          </p>
          <fieldset className={ui(CHIPS, 'grid gap-2')}>
            <legend className="sr-only">Keep this sprint</legend>
            <label className={CHOICE}>
              <input
                type="radio"
                name="keep-choice"
                className="m-0 size-4 min-h-0 w-4 flex-none p-0 accent-primary"
                checked={keep === 'yes'}
                disabled={empty}
                onChange={() => setKeep('yes')}
              />
              <span>
                <b>Save as a sprint, then start fresh</b>
                <br />
                <span className="text-[13px] text-meta">
                  Its report and your data stay in Progress → Sprints.
                </span>
              </span>
            </label>
            <label className={CHOICE}>
              <input
                type="radio"
                name="keep-choice"
                className="m-0 size-4 min-h-0 w-4 flex-none p-0 accent-primary"
                checked={keep === 'no'}
                onChange={() => setKeep('no')}
              />
              <span>
                <b>Start fresh without saving</b>
                <br />
                <span className="text-[13px] text-meta">
                  Everything above is gone.
                </span>
              </span>
            </label>
          </fieldset>
          {/* Hidden, not removed, so what was typed stays when the choice changes. */}
          <div className="mt-3 grid gap-2" hidden={keep !== 'yes'}>
            <label>
              Name
              <input name="name" maxLength={80} defaultValue={defaultName} />
            </label>
            <label>
              What I learnt (optional)
              <input name="note" maxLength={280} />
            </label>
          </div>
          <fieldset className={cn(CHIPS, 'mt-4')}>
            <legend className={LABEL}>Next sprint’s length</legend>
            {([null, ...SPRINT_LENGTHS] as const).map((d) => (
              <label key={d ?? 'none'} className={CHIP_CHOICE}>
                <input
                  type="radio"
                  name="nextDays"
                  value={d ?? 'none'}
                  defaultChecked={d === sprintDays}
                />
                {d ? `${d} days` : 'No length'}
              </label>
            ))}
          </fieldset>
          <div className="mt-4 flex gap-2">
            <Button type="button" variant="secondary" onClick={() => go(1)}>
              Back
            </Button>
            <Button type="button" onClick={() => go(3)}>
              Next
            </Button>
          </div>
        </section>
        <section hidden={step !== 3} aria-label="Confirm">
          <p className={STEP} data-step="3" tabIndex={-1}>
            Step 3 of 3 · Confirm
          </p>
          <p className="m-0 mb-3 text-[14.5px] text-ink">
            This can’t be undone. Your encrypted backups keep a copy for up to
            35 days, then it is gone for good.
          </p>
          <label>
            Type {RESET_WORD} to start fresh
            <input
              name="confirm"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.currentTarget.value)}
            />
          </label>
          {lower && (
            <p
              className="mt-2 text-[13px] font-semibold text-danger"
              role="status"
            >
              Type it in capitals: {RESET_WORD}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <Button type="button" variant="secondary" onClick={() => go(2)}>
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={typed.trim() !== RESET_WORD}
            >
              {keep === 'yes' ? 'Save and start fresh' : 'Start fresh'}
            </Button>
          </div>
        </section>
      </ActionForm>
    </div>
  );
}
