import { funnelSnapshot } from '@/features/jobs/service';
import { FunnelTable } from '@/features/jobs/funnel-table';
import { weekOf } from '@/lib/day';
import { dayKey } from '@/lib/time';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ScheduleUser } from '@/server/lock';
import type { AreaFlags } from '@/features/areas/domain';
import { QuietBoundary } from '@/components/quiet-boundary';
import { Disclosure } from '@/components/disclosure';
import { linkProps } from '@/components/ui/button-class';
import { shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/copy';
import { CARD_TITLE } from '@/components/ui/classes';
import { progressHistory, progressSeason } from './page-data';
import { seasonLine } from './domain';
import { PANEL } from './close-card';

type Owner = ScheduleUser & AreaFlags;

/** What a section says when its read failed (WI-156, ARCH-4): one quiet line, nothing more. */
export const SECTION_FAILED = 'This part couldn’t load.';

/**
 * A section of Progress with its own read (WI-156, ARCH-4): it streams in on its own, and when
 * it fails it shows one quiet line while the streak and this week stay.
 */
export function ProgressSection({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <QuietBoundary
      name={name}
      fallback={
        <p className="m-0 mb-5 text-row-2 text-meta" role="status">
          {name}: {SECTION_FAILED}
        </p>
      }
    >
      <Suspense fallback={null}>{children}</Suspense>
    </QuietBoundary>
  );
}

const OUTCOME = {
  done: 'Done',
  carried: 'Carried',
  dropped: 'Dropped',
  open: 'Left open',
} as const;

/** Earlier weeks shown before "Show all". */
const WEEKS_SHOWN = 3;
type HistoryRow = Awaited<ReturnType<typeof progressHistory>>['rows'][number];

/** One earlier week: its line, opening to its goals and its review. */
function WeekRow({ w }: { w: HistoryRow }) {
  return (
    <li className="border-t border-divider py-1 first:border-t-0">
      <Disclosure
        variant="link"
        label={w.line}
        className="[&>button]:min-h-11 [&>button]:text-left [&>button]:tabular-nums"
      >
        <div className="pb-2">
          {w.goals.length > 0 ? (
            <ul className="m-0 list-none p-0">
              {w.goals.map((g) => (
                <li
                  key={g.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-1 text-row-2"
                >
                  <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                    {g.title}
                  </span>
                  <span className="text-ink-2">{OUTCOME[g.outcome]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-row-2 text-ink-2">
              No goals were set that week.
            </p>
          )}
          <Link
            {...linkProps('inline-flex min-h-11 items-center gap-1')}
            href={`/review?week=${w.weekStart}`}
            prefetch={false}
          >
            Read the week’s review
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </Disclosure>
    </li>
  );
}

/**
 * Earlier weeks (WI-157, T): one row per week, "23 – 29 Nov · 3 of 5 goals · 6 of 7 days",
 * the last three shown (WI-170), that opens to the week's goals with their outcome and a link to its
 * review; then the owner's bests, each once it is more than zero, and what they cover.
 */
export async function EarlierWeeks({ user, now }: { user: Owner; now: Date }) {
  const history = await progressHistory(user, now);
  if (!history.rows.length && !history.bests.length) return null;
  return (
    <section className={PANEL} aria-labelledby="history-h">
      <h2 id="history-h" className={cn('m-0', CARD_TITLE)}>
        Earlier weeks
      </h2>
      {history.rows.length > 0 && (
        <ul className="m-0 mt-1 list-none p-0">
          {history.rows.slice(0, WEEKS_SHOWN).map((w) => (
            <WeekRow key={w.weekStart} w={w} />
          ))}
        </ul>
      )}
      {/* The last three weeks; the rest one link away (WI-170 review). */}
      {history.rows.length > WEEKS_SHOWN && (
        <Disclosure
          variant="link"
          label={`${history.rows.length - WEEKS_SHOWN} earlier weeks`}
          className="mt-1"
        >
          <ul className="m-0 list-none p-0">
            {history.rows.slice(WEEKS_SHOWN).map((w) => (
              <WeekRow key={w.weekStart} w={w} />
            ))}
          </ul>
        </Disclosure>
      )}
      {history.bests.length > 0 && history.since && (
        <div className="mt-3 border-t border-divider pt-3">
          {/* They cover the days the streak reads (ARCH-13). */}
          <h3 className="m-0 text-row font-semibold text-ink">
            Your bests since {shortDate(history.since)}
          </h3>
          <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-6 gap-y-1 p-0 text-ink-2">
            {history.bests.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * The season in one line (WI-157, U): "Since 26 Oct · 42 days · 105 sessions · Look back".
 * The grid and the moments stay on Look back. Read through the cached, area-aware `seasonFor`.
 */
export async function SeasonSection({ user, now }: { user: Owner; now: Date }) {
  const season = await progressSeason(user, now);
  const line = season ? seasonLine(season.grid.weeks) : null;
  if (!line) return null;
  return (
    // One line, no card (the owner's review): the season is a footnote to the week.
    <p className="m-0 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-row-2 text-ink-2">
      <span>{line}</span>
      <Link
        {...linkProps('inline-flex min-h-11 items-center gap-1')}
        href="/review/look-back"
        prefetch={false}
      >
        Look back <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </p>
  );
}

/**
 * The job search's funnel (WI-161, the owner's decision 1: moved from Jobs), only while Jobs is
 * on and once three applications are out: how far the applications of each week got.
 */
export async function FunnelSection({ user, now }: { user: Owner; now: Date }) {
  const funnel = await funnelSnapshot(user, now);
  if (funnel.sent < 3) return null;
  return (
    <section className={PANEL} aria-labelledby="funnel-h">
      <h2 id="funnel-h" className={cn('m-0 mb-1', CARD_TITLE)}>
        Job search
      </h2>
      {/* One line of totals; the week-by-week table one link away (WI-170 review). */}
      <p className="m-0 text-row-2 text-ink-2 tabular-nums">
        {[
          `${funnel.all[0] ?? 0} applied`,
          plural(funnel.all[1] ?? 0, 'screen'),
          plural(funnel.all[2] ?? 0, 'interview'),
          plural(funnel.all[3] ?? 0, 'final round'),
          plural(funnel.all[4] ?? 0, 'offer'),
        ]
          .filter((part) => !part.startsWith('0 '))
          .join(' · ')}
      </p>
      <Disclosure variant="link" label="Show the funnel" className="mt-1">
        <FunnelTable
          weeks={funnel.weeks}
          all={funnel.all}
          thisMonday={weekOf(dayKey(now, user.timezone))}
        />
      </Disclosure>
    </section>
  );
}
