import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { shiftDay } from '@/lib/day';
import {
  closeWeekLine,
  hasReflection,
  lastReviewLine,
  MAX_PRIORITIES,
} from '../domain';
import {
  CompleteReviewForm,
  PrepareNextWeekForm,
  PriorityForm,
  PriorityList,
} from '../forms';
import { aiConfig } from '@/lib/env';
import { DraftWeekButton } from '@/features/agent/draft-button';
import { nextWeek } from '@/features/agent/draft';
import { weekOver } from '@/features/week/domain';
import { shortWeekLabel } from '../labels';
import { Fact, RAIL_HEADING, RAIL_LINE, WORKSPACE } from './parts';
import type { ReviewView } from '../page-data';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD,
  CORNER_POSE_CARD,
  JOB_FACTS,
  MUTED,
  PLAIN_LIST,
  RAIL_MAIN,
  STATUS_LINE,
  TODAY_RAIL,
  TODAY_WORKSPACE_RAIL,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { ALL_AREAS, type Areas } from '@/features/areas/domain';

// Next week's interviews and follow-ups: the day in a column of its own, a rule between rows.
const NEXT_ROWS = 'mx-0 mt-0 mb-3 grid gap-0';
const NEXT_ROW =
  'grid grid-cols-[150px_minmax(0,1fr)] gap-x-4 gap-y-0.5 border-t border-t-divider px-0 py-2.5 text-[15px] first:[border-top:0] phone:grid-cols-[minmax(0,1fr)]';
const NEXT_WHEN = 'text-ink-2 tabular-nums';
// The row's link takes the row's size and a taller target.
const NEXT_LINK = linkProps('inline-block px-0 py-0.5 text-[length:inherit]');
const NEXT_WHO = ui(MUTED, 'col-start-2 text-[13px] phone:col-start-1');

