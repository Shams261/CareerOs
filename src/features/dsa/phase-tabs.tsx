'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';

export type PhaseTab = {
  view: string;
  label: string;
  /** "12 of 133" for a phase, the bank's size for All problems. */
  count: string;
  href: string;
};

/**
 * The three phases and the whole bank as links (WI-147): each is its own address, so a phase
 * can be bookmarked and shared, and Back returns to the one before. Nothing is locked. The
 * open phase is remembered in this browser so `/dsa` alone returns to it; a phase named in the
 * address always wins.
 */
export function PhaseTabs({
  tabs,
  current,
  cookie,
}: {
  tabs: PhaseTab[];
  current: string;
  cookie: string;
}) {
  useEffect(() => {
    document.cookie = `${cookie}=${current}; path=/; max-age=31536000; samesite=lax`;
  }, [cookie, current]);
  return (
    <nav
      aria-label="Practice phases"
      className="mb-5 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
    >
      {tabs.map((t) => {
        const on = t.view === current;
        return (
          <Link
            key={t.view}
            href={t.href}
            prefetch={false}
            scroll={false}
            aria-current={on ? 'page' : undefined}
            className={cn(
              '-mb-px flex min-h-11 shrink-0 flex-col justify-center border-b-2 px-3 py-2 no-underline',
              on
                ? 'border-primary text-ink'
                : 'border-transparent text-ink-2 hover:text-ink',
            )}
          >
            <span className="text-[0.95rem] font-semibold">{t.label}</span>
            <span className="text-[0.78rem] text-meta">{t.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}
