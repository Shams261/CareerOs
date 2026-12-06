'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import type { ActionState } from '@/lib/action-state';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS } from '@/components/ui/classes';

/**
 * Delete with one confirmation (WI-060): the first press asks in place, naming what goes;
 * Delete then runs the action, Keep backs out. Used where Undo cannot bring everything back.
 */
export function ConfirmDelete({
  action,
  id,
  label,
  name,
  question,
  broadcast,
  closeOnSuccess = false,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  id: string;
  /** "Delete application", "Hide problem". */
  label: string;
  /** What a screen reader hears where several rows have the same button: "Delete routine DSA". */
  name?: string;
  /** "Delete Northwind Labs, its 2 interviews and its history?" */
  question: string;
  broadcast?: string;
  /** Close the surrounding panel after the delete, so the Undo outside it is in view. */
  closeOnSuccess?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        {...buttonProps({ variant: 'destructive', size: 'small' })}
        aria-label={name}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    );
  return (
    <ActionForm
      action={action}
      label={name ?? label}
      broadcast={broadcast}
      closeOnSuccess={closeOnSuccess}
      className="look:grid look:gap-2 look:rounded-md look:border look:border-danger-soft look:bg-surface-2 look:p-3"
      onSuccess={() => setAsking(false)}
    >
      <input type="hidden" name="id" value={id} />
      <p className="look:m-0 look:font-semibold look:text-ink">{question}</p>
      <div className={ACTIONS} data-ui="actions">
        <Button variant="destructive" size="small">
          {label}
        </Button>
        <button
          type="button"
          {...buttonProps({ variant: 'secondary', size: 'small' })}
          onClick={() => setAsking(false)}
        >
          Keep
        </button>
      </div>
    </ActionForm>
  );
}
