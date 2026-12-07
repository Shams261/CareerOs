import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Practice's one recommendation (WI-155): what kind of work it is, its title, one quiet line of
 * why, and its one action (the length and Start, Resume, or nothing while another session
 * runs). A quiet link may follow it, such as the two-minute pattern quiz.
 */
export function NextCard({
  eyebrow,
  title,
  href,
  reason,
  action,
  after,
}: {
  eyebrow: string;
  title: string;
  href: string;
  reason: string | null;
  action: ReactNode;
  after?: ReactNode;
}) {
  return (
    <section
      className="mb-3 rounded-xl border border-border bg-surface p-5 [box-shadow:var(--shadow-sm)] phone:p-4"
      aria-label="Next in Practice"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="m-0 text-[0.72rem] font-bold tracking-[0.1em] text-meta uppercase">
            {eyebrow}
          </p>
          <h2 className="m-0 mt-1 text-[1.3rem] leading-snug">
            <Link
              className="text-ink no-underline [overflow-wrap:anywhere] hover:underline hover:underline-offset-4"
              href={href}
              prefetch={false}
            >
              {title}
            </Link>
          </h2>
          {reason && (
            <p className="m-0 mt-1 text-[0.92rem] text-ink-2">{reason}</p>
          )}
        </div>
        {action}
      </div>
      {after && (
        <div className="mt-3 border-t border-divider pt-3 text-[0.9rem]">
          {after}
        </div>
      )}
    </section>
  );
}
