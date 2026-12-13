'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { SEGMENTS } from '@/components/ui/classes';
import { sprintLengthAction } from './actions';
import { SPRINT_LENGTHS } from './domain';

/** Settings → Sprint length (WI-169): None, 7, 14 or 30 days; saved as soon as it is chosen. */
export function SprintLengthChoice({ days }: { days: number | null }) {
  const [value, setValue] = useState<number | null>(days);
  return (
    <ActionForm
      action={sprintLengthAction}
      label="Sprint length"
      quiet
      onSettled={(r) => {
        if (!r.ok) setValue(days);
      }}
    >
      <span className={SEGMENTS} role="radiogroup" aria-label="Sprint length">
        {([null, ...SPRINT_LENGTHS] as const).map((d) => (
          <label key={d ?? 'none'} data-on={value === d || undefined}>
            <input
              type="radio"
              name="days"
              value={d ?? 'none'}
              checked={value === d}
              onChange={(e) => {
                setValue(d);
                e.currentTarget.form?.requestSubmit();
              }}
              // The chosen length again once it has run out starts a new count from today.
              onClick={(e) => {
                if (value === d && d) e.currentTarget.form?.requestSubmit();
              }}
            />
            {d ? `${d} days` : 'None'}
          </label>
        ))}
      </span>
    </ActionForm>
  );
}
