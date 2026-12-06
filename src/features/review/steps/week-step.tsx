import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { ArrowRight, Briefcase } from 'lucide-react';
import { CategoryIcon } from '@/components/category-icon';
import { hhmm } from '@/lib/time';
import { BlockRowShell, BlockRows } from '@/features/schedule/block-row';
import {
  blockResolution,
  blockTitle,
  resolutionText,
  rowMeta,
} from '@/features/schedule/row';
import { formatMinutes } from '../domain';
import { WeekSummary } from '@/features/agent/summary-card';
import { weekday } from '../labels';
import type { ReviewView } from '../page-data';
import { cn } from '@/lib/utils';
import { KINDS, KINDS_ROW, PATTERNS, STEP_FOOT } from './parts';

// The week at a glance: seven columns of two bars, 120px tall, standing on their day's name.
const CHART =
  'grid h-[120px] grid-cols-[repeat(7,minmax(0,1fr))] items-end gap-2';
const COLUMN =
  'grid h-full grid-rows-[1fr_auto] gap-1.5 rounded-sm px-1 pt-1 pb-0';
const BARS = 'flex h-full items-end justify-center gap-[3px]';
// Planned is an outline open at the foot, recorded is solid; a bar grows when motion is allowed.
const BAR =
  'block min-h-0.5 w-3 rounded-t-[3px] rounded-b-none motion-safe:[transition:height_var(--motion-slow)_var(--motion-easing)]';
const BAR_PLANNED = 'border border-primary bg-transparent [border-bottom:0]';
const DAY_NAME = 'text-center text-[11px] tracking-[0.06em] uppercase';
// The week in short: a ruled section whose headings are smaller than the card's.
const SUMMARY = 'mt-[22px] border-t border-t-divider pt-[18px]';

/** Step 1, The week: planned against recorded per day, the week in short, what is left to decide. */
export function WeekStep({ v }: { v: ReviewView }) {
  const {
    now,
    zone,
    monday,
    w,
    s,
    habitLine,
    summaryShown,
    summary,
    weekEmpty,
    href,
  } = v;
  return (
    <>
      {weekEmpty && (
        // An empty week says what to do and what this step will show (WI-059).
        <section className="card setup-card" aria-labelledby="week-heading">
          <RumiPose pose="sitting" size={104} className="mb-3.5 block" />
          <p className="eyebrow">Start here</p>
          <h2 id="week-heading">Nothing planned this week</h2>
          <p>
            Once goals are planned, this shows planned against recorded time for
            each day, and what is left to decide.
          </p>
          <div className="actions">
            <Link className="button" href="/calendar" prefetch={false}>
              Plan this week <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link
              prefetch={false}
              className="button secondary"
              href={href('reflect')}
            >
              Reflect anyway
            </Link>
          </div>
        </section>
      )}
      {!weekEmpty && (
        <>
          <section className="card" aria-labelledby="week-heading">
            <h2 id="week-heading">Planned versus done</h2>
            {/* One facts line instead of a third copy of the bar (WI-097). */}
            <p className="status-line mx-0 mt-1 mb-0 text-[14px] text-ink-2">
              <strong className="text-ink">
                {formatMinutes(s.focus.actual)} focused
              </strong>{' '}
              of {formatMinutes(s.focus.planned)} planned
            </p>
            <div
              className={`${CHART} mt-4`}
              role="img"
              aria-label={`Planned and recorded minutes per day: ${s.days
                .map(
                  (d) =>
                    `${weekday(d.day)} ${formatMinutes(d.planned)} planned, ${formatMinutes(d.actual)} recorded`,
                )
                .join('; ')}`}
            >
              {s.days.map((d) => {
                const top = Math.max(
                  1,
                  ...s.days.map((x) => Math.max(x.planned, x.actual)),
                );
                const pct = (n: number) => `${Math.round((n / top) * 100)}%`;
                return (
                  <div
                    className={cn(
                      COLUMN,
                      d.day === w.today && 'bg-primary-soft',
                    )}
                    key={d.day}
                    title={`${weekday(d.day)}: ${formatMinutes(d.planned)} planned · ${formatMinutes(d.actual)} recorded`}
                  >
                    <div className={BARS}>
                      <span
                        className={`${BAR} ${BAR_PLANNED}`}
                        style={{ height: pct(d.planned) }}
                      />
                      <span
                        className={`${BAR} bg-primary`}
                        style={{ height: pct(d.actual) }}
                      />
                    </div>
                    <span
                      className={cn(
                        DAY_NAME,
                        d.day === w.today ? 'text-ink-2' : 'text-meta',
                      )}
                    >
                      {weekday(d.day)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="status-line">
              <span className="legend before:border before:border-primary">
                Planned
              </span>
              <span className="legend before:bg-primary">Recorded</span>
            </p>
            {habitLine && <p className={PATTERNS}>{habitLine}</p>}
            {/* A summary, not the week again (WI-054): what is left to decide, then a
                way to every day. */}
            {/* WI-110: Rumi's two sentences above the summary, on a press. */}
            {summaryShown && <WeekSummary monday={monday} />}
            <section className={SUMMARY} aria-labelledby="summary-heading">
              <h3 id="summary-heading" className="mx-0 mt-0 mb-1 text-[17px]">
                The week in short{' '}
                <span className="muted text-[14px] font-normal">
                  · {summary.line}
                </span>
              </h3>
              {s.rows.length > 0 && (
                <ul className={`plain-list ${KINDS} mt-2.5`}>
                  {s.rows.map((r) => (
                    <li key={r.label} className={KINDS_ROW}>
                      <span>{r.label}</span>
                      <span className="muted">
                        {formatMinutes(r.actual)} recorded of{' '}
                        {formatMinutes(r.planned)} planned
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {summary.open.length > 0 && (
                <>
                  <h4 className="mx-0 mt-4 mb-1 text-[15px]">
                    Still to decide
                  </h4>
                  {/* The summary's headings are 17px with a little room under them; a row's
                      title here is one of them. */}
                  <BlockRows
                    rail
                    className="[&_[data-part=title]]:mb-1 [&_[data-part=title]]:text-[17px]"
                  >
                    {summary.open.map(({ day, item: b }) => {
                      const resolution = blockResolution(b, now);
                      return (
                        <BlockRowShell
                          key={b.id}
                          resolution={resolution}
                          time={hhmm(b.plannedStart, zone)}
                          icon={
                            b.interviewRoundId ? (
                              <Briefcase
                                size={16}
                                aria-hidden="true"
                                className="category-icon"
                              />
                            ) : (
                              <CategoryIcon category={b.category} size={16} />
                            )
                          }
                          title={
                            <Link href={`/today?date=${day}`} prefetch={false}>
                              {blockTitle(b, null)}
                            </Link>
                          }
                          meta={`${weekday(day)} · ${rowMeta(b, null, now, zone)}`}
                          status={resolutionText[resolution]}
                        />
                      );
                    })}
                  </BlockRows>
                  {summary.more > 0 && (
                    <p className="muted">And {summary.more} more.</p>
                  )}
                </>
              )}
            </section>
            <div className={STEP_FOOT}>
              <Link
                className="button secondary"
                href={`/calendar?date=${monday}`}
                prefetch={false}
              >
                See every day on Goal
              </Link>
              <Link prefetch={false} className="button" href={href('reflect')}>
                Next: Reflect <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </>
      )}
    </>
  );
}
