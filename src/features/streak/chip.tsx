import Link from 'next/link';
import { Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { cn } from '@/lib/utils';
import { streakFor } from './service';

/**
 * The streak, on every page (WI-150): the days in a row, filled once today counts. It links to
 * Progress. Reads a memoized snapshot, so it adds no query to a warm page.
 */
export async function StreakChip() {
  const s = await streakFor(await owner());
  // The visible number is part of the name a screen reader hears ("Streak: day 6, today open").
  const after = s.todayCounts
    ? ''
    : s.current
      ? ', today still open'
      : '. 25 minutes or one problem starts it';
  return (
    <Link
      href="/progress"
      prefetch={false}
      className={cn(
        'inline-flex min-h-9 items-center gap-1 rounded-pill border px-2.5 text-[0.9rem] font-semibold no-underline tabular-nums',
        s.todayCounts
          ? 'border-primary bg-primary-soft text-primary'
          : 'border-border bg-surface text-ink-2',
      )}
    >
      <Flame size={15} aria-hidden="true" />
      <span className="sr-only">Streak: day </span>
      {s.current}
      <span className="sr-only">{after}</span>
    </Link>
  );
}
