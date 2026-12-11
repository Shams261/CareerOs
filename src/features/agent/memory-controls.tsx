'use client';
import { useState, useTransition } from 'react';
import type { ActionState } from '@/lib/action-state';
import { buttonProps } from '@/components/ui/button-class';
import { CHECK, MUTED, SEGMENTS, ui } from '@/components/ui/classes';
import { publishToast } from '@/components/toast';

/** The style chips (WI-100): a radio row that saves on choice, like the theme switch. */
export function StyleSwitch({
  style,
  action,
  options,
}: {
  style: string;
  action: (f: FormData) => Promise<void>;
  options: [string, string][];
}) {
  return (
    <form action={action} className={SEGMENTS} aria-label="Style">
      {options.map(([value, word]) => (
        <label key={value} data-on={style === value || undefined}>
          <input
            type="radio"
            name="style"
            value={value}
            defaultChecked={style === value}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          />
          {word}
        </label>
      ))}
      <noscript>
        <button {...buttonProps({ variant: 'secondary', size: 'small' })}>
          Save
        </button>
      </noscript>
    </form>
  );
}

/** The switch for notes from conversations: saves on change, says what it did. */
export function MemoryToggle({
  enabled,
  action,
  label,
}: {
  enabled: boolean;
  action: (state: ActionState, f: FormData) => Promise<ActionState>;
  /** WI-165: as a row's one switch, named for a screen reader; it says nothing when it worked. */
  label?: string;
}) {
  const [on, setOn] = useState(enabled);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (label)
    return (
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          const f = new FormData();
          if (next) f.set('enabled', 'on');
          start(async () => {
            const r = await action({ message: '' }, f);
            if (!r.ok) {
              setOn(!next);
              publishToast(r.message);
            }
          });
        }}
      />
    );
  return (
    <label className={ui(CHECK, 'm-0')} data-ui="check">
      <input
        type="checkbox"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          const f = new FormData();
          if (next) f.set('enabled', 'on');
          start(async () => {
            const r = await action({ message: '' }, f);
            setMessage(r.message);
            if (!r.ok) setOn(!next);
          });
        }}
      />
      {on ? 'On' : 'Off'}
      {message && (
        <span className={ui(MUTED, 'text-[13px]')} role="status">
          {' '}
          · {message}
        </span>
      )}
    </label>
  );
}