/** Step 3, Next week: priorities, the next week card and closing the week (WI-097). */
export function PlanStep({
  v,
  areas = ALL_AREAS,
}: {
  v: ReviewView;
  /** WI-153: an area that is off adds nothing to next week's facts. */
  areas?: Areas;
}) {
  const {
    zone,
    today,
    thisWeek,
    monday,
    nextMonday,
    planning,
    nextPlanned,
    canPrepare,
    w,
    next,
    goals,
    remindersOn,
    priorities,
    lastQuote,
    href,
  } = v;
  return (
    // Priorities and next week on the left; closing the week in the rail (WI-097).
    <div className={ui(TODAY_WORKSPACE_RAIL, WORKSPACE)}>
      <div className={RAIL_MAIN}>
        <section className={CARD} aria-labelledby="priorities-heading">
          <h2 id="priorities-heading">
            Priorities · {shortWeekLabel(nextMonday)}{' '}
            <span className={MUTED}>
              · {priorities.length} of {MAX_PRIORITIES}
            </span>
          </h2>
          <PriorityList
            priorities={priorities}
            editable
            at={{ over: weekOver(nextMonday, today), today, zone }}
          />
          <PriorityForm
            weekStart={monday}
            count={priorities.length}
            goals={goals}
          />
          {!planning && (
            <p className={ui(STATUS_LINE, 'mt-5')}>
              {/* "Already planned" only when its days exist (WI-156, PM-4). */}
              <span>
                {nextPlanned > 0
                  ? 'The week after this one is already planned. Prepare is for the coming week.'
                  : 'Prepare is for the coming week.'}
              </span>
              <Link
                prefetch={false}
                {...linkProps()}
                href={href('plan', thisWeek)}
              >
                Open this week&apos;s review{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </p>
          )}
        </section>
        {next && (
          <section className={CARD} aria-labelledby="next-heading">
            <h2 id="next-heading">Next week · {shortWeekLabel(nextMonday)}</h2>
            {areas.jobs && next.jobs.interviews.length > 0 && (
              <ul className={ui(PLAIN_LIST, NEXT_ROWS)}>
                {next.jobs.interviews.map((i) => (
                  <li key={i.id} className={NEXT_ROW}>
                    <span className={NEXT_WHEN}>
                      {weekdayDate(dayKey(i.start, zone))} ·{' '}
                      {hhmm(i.start, zone)}
                    </span>
                    <Link
                      {...NEXT_LINK}
                      href={`/jobs/${i.applicationId}#round-${i.id}`}
                      prefetch={false}
                    >
                      Prepare {i.title}
                    </Link>
                    <span className={NEXT_WHO}>
                      {i.company}
                      {i.prepTotal
                        ? ` · ${i.prepDone} of ${i.prepTotal} prep done`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {areas.jobs && next.jobs.followUps.length > 0 && (
              <ul className={ui(PLAIN_LIST, NEXT_ROWS)}>
                {next.jobs.followUps.map((a) => (
                  <li key={a.id} className={NEXT_ROW}>
                    <span className={NEXT_WHEN}>
                      {weekdayDate(
                        a.nextActionDate!.toISOString().slice(0, 10),
                      )}
                    </span>
                    <Link
                      {...NEXT_LINK}
                      href={`/jobs/${a.id}`}
                      prefetch={false}
                    >
                      {a.nextAction ?? 'Follow up'}
                    </Link>
                    <span className={NEXT_WHO}>{a.company}</span>
                  </li>
                ))}
              </ul>
            )}
            {/* The facts that matter for planning; the reminders fold in (WI-097). */}
            <dl className={ui(JOB_FACTS, 'mt-4')}>
              <Fact label="Days planned" value={`${next.generatedDays} of 7`} />
              {areas.practice && next.dsa.topic && (
                <Fact label="Practice topic" value={next.dsa.topic} />
              )}
              {/* Practice's one rule for due, on a named day (WI-156, UX-11). */}
              {areas.practice && (
                <Fact
                  label={`Revisions due by ${weekdayDate(next.bounds.sunday)}`}
                  value={next.dsa.revisionsDue}
                />
              )}
              {next.learning.reviewsDue > 0 && (
                <Fact
                  label="Technical reviews due"
                  value={next.learning.reviewsDue}
                />
              )}
              {areas.jobs && (
                <Fact
                  label="Applications needing action"
                  value={next.jobs.actionRequired}
                />
              )}
              <Fact
                label="Reminders on"
                value={
                  // The list, then its link on a line of its own: no stray dot (UX-11).
                  <>
                    <span className="block">
                      {remindersOn.length
                        ? remindersOn.map((r) => r.title).join(', ')
                        : 'None'}
                    </span>
                    <Link
                      prefetch={false}
                      {...linkProps('inline-block px-0 py-[3px]')}
                      href="/settings#notifications-heading"
                    >
                      Change
                    </Link>
                  </>
                }
              />
            </dl>
            {/* Only next week, and only with routines to place (WI-156). */}
            {canPrepare && <PrepareNextWeekForm monday={next.bounds.monday} />}
            {/* WI-107: once the routines are on next week, Rumi drafts around them. */}
            {aiConfig() &&
              // Only the real next week: the draft plans from today.
              nextMonday === nextWeek(today)[0] &&
              next.generatedDays === 7 && <DraftWeekButton />}
          </section>
        )}
      </div>
      <aside className={TODAY_RAIL} aria-label="Closing the week">
        <section
          className={ui(CARD, CORNER_POSE_CARD)}
          aria-labelledby="close-heading"
        >
          <RumiPose
            pose="high-five"
            size={64}
            className="absolute top-3 right-3"
          />
          <h2 id="close-heading" className={RAIL_HEADING}>
            Close the week
          </h2>
          <p className={RAIL_LINE}>
            {closeWeekLine({
              completed: !!w.review?.completedAt,
              reflected: hasReflection(w.review),
              priorities: priorities.length,
              generatedDays: next ? next.generatedDays : null,
            })}
          </p>
          <CompleteReviewForm
            weekStart={monday}
            completedAt={w.review?.completedAt ?? null}
          />
        </section>
        {w.lastReview && (
          // The card names its week, and counts that week's own goals (WI-156, PM-4).
          <section className={CARD} aria-labelledby="last-heading">
            <h2 id="last-heading" className={RAIL_HEADING}>
              Review of {shortWeekLabel(w.lastReview.week)}
            </h2>
            <p className={RAIL_LINE}>{lastReviewLine(w.lastReview)}</p>
            {lastQuote && (
              <p className={ui(MUTED, 'mx-0 mt-0 mb-2.5 text-[14px]')}>
                “{lastQuote}”
              </p>
            )}
            <Link
              prefetch={false}
              {...linkProps()}
              href={href('reflect', shiftDay(monday, -7))}
            >
              Open last week
            </Link>
          </section>
        )}
      </aside>
    </div>
  );
}
