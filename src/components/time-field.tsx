'use client';
import { useEffect, useRef, type ComponentProps } from 'react';
import { clockOf, to24 } from '@/lib/time-input';
import { cn } from '@/lib/utils';

type Props = Omit<
  ComponentProps<'input'>,
  | 'type'
  | 'inputMode'
  | 'autoComplete'
  | 'pattern'
  | 'placeholder'
  | 'maxLength'
  | 'title'
  | 'value'
  | 'defaultValue'
> & {
  /** A time set from outside ("HH:MM"), shown whenever the field is not being typed in. */
  value?: string;
  /** The first time ("HH:MM"). */
  defaultValue?: string;
  /** The time as "HH:MM" after each keystroke (as typed while it cannot be read yet). */
  onValue?: (value: string) => void;
};

/** "HH:MM" as the field shows it; anything else as it is. */
const shown = (v: string | undefined) => (v ? clockOf(v) : '');
const MESSAGE = 'Type a time such as 9:30 AM.';
/** Says in the browser's own words when what is typed is not a time. */
const check = (el: HTMLInputElement) =>
  el.setCustomValidity(el.value.trim() && !to24(el.value) ? MESSAGE : '');

/**
 * The one time field, 12-hour since WI-178 (the owner's ask of 2026-12-14: "24 is confusing").
 * A text field, not the browser's picker (which follows the device's locale): it shows
 * "9:30 AM" and reads "9:30 am", "930p", "9 pm" and "21:30" too, tidied to "9:30 PM" when it
 * is left. It posts what is shown; the form's `localTime` reads it as "HH:MM". The field is
 * not controlled, so a restored draft and a form's reset keep working; a `value` from outside
 * is put in only while it is not being typed in.
 */
export function TimeField({
  className,
  value,
  defaultValue,
  onChange,
  onBlur,
  onFocus,
  onValue,
  ref: outer,
  ...props
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  /** The field's own ref and the caller's (React 19 passes `ref` as a prop). */
  const both = (el: HTMLInputElement | null) => {
    ref.current = el;
    if (typeof outer === 'function') outer(el);
    else if (outer) outer.current = el;
  };
  const typing = useRef(false);
  // A form's reset puts the first time back; a stale refusal goes with it.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const clear = () => ref.current?.setCustomValidity('');
    form.addEventListener('reset', clear);
    return () => form.removeEventListener('reset', clear);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || value === undefined || typing.current) return;
    const next = shown(value);
    if (to24(el.value) !== to24(next)) el.value = next;
    check(el);
  }, [value]);
  return (
    <input
      {...props}
      ref={both}
      type="text"
      autoComplete="off"
      placeholder="9:30 AM"
      maxLength={10}
      title="A time such as 9:30 AM"
      data-ui="time-field"
      defaultValue={shown(value ?? defaultValue)}
      className={cn('tabular-nums', className)}
      onFocus={(event) => {
        typing.current = true;
        onFocus?.(event);
      }}
      onChange={(event) => {
        const el = event.currentTarget;
        check(el);
        onChange?.(event);
        onValue?.(to24(el.value) ?? el.value);
      }}
      onBlur={(event) => {
        typing.current = false;
        const el = event.currentTarget;
        const read = to24(el.value);
        if (read && el.value !== clockOf(read)) el.value = clockOf(read);
        check(el);
        onBlur?.(event);
      }}
    />
  );
}
