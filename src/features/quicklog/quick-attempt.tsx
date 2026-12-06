'use client';
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { quickAttemptAction } from './actions';
import { FORM_SUCCESS, ui } from '@/components/ui/classes';

const ANSWERS = [
  ['YES', 'On my own', 'Solid'],
  ['PARTIAL', 'With hints', 'Okay'],
  ['NO', 'Needed the solution', 'Shaky'],
] as const;
const LENGTHS = [15, 25, 45, 60, 90] as const;

/**
 * "How did it go?" as three buttons (WI-149): one press saves the attempt. After a session
 * for this problem its minutes are already known; otherwise the time spent is one optional
 * chip. The confidence follows the answer; the detailed form under it still sets anything.
 */
export function QuickAttempt({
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
  const [minutes, setMinutes] = useState<number | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 10_000);
    return () => clearTimeout(t);
  }, [note]);
  // The finished session is spent by the first attempt it is logged with.
  const session = round.n === 0 ? finished : null;
  return (
    <ActionForm
      key={round.n}
      action={quickAttemptAction}
      label="How did it go?"
      className="flex flex-col gap-3"
      onSettled={(result) => {
        if (!result.ok) return;
        setNote(result.message ?? 'Saved.');
        setMinutes(null);
        setRound((r) => ({ n: r.n + 1, id: crypto.randomUUID() }));
      }}
    >
      <input type="hidden" name="problemId" value={problemId} />
      <input type="hidden" name="requestId" value={round.id} />
      {session ? (
        <>
          <input type="hidden" name="blockId" value={session.blockId} />
          <p className="m-0 text-[0.95rem] text-ink-2">
            <b className="text-ink">{session.minutes} min</b> recorded just now.
          </p>
        </>
      ) : (
        <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0">
          <legend className="float-left mr-1 p-0 text-[0.9rem] text-ink-2">
            Time spent (optional)
          </legend>
          {LENGTHS.map((m) => (
            <label
              key={m}
              className={cn(
                'm-0 flex min-h-9 cursor-pointer items-center rounded-pill border px-3 text-[0.88rem] font-medium',
                minutes === m
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-border bg-surface text-ink-2',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={minutes === m}
                onChange={() => setMinutes(minutes === m ? null : m)}
              />
              {m} min
            </label>
          ))}
          <input type="hidden" name="minutes" value={minutes ?? ''} />
        </fieldset>
      )}
      <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
        {ANSWERS.map(([value, label, word]) => (
          <Button
            key={value}
            name="result"
            value={value}
            variant="secondary"
            className="min-h-14 flex-col items-start gap-0.5 px-4 py-2.5 text-left"
          >
            <span className="font-semibold">{label}</span>
            <span className="text-[0.8rem] font-normal text-meta">
              saves as {word}
            </span>
          </Button>
        ))}
      </div>
      {note && (
        <p
          className={ui(FORM_SUCCESS, 'm-0')}
          data-ui="form-success"
          role="status"
        >
          <Check size={14} aria-hidden="true" /> {note}
        </p>
      )}
    </ActionForm>
  );
}
