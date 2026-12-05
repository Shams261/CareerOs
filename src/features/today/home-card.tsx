import { Suspense } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { Target } from 'lucide-react';
import { plural } from '@/lib/copy';
import { targetLabel } from '@/features/roadmap/domain';
import { StreakLine } from '@/features/streak/line';
import { QuoteLine } from './daily-line-card';
import { dayPart, greeting } from './daily-line';
import { LiveMinutes } from './live-summary';
import { PanelButton } from './panels';
import type { TodayView } from './page-data';

/**
 * Today's header card (WI-152, ADR-036; the owner's whiteboard): the greeting, one quotation
 * and the streak, with the day in one line under them. It is short on purpose: on a phone the
 * current or next goal and its one action must still be on the first screen.
 */
export function HomeCard({ v }: { v: TodayView }) {
  const { user, now, day, today, summary, running, goalsToday, nearestGoal } =
    v;
  const part = dayPart(Number(formatInTimeZone(now, user.timezone, 'H')));
  const target = nearestGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  return (
    <section
      className="card mb-3 flex flex-col gap-2 p-4"
      aria-label="Today at a glance"
    >
      <p className="m-0 font-display text-[1.6rem] leading-[1.1] phone:text-[1.45rem]">
        {greeting(part, user.name)}
      </p>
      <QuoteLine day={day} part={part} />
      <Suspense fallback={<div className="min-h-7" aria-hidden="true" />}>
        <StreakLine user={user} now={now} />
      </Suspense>
      <p
        className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9rem] text-ink-2"
        aria-label="The day in numbers"
      >
        <span>
          {goalsToday.planned ? (
            <>
              <b className="text-ink">
                {goalsToday.done} of {goalsToday.planned}
              </b>{' '}
              {goalsToday.planned === 1 ? 'goal' : 'goals'}
            </>
          ) : (
            'Nothing planned'
          )}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b className="text-ink">
            <LiveMinutes
              minutes={summary.recordedMinutes}
              running={!!running}
              renderedAt={now.toISOString()}
              day={day}
            />
          </b>{' '}
          recorded
        </span>
        <span aria-hidden="true">·</span>
        <PanelButton
          panel="goal"
          className="link-button inline-flex items-center gap-1 text-[0.9rem]"
        >
          <Target size={14} aria-hidden="true" />
          {nearestGoal
            ? target
              ? targetLabel(target, today).replace(
                  /^(\d+ \w+) left$/,
                  '$1 to your target',
                )
              : nearestGoal.title
            : 'Set a target'}
        </PanelButton>
        {v.reviewed && <span className="pill success">Reviewed</span>}
        {!!v.plan?.restAt && <span className="pill">Rest day</span>}
      </p>
    </section>
  );
}

/** "This week: 2 of 5 goals · 3 days left", one line that opens Goal. */
export function WeekLine({ v }: { v: TodayView }) {
  const f = v.weekNow;
  if (!f) return null;
  return (
    <p className="m-0 mb-3 text-[0.95rem] text-ink-2">
      {f.total ? (
        <>
          This week:{' '}
          <a className="link" href="/calendar">
            <b className="text-ink">
              {f.done} of {plural(f.total, 'goal')}
            </b>
          </a>
          {f.left > 0 && f.daysLeft > 0 && (
            <> · {plural(f.daysLeft, 'day')} left</>
          )}
        </>
      ) : (
        <a className="link" href="/calendar">
          Choose this week’s goals
        </a>
      )}
    </p>
  );
}
