'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AGENT_NAME } from '@/features/agent/constants';
import { draftWeekAction } from './actions';
import { buttonProps } from '@/components/ui/button-class';
import { FORM_MESSAGE } from '@/components/ui/classes';

/**
 * Rumi drafts next week as plan cards, one per day (WI-107). Since WI-157 it sits on Goal when
 * next week is shown and planned from the routines, a secondary button beside Goal's own add.
 */
export function DraftWeekButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="draft-week">
      <button
        type="button"
        {...buttonProps({ variant: 'secondary' })}
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await draftWeekAction();
            if (r.ok) router.push(r.href);
            else setError(r.message);
          })
        }
      >
        {pending
          ? `${AGENT_NAME} is drafting next week…`
          : `Draft next week with ${AGENT_NAME}`}
      </button>
      {error && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
