'use client';
import { useRef, type ReactNode } from 'react';
import { ActionForm } from '@/components/action-form';
import { prepDoneAction } from './actions';

/**
 * A prep item as a checkbox (WI-017): ticking it submits at once, the row strikes through
 * immediately, and the box comes back if the server refuses. The title wraps inside the card
 * (WI-160, UX-2: it ran past it and scrolled a phone sideways), and on a phone the whole
 * line, at least 44px tall, is the box's target.
 */
export function PrepCheck({
  id,
  completed,
  title,
  children,
}: {
  id: string;
  completed: boolean;
  title: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <ActionForm
      action={prepDoneAction}
      className="min-w-0 [&_[data-ui~=form-message]]:mt-1 [&_[data-ui~=form-success]]:mt-1 [&_fieldset]:m-0 [&_fieldset]:min-w-0 [&_fieldset]:border-0 [&_fieldset]:p-0"
      onSettled={(r) => {
        if (!r.ok && box.current) box.current.checked = completed;
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="completed" value={String(!completed)} />
      <label className="m-0 flex min-w-0 cursor-pointer items-start gap-2.5 phone:min-h-11 phone:items-center">
        <input
          ref={box}
          type="checkbox"
          className="peer mx-0 mt-[3px] mb-0 size-[22px] min-h-0 shrink-0 phone:mt-0"
          defaultChecked={completed}
          aria-label={`Done: ${title}`}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
        />
        {/* Ticked, the words are struck through at once. */}
        <span className="min-w-0 [overflow-wrap:anywhere] peer-checked:text-meta peer-checked:line-through">
          {children}
        </span>
      </label>
    </ActionForm>
  );
}
