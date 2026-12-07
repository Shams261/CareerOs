'use client';
import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { quickAttemptAction } from '@/features/quicklog/actions';
import { FORM_SUCCESS, ui } from '@/components/ui/classes';
import { problemNotesAction } from './actions';

const ANSWERS = [
  ['YES', 'On my own'],
  ['PARTIAL', 'With hints'],
  ['NO', 'Needed the solution'],
] as const;
const CARD =
  'mb-6 scroll-mt-24 rounded-xl border border-border bg-surface p-5 [box-shadow:var(--shadow-sm)] phone:p-4';
/** A card's heading: 17px semibold, a little tight, as Home's and Goal's. */
const HEADING =
  'm-0 mb-3 text-[17px] leading-snug font-semibold tracking-[-0.01em]';

/**
 * "How did it go?" (WI-149, WI-155): always on a problem's page, three buttons, one press is the
 * attempt. After a session for this problem (`?block=`) its minutes go with the answer and the
 * card is focused; otherwise "Add details" holds the minutes alone.
 */
export function HowDidItGo({
  problemId,
  requestId,
  finished,
}: {
  problemId: string;
  requestId: string;
  /** The session just finished for this problem, with its recorded minutes. */
  finished: { blockId: string; minutes: number } | null;
}) {
  // Each saved attempt draws a new id, so a retry is deduplicated and a new attempt never is.
  const [round, setRound] = useState({ n: 0, id: requestId });
  const [details, setDetails] = useState(false);
  const [saved, setSaved] = useState('');
  const box = useRef<HTMLElement>(null);
  // After a session, the card comes into view with its first answer focused (UX-1).
  useEffect(() => {
    if (!finished) return;
    box.current?.scrollIntoView({ block: 'nearest' });
    box.current
      ?.querySelector<HTMLButtonElement>('button[name="result"]')
      ?.focus({ preventScroll: true });
  }, [finished]);
  // The finished session is spent by the first attempt it is logged with.
  const session = round.n === 0 ? finished : null;
  return (
    <section ref={box} className={CARD} aria-labelledby="attempt-heading">
      <h2 id="attempt-heading" className={HEADING}>
        How did it go?
      </h2>
      <ActionForm
        key={round.n}
        action={quickAttemptAction}
        label="How did it go?"
        onSettled={(result) => {
          if (!result.ok) return;
          setSaved(result.message ?? 'Saved.');
          setDetails(false);
          setRound((r) => ({ n: r.n + 1, id: crypto.randomUUID() }));
        }}
      >
        <input type="hidden" name="problemId" value={problemId} />
        <input type="hidden" name="requestId" value={round.id} />
        {/* ActionForm puts its children in a fieldset: the layout is this box's own. */}
        <div className="flex flex-col gap-3">
          {session && (
            <>
              <input type="hidden" name="blockId" value={session.blockId} />
              <p className="m-0 text-[0.95rem] text-ink-2">
                <b className="text-ink">{session.minutes} min</b> recorded just
                now.
              </p>
            </>
          )}
          <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
            {ANSWERS.map(([value, label]) => (
              <Button
                key={value}
                name="result"
                value={value}
                variant="secondary"
                className="min-h-12 px-4 py-2.5 font-semibold"
              >
                {label}
              </Button>
            ))}
          </div>
          {/* The minutes go with the same press (UX-16): the question is never asked twice. */}
          {!session && (
            <div>
              <button
                type="button"
                className="min-h-9 cursor-pointer border-0 bg-transparent p-0 text-[13px] font-semibold text-primary underline-offset-4 hover:underline"
                aria-expanded={details}
                aria-controls={`attempt-details-${problemId}`}
                onClick={() => setDetails((d) => !d)}
              >
                Add details
              </button>
              <div
                id={`attempt-details-${problemId}`}
                hidden={!details}
                className="mt-2"
              >
                <label className="m-0 grid max-w-40 gap-1 text-[0.9rem]">
                  Minutes
                  <input
                    name="minutes"
                    type="number"
                    min="5"
                    max="600"
                    inputMode="numeric"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </ActionForm>
      {saved && (
        <p
          className={ui(FORM_SUCCESS, 'mt-3 mb-0')}
          data-ui="form-success"
          role="status"
        >
          <Check size={14} aria-hidden="true" /> {saved}
        </p>
      )}
    </section>
  );
}

/** "What I learned" (WI-155): the problem's own notes, saved with one button. */
export function WhatILearned({
  problemId,
  notes,
}: {
  problemId: string;
  notes: string;
}) {
  return (
    <section className={CARD} aria-labelledby="notes-heading">
      <h2 id="notes-heading" className={HEADING}>
        Notes
      </h2>
      {/* The box, then Save under it at the left: one 12px step between them. */}
      <ActionForm action={problemNotesAction} label="What I learned">
        <input type="hidden" name="id" value={problemId} />
        {/* ActionForm puts its children in a fieldset: the layout is this box's own. */}
        <div className="flex flex-col items-start gap-3">
          <label className="m-0 grid w-full gap-1.5 text-[13px] font-medium text-ink-2">
            What I learned
            <textarea
              name="notes"
              rows={5}
              maxLength={2000}
              defaultValue={notes}
              className="m-0 min-h-32 px-3 py-2.5 text-[15px] leading-relaxed text-ink"
            />
          </label>
          <Button
            variant="secondary"
            className="min-h-10 py-0 pointer-coarse:min-h-11"
          >
            Save
          </Button>
        </div>
      </ActionForm>
    </section>
  );
}
