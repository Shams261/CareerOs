'use client';
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import type { ActionState } from '@/lib/action-state';
import { attemptAction } from './actions';
import { Button } from '@/components/ui/button';
import {
  DSA_FORM,
  FORM_SUCCESS,
  MUTED,
  ui,
  CHIPS,
  CHIP_CHOICE,
  CHOICE_ON,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

const inferred = { YES: 'GREEN', PARTIAL: 'YELLOW', NO: 'RED' } as const;
type How = keyof typeof inferred;

/**
 * Three lines (WI-091, the shape of Add a block on Today): "How did it go?" as three chips,
 * the confidence as three chips with the minutes beside them (WI-093), and the two notes
 * behind links. The answer chooses the confidence; the owner can still change it. Minutes are prefilled from a running DSA
 * session when there is one. A saved attempt remounts the form, so nothing stale stays shown.
 */
export function AttemptForm({
  problemId,
  requestId,
  defaultMinutes,
}: {
  problemId: string;
  requestId: string;
  defaultMinutes: number | null;
}) {
  // The first round uses the server's id; each later round draws its own, so a retry of one
  // submission is still deduplicated while a new attempt never is.
  const [round, setRound] = useState({ n: 0, id: requestId });
  // The answer outlives the reset (WI-095): the fields remount, the line stays a while.
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 8000);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <>
      {note && (
        <p
          className={ui(
            FORM_SUCCESS,
            'mx-0 mt-0 mb-3 inline-flex items-center gap-1.5',
          )}
          data-ui="form-success"
          role="status"
        >
          <Check size={14} aria-hidden="true" /> {note}
        </p>
      )}
      <AttemptFields
        key={round.n}
        problemId={problemId}
        requestId={round.id}
        defaultMinutes={defaultMinutes}
        onSaved={(result) => {
          setNote(result.message ?? 'Attempt saved.');
          setRound((r) => ({ n: r.n + 1, id: crypto.randomUUID() }));
        }}
      />
    </>
  );
}

function AttemptFields({
  problemId,
  requestId,
  defaultMinutes,
  onSaved,
}: {
  problemId: string;
  requestId: string;
  defaultMinutes: number | null;
  onSaved: (result: ActionState) => void;
}) {
  // Nothing is chosen until the owner answers; Save stays blocked until then.
  const [how, setHow] = useState<How | null>(null);
  const [confidence, setConfidence] = useState<string>('');
  const [touched, setTouched] = useState(false);
  const [mistakeOpen, setMistakeOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const choose = (value: How) => {
    setHow(value);
    if (!touched) setConfidence(inferred[value]);
  };
  return (
    <ActionForm
      action={attemptAction}
      label="Record attempt"
      className={DSA_FORM}
      onSettled={(result) => {
        if (result.ok) onSaved(result);
      }}
    >
      <input type="hidden" name="problemId" value={problemId} />
      <input type="hidden" name="requestId" value={requestId} />
      <fieldset className={ui(CHIPS, 'look:mt-4')}>
        <legend>How did it go?</legend>
        {(
          [
            ['YES', 'On my own'],
            ['PARTIAL', 'With hints'],
            ['NO', 'Needed the solution'],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={cn(CHIP_CHOICE, how === value && CHOICE_ON)}
          >
            <input
              type="radio"
              name="solvedIndependently"
              value={value}
              checked={how === value}
              onChange={() => choose(value)}
              required
            />
            {label}
          </label>
        ))}
      </fieldset>
      {/* The confidence as chips, chosen by the answer and open to change, with the minutes
          beside them (WI-093). */}
      <div className="mx-0 mt-3.5 mb-3 flex flex-wrap items-end gap-x-7 gap-y-3">
        <fieldset className={ui(CHIPS, 'm-0')}>
          <legend>Confidence now</legend>
          {(
            [
              ['GREEN', 'Solid'],
              ['YELLOW', 'Okay'],
              ['RED', 'Shaky'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={cn(CHIP_CHOICE, confidence === value && CHOICE_ON)}
            >
              <input
                type="radio"
                name="confidenceAfter"
                value={value}
                checked={confidence === value}
                onChange={() => {
                  setTouched(true);
                  setConfidence(value);
                }}
                required
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="m-0">
          Minutes{' '}
          <span className={MUTED}>
            {defaultMinutes ? '(from the session)' : '(optional)'}
          </span>
          <input
            className="mb-0 w-24"
            name="durationMinutes"
            type="number"
            min="1"
            max="1440"
            defaultValue={defaultMinutes ?? ''}
          />
        </label>
      </div>
      {/* The two notes stay behind links until there is something to write (WI-091). */}
      <div className="mx-0 mt-0 mb-3 flex gap-4 text-[13px] empty:hidden">
        {!mistakeOpen && (
          <Button
            type="button"
            variant="link"
            aria-expanded={false}
            onClick={() => setMistakeOpen(true)}
          >
            + What did you miss
          </Button>
        )}
        {!noteOpen && (
          <Button
            type="button"
            variant="link"
            aria-expanded={false}
            onClick={() => setNoteOpen(true)}
          >
            + Note
          </Button>
        )}
      </div>
      {mistakeOpen && (
        <label>
          What did you miss?
          <textarea
            name="mistake"
            rows={2}
            maxLength={1000}
            autoFocus
            placeholder="Pattern, edge case, or implementation mistake"
          />
        </label>
      )}
      {noteOpen && (
        <label>
          Note
          <textarea name="notes" rows={2} maxLength={2000} autoFocus />
        </label>
      )}
      <Button>Save attempt</Button>
    </ActionForm>
  );
}
