'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { logWorkAction } from './actions';

const KINDS = [
  ['DSA', 'DSA'],
  ['SYSTEM_DESIGN', 'System design'],
  ['TECHNICAL', 'Technical'],
  ['JOB_SEARCH', 'Job search'],
  ['OTHER', 'Other'],
] as const;
const LENGTHS = [25, 45, 60, 90, 120] as const;
const chip = (on: boolean) =>
  cn(
    'm-0 flex min-h-10 cursor-pointer items-center rounded-pill border px-3.5 text-[0.92rem] font-medium',
    on
      ? 'border-primary bg-primary-soft text-primary'
      : 'border-border bg-surface text-ink-2',
  );

/**
 * "Log what I did" (WI-149): work already done, in three answers: what, which kind, how
 * long. It ends now and is saved as a finished block with its time, so the day and the week
 * count it like a session that ran in Focus.
 */
export function LogWorkForm() {
  const [kind, setKind] = useState<string>('DSA');
  const [minutes, setMinutes] = useState<number>(45);
  return (
    <ActionForm
      action={logWorkAction}
      label="Log what I did"
      className="flex flex-col gap-4"
      resetOnSuccess
      closePanelOnSuccess
      broadcast="blocks"
    >
      <label>
        What did you work on?
        <input
          name="title"
          required
          maxLength={160}
          autoFocus
          placeholder="Two Sum, interview prep, system design notes…"
        />
      </label>
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[0.9rem] text-ink-2">Kind</legend>
        {KINDS.map(([value, label]) => (
          <label key={value} className={chip(kind === value)}>
            <input
              type="radio"
              className="sr-only"
              name="category"
              value={value}
              checked={kind === value}
              onChange={() => setKind(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[0.9rem] text-ink-2">
          How long, ending now
        </legend>
        {LENGTHS.map((m) => (
          <label key={m} className={chip(minutes === m)}>
            <input
              type="radio"
              className="sr-only"
              name="minutes"
              value={m}
              checked={minutes === m}
              onChange={() => setMinutes(m)}
            />
            {m < 60 ? `${m} min` : m === 60 ? '1 hour' : `${m / 60} hours`}
          </label>
        ))}
      </fieldset>
      <Button>Log it</Button>
    </ActionForm>
  );
}
