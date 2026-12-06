'use client';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS, CARD, EYEBROW, MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** Any route error lands here; the digest ties it to the server log without exposing details. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className={CARD} role="alert">
      <p className={EYEBROW}>Something went wrong</p>
      <h1>This page could not be loaded.</h1>
      <p className={ui(MUTED, 'mb-5')}>
        Nothing you saved is lost. Try again, or go back to Today.
        {error.digest ? ` Reference ${error.digest}.` : ''}
      </p>
      <div className={ACTIONS} data-ui="actions">
        <Button onClick={reset}>Try again</Button>
        <Link
          prefetch={false}
          {...buttonProps({ variant: 'secondary' })}
          href="/today"
        >
          Back to Today
        </Link>
      </div>
    </section>
  );
}
