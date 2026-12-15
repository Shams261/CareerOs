import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { shiftDay } from '@/lib/day';
import { dayKey, weekdayDate } from '@/lib/time';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { PageShortcuts } from '@/components/shortcuts';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { reviewWeekPage } from '@/features/review/page-data';
import { shortWeekLabel } from '@/features/review/labels';
import { WeekSummary } from '@/features/agent/summary-card';
import { formatDuration } from '@/features/schedule/row';
import { CARD_TITLE } from '@/components/ui/classes';
import { FIGURES, PANEL } from '@/features/progress/close-card';

export const metadata = { title: 'Weekly review' };

const OUTCOME = {
  done: 'Done',
  carried: 'Carried',
  dropped: 'Dropped',
  open: 'Left open',
} as const;
const ARROW =
  'inline-grid min-w-9 place-items-center px-0 phone:min-h-11 phone:min-w-11';

/**
 * The Weekly review, read only (WI-157, ADR-039): a week is closed on Progress, and here it is
 * read as it was: its goals with done, carried and dropped, its answers and its numbers, with
 * ‹ › to the weeks before it. The week Progress can close now offers the way there. Rumi's Sum
 * up the week stays.
 */
export default async function Review({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const user = await owner();
  const v = await reviewWeekPage(user, await searchParams, new Date());
  const href = (week: string) => `/review?week=${week}`;
  const prev = href(shiftDay(v.monday, -7));
  const next = v.hasNext ? href(shiftDay(v.monday, 7)) : undefined;
  const n = v.numbers;
  return (
    <div className="pb-6 phone:pb-24">
      <PageShortcuts shortcuts={[]} prev={prev} next={next} />
      <header className={BAR_TITLE}>
        <h1
          // The one page title (WI-168, the scale: 28 on a phone), its figures lining.
          className={cn(PAGE_TITLE, FIGURES)}
        >
          Weekly review
          <span className="sr-only"> · {shortWeekLabel(v.monday)}</span>
        </h1>
        <nav className="flex items-center gap-1" aria-label="Week navigation">
          <Link
            {...buttonProps({ variant: 'secondary', size: 'small' }, ARROW)}
            href={prev}
            aria-label="Earlier week"
            prefetch={false}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          <span
            className="min-w-[8.6rem] px-1.5 text-center text-body whitespace-nowrap text-ink-2"
            aria-hidden="true"
          >
            {shortWeekLabel(v.monday)}
          </span>
          {next && (
            <Link
              {...buttonProps({ variant: 'secondary', size: 'small' }, ARROW)}
              href={next}
              aria-label="Later week"
              prefetch={false}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </header>

      <section className={PANEL} aria-label="The week">
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
          <b>
            {v.closedAt
              ? `Closed on ${weekdayDate(dayKey(v.closedAt, user.timezone))}`
              : v.over || v.closable
                ? 'Not closed'
                : 'This week'}
          </b>
          {v.closable && (
            <Link
              {...buttonProps({}, 'min-h-11')}
              href="/progress"
              prefetch={false}
            >
              Close it on Progress
            </Link>
          )}
          {v.later && (
            <span className="text-ink-2">
              It closes on Progress from Sunday, 5:00 PM.
            </span>
          )}
        </p>
        <p className="m-0 mt-2 text-ink-2 tabular-nums">
          {[
            n.total ? `${n.done} of ${plural(n.total, 'goal')}` : 'No goals',
            `${n.days} of 7 days counted`,
            n.minutes
              ? `${formatDuration(n.minutes)} recorded`
              : 'nothing recorded',
          ].join(' · ')}
        </p>
      </section>

      <section className={PANEL} aria-labelledby="review-goals-h">
        <h2 id="review-goals-h" className={cn('m-0', CARD_TITLE)}>
          The week’s goals
        </h2>
        {v.goals.length ? (
          <ul className="m-0 mt-1 list-none p-0">
            {v.goals.map((g) => (
              <li
                key={g.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-t border-divider py-2 first:border-t-0"
              >
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                  {g.title}
                </span>
                <span className="text-row-2 text-ink-2">
                  {g.outcome === 'open' && !v.over
                    ? 'Open'
                    : OUTCOME[g.outcome]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 mt-1 text-ink-2">No goals were set that week.</p>
        )}
      </section>

      <section className={PANEL} aria-labelledby="review-answers-h">
        <h2 id="review-answers-h" className={cn('m-0', CARD_TITLE)}>
          Answers
        </h2>
        {v.answers.length ? (
          <dl className="m-0 mt-1">
            {v.answers.map((a) => (
              <div
                key={a.key}
                className="border-t border-divider py-2 first:border-t-0"
              >
                <dt className="text-row-2 font-semibold text-ink-2">
                  {a.question}
                </dt>
                <dd className="m-0 whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                  {a.text}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="m-0 mt-1 text-ink-2">Nothing was written.</p>
        )}
        {/* WI-110: Rumi's two sentences on the week, on a press. */}
        {v.summaryShown && <WeekSummary monday={v.monday} />}
      </section>

      <p className="m-0 flex flex-wrap gap-x-5">
        <Link
          {...linkProps('inline-flex min-h-11 items-center gap-1')}
          href="/progress"
          prefetch={false}
        >
          Progress <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link
          {...linkProps('inline-flex min-h-11 items-center gap-1')}
          href="/review/look-back"
          prefetch={false}
        >
          Look back <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </p>
    </div>
  );
}
