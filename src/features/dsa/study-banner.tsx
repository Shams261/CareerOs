import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * What the owner is studying now (WI-155): "Current study", or "Let's start" before the owner
 * has chosen a pattern; the phase, the pattern and its progress on one line; then its next
 * problem or lesson with the length and Start. When nothing is left in the pattern, the next
 * pattern is offered instead.
 */
export function StudyBanner({
  eyebrow,
  line,
  next,
  action,
}: {
  eyebrow: string;
  /** "Essentials › Arrays & Hashing · 9 of 17 solved". */
  line: ReactNode;
  /** The next item, or the next pattern on offer. */
  next: ReactNode;
  /** Start with its length, or the next pattern's Start. */
  action: ReactNode;
}) {
  return (
    <section
      className="mb-2 rounded-xl border-2 border-outline bg-surface p-5 [box-shadow:var(--shadow-poster-sm)] phone:p-4"
      aria-label={eyebrow}
      data-ui="study-banner"
    >
      <p className="m-0 text-label font-bold tracking-[0.1em] text-meta uppercase">
        {eyebrow}
      </p>
      <h2 className="m-0 mt-1.5 text-[20px] leading-snug font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] phone:text-[18px]">
        {line}
      </h2>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <p className="m-0 min-w-0 flex-1 basis-56 text-[15px] leading-normal text-ink-2 [overflow-wrap:anywhere]">
          {next}
        </p>
        {action}
      </div>
    </section>
  );
}

/** A link inside the banner's next line. */
export function StudyLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className="font-semibold text-ink no-underline hover:underline hover:underline-offset-4"
    >
      {children}
    </Link>
  );
}
