'use client';
import { RumiPose } from './pose';
import { useState, useTransition } from 'react';
import { AGENT_NAME } from '@/features/agent/constants';
import { keepSummaryAction, weekSummaryAction } from './actions';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS, EYEBROW, FORM_MESSAGE } from '@/components/ui/classes';

/**
 * The Weekly review (WI-110; read only since WI-157): Rumi's two sentences on the week, on a press. The owner
 * edits them, then Keep puts them into What went well? as a draft, or Remove drops them.
 * Nothing is stored before Keep.
 */
export function WeekSummary({ monday }: { monday: string }) {
  const [text, setText] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  if (gone) return null;
  if (text === null)
    return (
      <div className="my-3 flex items-center gap-3">
        <RumiPose pose="calendar" size={80} />
        <button
          type="button"
          {...buttonProps(
            { variant: 'secondary', size: 'small' },
            'justify-self-start',
          )}
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() =>
            start(async () => {
              setMessage(null);
              const r = await weekSummaryAction(monday);
              if (r.ok) setText(r.text);
              else setMessage(r.message);
            })
          }
        >
          {pending
            ? `${AGENT_NAME} is reading the week…`
            : `Sum up the week with ${AGENT_NAME}`}
        </button>
        {message && (
          <p className={FORM_MESSAGE} data-ui="form-message" role="alert">
            {message}
          </p>
        )}
      </div>
    );
  return (
    <div className="relative my-3 grid gap-2">
      <RumiPose
        pose="calendar"
        size={64}
        className="absolute -top-2.5 right-0"
      />
      <label htmlFor="week-summary-text" className={EYEBROW}>
        {AGENT_NAME} on this week
      </label>
      <textarea
        id="week-summary-text"
        className="w-full"
        rows={3}
        maxLength={1000}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {message && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          {message}
        </p>
      )}
      <div className={ACTIONS} data-ui="actions">
        <button
          type="button"
          {...buttonProps({ size: 'small' }, 'justify-self-start')}
          disabled={pending || !text.trim()}
          onClick={() =>
            start(async () => {
              const r = await keepSummaryAction(monday, text);
              setMessage(r.message);
            })
          }
        >
          Keep in What went well?
        </button>
        <button
          type="button"
          {...buttonProps(
            { variant: 'secondary', size: 'small' },
            'justify-self-start',
          )}
          onClick={() => setGone(true)}
        >
          Remove
        </button>
      </div>
    </div>
  );
}
