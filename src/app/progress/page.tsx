import Link from 'next/link';
import { Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { shortDate, weekdayDate } from '@/lib/time';
import { MAX_POINTS, POINT_EVERY } from '@/features/streak/domain';
import { SESSION_MINUTES } from '@/features/streak/service';
import { WeekDots } from '@/features/streak/dots';
import { BridgeForm } from '@/features/streak/bridge-form';
import { WeeklyTargetForm } from '@/features/streak/target-form';
import { progressPage } from '@/features/progress/page-data';
import {
  EarlierWeeks,
  ProgressSection,
  SeasonSection,
} from '@/features/progress/sections';
import { Disclosure } from '@/components/disclosure';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  PAGE_HEAD,
  PAGE_HEAD_ACTIONS,
  PAGE_HEAD_BUTTONS,
  ui,
} from '@/components/ui/classes';

export const metadata = { title: 'Progress' };

/**
 * Progress (WI-150, ADR-035): the streak, the week's commitment, this week's counts, the
 * owner's own bests and the season, on one page. Every number is counted from the records.
 * Since WI-152 (ADR-036) it leads the week with this week's goals and keeps the earlier
 * weeks' counts as they were recorded; the Weekly review opens from its head. Since WI-156
 * its reads come from one loader, and the season and the earlier weeks are sections of their
 * own that may fail alone.
 */
export default async function Progress() {
  const user = await owner();
  const now = new Date();
  const v = await progressPage(user, now);
  const { s } = v;
  return (
    <>
      <div className={ui(PAGE_HEAD, PAGE_HEAD_BUTTONS)} data-ui="page-head">
        <h1>Progress</h1>
        <div className={PAGE_HEAD_ACTIONS}>
          <Link
            {...buttonProps({ variant: 'link' })}
            href="/review"
            prefetch={false}
          >
            Weekly review
          </Link>
        </div>
      </div>
      <section
        className={ui(CARD, 'mb-5 flex flex-col gap-4 p-5')}
        aria-labelledby="streak-h"
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h2
            id="streak-h"
            className="m-0 flex items-center gap-2 font-display text-[1.7rem]"
          >
            <Flame
              size={24}
              aria-hidden="true"
              className={s.todayCounts ? 'text-primary' : 'text-meta'}
            />
            {v.headline}
          </h2>
          <WeekDots week={s.week} />
        </div>
        <p className="m-0 text-ink-2">
          {v.openLine} {plural(s.points, 'point')} of {MAX_POINTS} saved; one
          more for every {POINT_EVERY} days that count.
        </p>
        {v.broke && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-md border border-danger bg-danger-soft p-3"
          >
            <p className="m-0 text-ink">
              <b>
                {v.broke.said
                  ? `It ended on ${weekdayDate(v.broke.day)}.`
                  : `Your ${plural(v.broke.was, 'day')} in a row ended on ${weekdayDate(v.broke.day)}.`}
              </b>{' '}
              {s.points > 0
                ? 'One saved point brings it back today, once today counts.'
                : `${v.broke.fact}. No point is saved, so it starts again from today.`}
            </p>
            {s.points > 0 && (
              <BridgeForm ready={s.canBridge} question={v.broke.question} />
            )}
          </div>
        )}
      </section>
      {/* This week's goals (WI-152): one goal counts once, however many days it is on. */}
      <section
        className={ui(CARD, 'mb-5 flex flex-col gap-3 p-5')}
        aria-labelledby="goals-h"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="goals-h" className="m-0">
            This week’s goals{v.weekLine ? `: ${v.weekLine}` : ''}
          </h2>
          <Link {...linkProps()} href="/calendar" prefetch={false}>
            {v.weekLine ? 'Open Goal' : 'Choose this week’s goals'}
          </Link>
        </div>
        {v.goals.length > 0 && (
          <ul className="m-0 flex list-none flex-col p-0">
            {v.goals.map((g) => (
              <li
                key={g.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-divider py-2"
              >
                <span
                  className={
                    g.done
                      ? 'text-ink-2 [overflow-wrap:anywhere]'
                      : 'font-semibold text-ink [overflow-wrap:anywhere]'
                  }
                >
                  {g.title}
                </span>
                <span className="text-[0.9rem] text-ink-2">
                  {g.done
                    ? 'Done'
                    : g.progress
                      ? `${g.progress.done} of ${g.progress.target}${g.unit ? ` ${g.unit}` : ''}`
                      : 'Open'}
                </span>
              </li>
            ))}
          </ul>
        )}
        <ProgressSection name="Earlier weeks">
          <EarlierWeeks user={user} now={now} />
        </ProgressSection>
      </section>
      <section
        className={ui(CARD, 'mb-5 flex flex-col gap-3 p-5')}
        aria-labelledby="week-h"
      >
        <h2 id="week-h" className="m-0">
          This week: {s.commitment.done} of {s.commitment.target} sessions
        </h2>
        <p className="m-0 text-ink-2">
          {v.sessionsLeft
            ? `${plural(v.sessionsLeft, 'session')} to go before Sunday night.`
            : 'The week’s commitment is kept.'}{' '}
          A session counts from {SESSION_MINUTES} minutes.
        </p>
        {v.tiles ? (
          <dl className="m-0 grid grid-cols-4 gap-3 phone:grid-cols-2">
            {v.tiles.map(([n, label]) => (
              <div
                key={label}
                className="flex flex-col-reverse rounded-md border border-divider bg-surface-2 p-3"
              >
                <dt className="text-[0.85rem] text-ink-2">{label}</dt>
                <dd className="m-0 font-display text-[1.4rem] text-ink tabular-nums">
                  {n}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="m-0 text-ink-2">Nothing recorded yet this week.</p>
        )}
        <Disclosure variant="link" label="Change the commitment">
          <WeeklyTargetForm target={s.commitment.target} />
        </Disclosure>
      </section>
      {v.bests && (
        <section className={ui(CARD, 'mb-5 p-5')} aria-labelledby="best-h">
          <h2 id="best-h" className="mt-0">
            Your bests since {shortDate(v.bests.since)}
          </h2>
          <ul className="m-0 flex list-none flex-wrap gap-x-8 gap-y-2 p-0 text-ink-2">
            <li>
              <b className="text-ink">{plural(v.bests.streak, 'day')}</b> in a
              row
            </li>
            <li>
              <b className="text-ink">
                {plural(v.bests.fullestWeek, 'session')}
              </b>{' '}
              in one week
            </li>
            <li>
              <b className="text-ink">{v.bests.longestSession}</b> in one
              session
            </li>
          </ul>
        </section>
      )}
      <ProgressSection name="Your season">
        <SeasonSection user={user} now={now} />
      </ProgressSection>
    </>
  );
}
