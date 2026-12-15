import Link from 'next/link';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dayKey, weekdayDate } from '@/lib/time';
import { shiftDay } from '@/lib/day';
import { linkProps } from '@/components/ui/button-class';
import { BIG_THREE, bigThree } from './domain';

type BigGoal = {
  id: string;
  title: string;
  big: number | null;
  done: boolean;
  completedAt: Date | null;
};

const STAR = 'flex-none fill-[var(--gold)] text-warning';

/**
 * The week's Big 3 as three tickets at the top of Goal's list (WI-179): each starred goal with
 * whether it is done and when, and an empty place says how to choose one. Read only: the star
 * is set from a goal's ⋯.
 */
export function BigThreeStrip({
  goals,
  zone,
  over,
}: {
  goals: BigGoal[];
  zone: string;
  over: boolean;
}) {
  const big = bigThree(goals);
  if (over && !big.length) return null;
  const done = big.filter((g) => g.done).length;
  return (
    <section aria-label="This week’s Big 3" className="px-5 pt-3 phone:px-4">
      <p className="m-0 mb-2 flex items-baseline justify-between gap-3 text-row-2">
        <span className="font-semibold tracking-[0.08em] text-meta uppercase">
          Big 3
        </span>
        {big.length > 0 && (
          <span className="text-meta tabular-nums">
            {done} of {big.length} done
          </span>
        )}
      </p>
      <ol className="m-0 grid list-none grid-cols-3 gap-2 p-0 phone:grid-cols-1">
        {Array.from({ length: BIG_THREE }, (_, i) => {
          const g = big[i];
          if (!g)
            return (
              <li
                key={`empty-${i}`}
                className="flex min-h-16 items-center rounded-md border-2 border-dashed border-border px-3 py-2 text-row-2 text-meta"
              >
                {over ? 'Not chosen' : 'Star a goal with ⋯'}
              </li>
            );
          return (
            <li
              key={g.id}
              className={cn(
                'flex min-h-16 items-start gap-2 rounded-md border-2 px-3 py-2',
                g.done
                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                  : 'border-border bg-surface',
              )}
            >
              <Star
                size={16}
                aria-hidden="true"
                className={cn(STAR, 'mt-0.5')}
              />
              <span className="min-w-0">
                <span
                  className={cn(
                    'block text-row font-semibold [overflow-wrap:anywhere]',
                    g.done &&
                      'text-ink-2 line-through decoration-success decoration-[1.5px]',
                  )}
                >
                  {g.title}
                  {g.done && <span className="sr-only"> (done)</span>}
                </span>
                <span className="block text-row-2 text-meta">
                  {g.done && g.completedAt
                    ? `Done ${weekdayDate(dayKey(g.completedAt, zone))}`
                    : 'Open'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Home's one quiet line (WI-179): the Big 3 by name, a tick on each one done; it opens Goal. */
export function BigThreeLine({ goals }: { goals: BigGoal[] }) {
  const big = bigThree(goals);
  if (!big.length) return null;
  return (
    <p className="m-0 mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-row-2">
      <Link
        {...linkProps('font-semibold')}
        href="/calendar#big-three"
        prefetch={false}
      >
        Big 3
      </Link>
      {big.map((g) => (
        <span key={g.id} className="inline-flex items-center gap-1">
          <Star size={13} aria-hidden="true" className={STAR} />
          <span
            className={cn(
              'max-w-[14rem] truncate',
              g.done
                ? 'text-ink-2 line-through decoration-success decoration-[1.5px]'
                : 'text-ink-2',
            )}
          >
            {g.title}
          </span>
          {g.done && <span className="sr-only">(done)</span>}
        </span>
      ))}
    </p>
  );
}

/**
 * Last week's Big 3, said at the start of this one (WI-180, the owner's ask of 2026-12-15: "when
 * I open the new week, I should see last week's achievement"): Monday to Wednesday on Goal, the
 * stars of last week's Big 3, gold for each one done. Facts only.
 */
export function LastWeekBigThree({
  goals,
  today,
  weekStart,
}: {
  goals: BigGoal[];
  today: string;
  weekStart: string;
}) {
  const big = bigThree(goals);
  if (!big.length || today > shiftDay(weekStart, 2)) return null;
  const done = big.filter((g) => g.done).length;
  const all = big.length === BIG_THREE && done === BIG_THREE;
  return (
    <section
      aria-label="Last week’s Big 3"
      className={cn(
        'mx-5 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border-2 px-3 py-2 phone:mx-4',
        all
          ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
          : 'border-border bg-surface-2',
      )}
    >
      <span className="inline-flex gap-0.5" aria-hidden="true">
        {big.map((g) => (
          <Star key={g.id} size={16} className={g.done ? STAR : 'text-meta'} />
        ))}
      </span>
      <span className="text-row font-semibold">
        {all
          ? 'Last week: all three Big 3 done.'
          : `Last week: ${done} of ${big.length} Big 3 done.`}
      </span>
      <span className="text-row-2 text-meta">
        {big.map((g) => g.title).join(' · ')}
      </span>
    </section>
  );
}
