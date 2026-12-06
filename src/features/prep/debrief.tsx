'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AGENT_NAME } from '@/features/agent/constants';
import { debriefAction } from './actions';
import { DEBRIEF_QUESTIONS, type DebriefField } from './mock-domain';
import { buttonProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  EYEBROW,
  FORM_MESSAGE,
  PREP_NOTE,
  ui,
} from '@/components/ui/classes';

/**
 * Debrief with Rumi (WI-108): three fixed questions, one at a time, answered in the owner's
 * words and saved on the round. No model reads or writes them.
 */
export function DebriefPanel({
  roundId,
  initial,
}: {
  roundId: string;
  initial: Record<DebriefField, string>;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(initial);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const q = DEBRIEF_QUESTIONS[step];
  const last = step === DEBRIEF_QUESTIONS.length - 1;
  if (result?.ok)
    return (
      <p
        className={ui(FORM_MESSAGE, 'is-success')}
        data-ui="form-message"
        role="status"
      >
        {result.message}
      </p>
    );
  return (
    <form
      className="grid gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!last) return setStep(step + 1);
        start(async () => {
          const r = await debriefAction(roundId, answers);
          setResult(r);
          if (r.ok) router.refresh();
        });
      }}
    >
      <p className={EYEBROW}>
        {AGENT_NAME} asks · {step + 1} of {DEBRIEF_QUESTIONS.length}
      </p>
      <label className="m-0 grid gap-1.5">
        <span className="text-[17px] font-semibold">{q.ask}</span>
        <textarea
          key={q.field}
          rows={5}
          maxLength={2000}
          autoFocus
          value={answers[q.field]}
          onChange={(e) =>
            setAnswers((a) => ({ ...a, [q.field]: e.target.value }))
          }
        />
      </label>
      {result && !result.ok && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="alert">
          {result.message}
        </p>
      )}
      <div className={ACTIONS} data-ui="actions">
        {step > 0 && (
          <button
            type="button"
            {...buttonProps({ variant: 'secondary', size: 'small' })}
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
        )}
        <button {...buttonProps({ size: 'small' })} disabled={pending}>
          {last ? (pending ? 'Saving…' : 'Save debrief') : 'Next'}
        </button>
      </div>
      <p className={PREP_NOTE}>
        Saved on this interview in your words. {AGENT_NAME} never reads them
        back.
      </p>
    </form>
  );
}
