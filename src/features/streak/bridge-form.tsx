'use client';
import { useId, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { bridgeStreakAction } from './actions';
import { BRIDGE_REASONS } from './domain';

/**
 * "Bring it back": a reason and one saved point (WI-150). The question says what the day held
 * (WI-156, `bridgeQuestion`), and no reason is chosen for the owner: the select starts on
 * "Choose…" and must be answered.
 */
export function BridgeForm({
  ready,
  question,
}: {
  ready: boolean;
  question: string;
}) {
  const [reason, setReason] = useState('');
  const id = useId();
  return (
    <ActionForm
      action={bridgeStreakAction}
      label="Bring the streak back"
      className="flex flex-wrap items-end gap-2"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="m-0 text-[0.85rem] text-ink-2">
          {question}
        </label>
        <select
          id={id}
          name="reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-10 min-h-10 rounded-md px-2 text-[0.9rem]"
        >
          <option value="" disabled>
            Choose…
          </option>
          {BRIDGE_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      {reason === 'Other' && (
        <label className="m-0 flex flex-col gap-1 text-[0.85rem] text-ink-2">
          In your words
          <input name="other" maxLength={200} required className="h-10" />
        </label>
      )}
      <Button disabled={!ready}>Bring it back · 1 point</Button>
    </ActionForm>
  );
}
