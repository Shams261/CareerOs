'use client';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS, CARD, EYEBROW, MUTED, ui } from '@/components/ui/classes';

/**
 * A Roadmap page that failed (WI-158, ARCH-14): the error stays inside the page, with the menu
 * and the header around it, and the digest ties it to the server log without its details.
 */
export default function RoadmapError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className={CARD} role="alert">
      <p className={EYEBROW}>Something went wrong</p>
      <h1>This roadmap could not be loaded.</h1>
      <p className={ui(MUTED, 'mb-5')}>
        Nothing you saved is lost. Try again, or go back to the Roadmap.
        {error.digest ? ` Reference ${error.digest}.` : ''}
      </p>
      <div className={ACTIONS} data-ui="actions">
        <Button onClick={reset}>Try again</Button>
        <Link
          prefetch={false}
          {...buttonProps({ variant: 'secondary' })}
          href="/roadmap"
        >
          Back to Roadmap
        </Link>
      </div>
    </section>
  );
}
