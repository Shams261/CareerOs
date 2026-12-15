import Link from 'next/link';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dayKey, weekdayDate } from '@/lib/time';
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
                    g.done && 'text-meta line-through decoration-2',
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
              g.done ? 'text-meta line-through decoration-2' : 'text-ink-2',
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
