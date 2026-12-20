import Link from 'next/link';
import { Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { cn } from '@/lib/utils';
import { areasOf } from '@/features/areas/domain';
import { dayRule } from './domain';
import { streakOrNull } from './service';
import { StreakCheer } from './cheer-toast';
import { dayKey } from '@/lib/time';

/**
 * The streak, in the header of every page (WI-150; Home too since 2026-12-05): the days in a
 * row, filled once today counts, and the week as seven dots. It links to Progress. Reads a memoized snapshot, so it adds no query to a warm page.
 */
export async function StreakChip() {
  const user = await owner();
  // A failed read leaves the header without the chip, never the page without the header.
  const s = await streakOrNull(user);
  if (!s) return null;
  // The visible number is part of the name a screen reader hears ("Streak: day 6, today open").
  const after = s.todayCounts
    ? ', today counts'
    : s.current
      ? ', today still open'
      : // WI-153, WI-156: the written rule; a problem or lesson only while Practice is on.
        `. ${dayRule(areasOf(user).practice)} starts it`;
  return (
    <>
      {/* Not while yesterday's run can still come back: "Day 1" beside that offer misled. */}
      {s.todayCounts && s.current > 0 && !s.canBridge && !s.asked && (
        <StreakCheer
          day={dayKey(new Date(), user.timezone)}
          run={s.current}
          best={s.best}
        />
      )}
      <Link
        href="/progress"
        prefetch={false}
        className={cn(
          'inline-flex min-h-9 items-center gap-1 rounded-pill border px-3 text-small font-semibold no-underline tabular-nums',
          s.todayCounts
            ? 'border-primary bg-primary-soft text-primary'
            : 'border-border bg-surface text-ink-2',
        )}
      >
        {/* Lit once today counts (WI-183): gold, and it flickers where motion is welcome. */}
        <Flame
          size={15}
          aria-hidden="true"
          className={cn(
            s.todayCounts &&
              'origin-bottom fill-[var(--gold)] text-warning motion-safe:animate-[streak-flicker_1.6s_ease-in-out_infinite]',
          )}
        />
        <span className="sr-only">Streak: day </span>
        {/* A run asked back shows its days, unlit, till today counts (WI-184). */}
        {s.asked && s.broke ? s.broke.was : s.current}
        <span className="sr-only">
          {s.asked ? ', held with a point till today counts' : after}
        </span>
        {/* The week at a glance, Monday to Sunday; the words are on Progress. */}
        <span
          className="ml-1 flex items-center gap-[3px] phone:hidden"
          aria-hidden="true"
        >
          {s.week.map((d) => (
            <span
              key={d.day}
              className={cn(
                'size-2 rounded-pill border',
                d.dot === 'counted' && 'border-primary bg-primary',
                d.dot === 'bridged' && 'border-primary bg-primary-soft',
                // A day that did not count is a neutral outline, never red (WI-157).
                d.dot === 'none' && 'border-meta bg-surface',
                d.dot === 'open' && 'border-primary bg-surface',
                d.dot === 'ahead' && 'border-meta opacity-40',
              )}
            />
          ))}
        </span>
      </Link>
    </>
  );
}
