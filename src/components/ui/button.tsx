'use client';
import { useFormStatus } from 'react-dom';
import { buttonClass, buttonHook, type ButtonLook } from './button-class';
import type { ButtonHTMLAttributes } from 'react';

/**
 * The one button. `variant`, `size` and `tone` pick the look; `className` adds the caller's own
 * utilities (`mt-3`). Inside an `ActionForm` the fieldset owns the pending state.
 */
export function Button({
  className,
  disabled,
  variant = 'primary',
  size,
  tone,
  hook,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & ButtonLook) {
  const { pending } = useFormStatus();
  const look = { variant, size, tone, hook };
  return (
    <button
      className={buttonClass(look, className)}
      data-ui={buttonHook(look)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    />
  );
}
