'use client';
import type { ComponentProps } from 'react';
import { TIME_PATTERN, tidyTime, typedTime } from '@/lib/time-input';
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
> & {
  /** The field's value after each keystroke and after it is tidied on leaving. */
  onValue?: (value: string) => void;
};

/**
 * The one time field (the 24-hour rule): a text field that takes "HH:MM". A browser's time
 * picker follows the device's locale and shows "02:30 PM", so it is not used anywhere. The
 * colon goes in while typing and the time is tidied when the field is left ("930" → "09:30");
 * a time it cannot read stays as typed and the pattern refuses it. It posts exactly what the
 * picker posted: "HH:MM", or "" when an optional field is left empty.
 */
export function TimeField({
  className,
  onChange,
  onBlur,
  onKeyDown,
  onValue,
  ...props
}: Props) {
  /** Tidies the typed time in place and tells the caller when that changed it. */
  const tidy = (el: HTMLInputElement) => {
    const next = tidyTime(el.value);
    if (next === el.value) return;
    el.value = next;
    onValue?.(next);
  };
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      pattern={TIME_PATTERN}
      placeholder="14:30"
      maxLength={5}
      title="24-hour time, such as 14:30"
      data-ui="time-field"
      className={cn('tabular-nums', className)}
      onChange={(event) => {
        const el = event.currentTarget;
        const native = event.nativeEvent as InputEvent;
        const atEnd = el.selectionStart === el.value.length;
        if (native.inputType?.startsWith('insert') && atEnd) {
          const next = typedTime(el.value);
          if (next !== el.value) el.value = next;
        }
        onChange?.(event);
        onValue?.(el.value);
      }}
      onBlur={(event) => {
        tidy(event.currentTarget);
        onBlur?.(event);
      }}
      onKeyDown={(event) => {
        // Enter sends the form without leaving the field: "930" is tidied before the check.
        if (event.key === 'Enter') tidy(event.currentTarget);
        onKeyDown?.(event);
      }}
    />
  );
}
