import Link from 'next/link';
import { Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { dayKey, weekdayDate } from '@/lib/time';
import { weekOf } from '@/lib/day';
import { weekFact, weekLine } from '@/features/week/domain';
import { weekGoals, weekHistory } from '@/features/week/page-data';
import { shortWeekLabel } from '@/features/review/labels';
import { recordedText } from '@/features/schedule/row';
import { DAY_MINUTES, MAX_POINTS, POINT_EVERY } from '@/features/streak/domain';
import { SESSION_MINUTES, streakFor } from '@/features/streak/service';
import { WeekDots } from '@/features/streak/dots';
import { BridgeForm } from '@/features/streak/bridge-form';
import { WeeklyTargetForm } from '@/features/streak/target-form';
import { lookBack } from '@/features/look-back/service';
import {
  MomentCard,
  SEASON,
  SEASON_CARD,
  SEASON_SIDE,
  SeasonGrid,
} from '@/features/look-back/view';
import { Disclosure } from '@/components/disclosure';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  CARD_FLAT,
  PAGE_HEAD,
  PAGE_HEAD_ACTIONS,
  PAGE_HEAD_BUTTONS,
  SECTION_HEAD,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { areasOf } from '@/features/areas/domain';

export const metadata = { title: 'Progress' };

/**
 * Progress (WI-150, ADR-035): the streak, the week's commitment, this week's counts, the
 * owner's own bests and the season, on one page. Every number is counted from the records.
 * Since WI-152 (ADR-036) it leads the week with this week's goals and keeps the earlier
 * weeks' counts as they were recorded; the Weekly review opens from its head.
 */
export default async function Progress() {
  const user = await owner();
  const now = new Date();
  const today = dayKey(now, user.timezone);
  const week = weekOf(today);
  const [s, season, goals, history] = await Promise.all([
    streakFor(user, now),
    lookBack(user, now),
    weekGoals(user, week, now),
    weekHistory(user, week),
  ]);
  const listed = goals.filter((g) => g.listed);
  const fact = weekFact(goals, week, today);
  const left = Math.max(0, s.commitment.target - s.commitment.done);
  // WI-153: with Practice off its counts are not shown; the streak rule is unchanged.
  const { practice } = areasOf(user);
  const facts: [string, string][] = [
    ...(practice
      ? ([
          [String(s.thisWeek.solved), 'solved on your own'],
          [
            String(s.thisWeek.attempts),
            s.thisWeek.attempts === 1 ? 'attempt' : 'attempts',
          ],
          [
            String(s.thisWeek.lessons),
            s.thisWeek.lessons === 1 ? 'lesson done' : 'lessons done',
          ],
        ] as [string, string][])
      : []),
    [recordedText(s.thisWeek.minutes), 'recorded'],
  ];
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
            {s.current ? `Day ${s.current}` : 'No streak yet'}
          </h2>
          <WeekDots week={s.week} />
        </div>
        <p className="m-0 text-ink-2">
          {s.todayCounts
            ? 'Today counts.'
            : `Today is open: ${Math.min(s.todayMinutes, DAY_MINUTES)} of ${DAY_MINUTES} min, or ${practice ? 'log one problem or lesson' : 'finish one goal'}.`}{' '}
          {plural(s.points, 'point')} of {MAX_POINTS} saved; one more for every{' '}
          {POINT_EVERY} days that count.
        </p>
        {s.broke && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-md border border-danger bg-danger-soft p-3"
          >
            <p className="m-0 text-ink">
              <b>
                Your {plural(s.broke.was, 'day')} in a row ended on{' '}
                {weekdayDate(s.broke.day)}.
              </b>{' '}
              {s.points > 0
                ? 'One saved point brings it back today, once today counts.'
                : 'No point is saved, so it starts again from today.'}
            </p>
            {s.points > 0 && <BridgeForm ready={s.canBridge} />}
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
            This week’s goals{fact.total ? `: ${weekLine(fact)}` : ''}
          </h2>
          <Link {...linkProps()} href="/calendar" prefetch={false}>
            {fact.total ? 'Open Goal' : 'Choose this week’s goals'}
          </Link>
        </div>
        {listed.length > 0 && (
          <ul className="m-0 flex list-none flex-col p-0">
            {listed.map((g) => (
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
        {history.length > 0 && (
          <div>
            <h3 className="m-0 mb-1 text-[0.78rem] font-semibold tracking-wide text-meta uppercase">
              Earlier weeks
            </h3>
            <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0 text-[0.92rem] text-ink-2">
              {history.map((w) => (
                <li key={w.weekStart}>
                  {shortWeekLabel(w.weekStart)}:{' '}
                  <b className="text-ink">
                    {w.done} of {w.total}
                  </b>
                  {w.carried ? ` · ${w.carried} carried` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <section
        className={ui(CARD, 'mb-5 flex flex-col gap-3 p-5')}
        aria-labelledby="week-h"
      >
        <h2 id="week-h" className="m-0">
          This week: {s.commitment.done} of {s.commitment.target} sessions
        </h2>
        <p className="m-0 text-ink-2">
          {left
            ? `${plural(left, 'session')} to go before Sunday night.`
            : 'The week’s commitment is kept.'}{' '}
          A session counts from {SESSION_MINUTES} minutes.
        </p>
        <dl className="m-0 grid grid-cols-4 gap-3 phone:grid-cols-2">
          {facts.map(([n, label]) => (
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
        <Disclosure variant="link" label="Change the commitment">
          <WeeklyTargetForm target={s.commitment.target} />
        </Disclosure>
      </section>
      <section className={ui(CARD, 'mb-5 p-5')} aria-labelledby="best-h">
        <h2 id="best-h" className="mt-0">
          Your bests
        </h2>
        <ul className="m-0 flex list-none flex-wrap gap-x-8 gap-y-2 p-0 text-ink-2">
          <li>
            <b className="text-ink">{plural(s.bests.streak, 'day')}</b> in a row
          </li>
          <li>
            <b className="text-ink">{plural(s.bests.fullestWeek, 'session')}</b>{' '}
            in one week
          </li>
          <li>
            <b className="text-ink">{recordedText(s.bests.longestSession)}</b>{' '}
            in one session
          </li>
        </ul>
      </section>
      {season && (
        <section className={CARD_FLAT} aria-labelledby="season-h">
          <div className={SECTION_HEAD} data-ui="section-head">
            <h2 id="season-h">Your season · {season.grid.range}</h2>
            <Link {...linkProps()} href="/review/look-back" prefetch={false}>
              Look back
            </Link>
          </div>
          <div className={SEASON}>
            <div className={SEASON_CARD}>
              <SeasonGrid weeks={season.grid.weeks} />
            </div>
            <div className={SEASON_SIDE}>
              <MomentCard moments={season.moments} />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
