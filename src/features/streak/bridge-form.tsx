'use client';
import { useId, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { bridgeStreakAction } from './actions';
import { BRIDGE_REASONS } from './domain';

/**
 * "Bring it back": a reason and one saved point (WI-150). The question says what the day held
 * (WI-156, `bridgeQuestion`), and no reason is chosen for the owner: the select starts on
 * "Choose…" and must be answered. Since WI-184 the button is always pressable: asked before
 * today counts, the run is held and comes back once it does (the owner chose a reason, pressed
 * Enter on a disabled button and was told nothing). The fields sit in one wrapping row inside
 * the form (its own fieldset took the form's classes, so they touched).
 */
export function BridgeForm({ question }: { question: string }) {
  const [reason, setReason] = useState('');
  const id = useId();
  return (
    <ActionForm action={bridgeStreakAction} label="Bring the streak back">
      {/* The question on its own line; under it the answer and the button, side by side. */}
      <label htmlFor={id} className="m-0 mb-2 block text-row-2 text-ink-2">
        {question}
      </label>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
        <select
          id={id}
          name="reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-11 min-h-11 w-64 max-w-full rounded-md px-2 text-body"
        >
          <option value="" disabled>
            Choose…
          </option>
          {BRIDGE_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        {reason === 'Other' && (
          <label className="m-0 flex min-w-0 flex-col gap-1.5 text-row-2 text-ink-2">
            In your words
            <input
              name="other"
              maxLength={200}
              required
              className="h-11 w-64 max-w-full"
            />
          </label>
        )}
        <Button className="min-h-11">Bring it back · 1 point</Button>
      </div>
    </ActionForm>
  );
}
