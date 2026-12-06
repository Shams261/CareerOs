'use client';
import { useRef, type ReactNode } from 'react';
import { ActionForm } from '@/components/action-form';
import { prepDoneAction } from './actions';

/**
 * A prep item as a checkbox (WI-017): ticking it submits at once, the row strikes through
 * immediately, and the box comes back if the server refuses.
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
      className="min-w-0 flex-[1_0_auto] [&_[data-ui~=form-message]]:mt-1 [&_[data-ui~=form-success]]:mt-1 [&_fieldset]:m-0 [&_fieldset]:min-w-0 [&_fieldset]:border-0 [&_fieldset]:p-0"
      onSettled={(r) => {
        if (!r.ok && box.current) box.current.checked = completed;
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="completed" value={String(!completed)} />
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          ref={box}
          type="checkbox"
          className="peer mx-0 mt-[3px] mb-0"
          defaultChecked={completed}
          aria-label={`Done: ${title}`}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
        />
        {/* Ticked, the words are struck through at once. */}
        <span className="peer-checked:text-meta peer-checked:line-through">
          {children}
        </span>
      </label>
    </ActionForm>
  );
}
