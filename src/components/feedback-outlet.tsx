'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { subscribeFeedback, type Feedback } from './feedback-channel';
import { clearToasts, onToast } from './toast';
import { SUCCESS_VISIBLE_MS, UNDO_VISIBLE_MS, UndoButton } from './action-form';
import { linkProps } from '@/components/ui/button-class';
import { FORM_SUCCESS, ui } from '@/components/ui/classes';

/**
 * Shows the success message (with its Undo or link) of any `ActionForm` that broadcasts on `channel`.
 * Mount it where the list lives, not inside a row, so the message survives the row.
 */
export function FeedbackOutlet({
  channel,
  className = '',
  floating = false,
}: {
  channel: string;
  className?: string;
  /**
   * The answer floats at the foot of the screen where toasts show (WI-158, UX-7): one message
   * there at a time, so it clears the toasts when it shows and steps aside for a new toast.
   */
  floating?: boolean;
}) {
  const [shown, setShown] = useState<Feedback | null>(null);
  useEffect(
    () =>
      subscribeFeedback(channel, (f) => {
        if (floating) clearToasts();
        setShown(f);
      }),
    [channel, floating],
  );
  useEffect(
    () => (floating ? onToast(() => setShown(null)) : undefined),
    [floating],
  );
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(
      () => setShown((s) => (s === shown ? null : s)),
      shown.state.undo || shown.state.link
        ? UNDO_VISIBLE_MS
        : SUCCESS_VISIBLE_MS,
    );
    return () => clearTimeout(timer);
  }, [shown]);
  if (!shown) return null;
  const { state } = shown;
  return (
    <p
      className={ui(FORM_SUCCESS, className)}
      data-ui="form-success"
      role="status"
    >
      <Check size={14} aria-hidden="true" />
      {state.message}
      {state.undo && (
        <UndoButton
          undo={state.undo}
          onDone={() => setShown((s) => (s === shown ? null : s))}
        />
      )}
      {state.link && (
        <Link {...linkProps()} href={state.link.href} prefetch={false}>
          {state.link.label}
        </Link>
      )}
    </p>
  );
}
