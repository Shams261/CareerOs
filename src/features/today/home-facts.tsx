import { BigThreeLine } from '@/features/week/big-three';
import { BigTicket } from '@/features/week/big-ticket';
import { ticketFor } from '@/features/week/domain';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { targetLabel } from '@/features/roadmap/domain';
import { WeekGoalList } from '@/features/quicklog/goal-list';
import { PanelButton, SidePanel } from './panels';
import type { TodayView } from './page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';

/**
 * Home's two goals (WI-178, the owner's asks of 2026-12-14): the long-term goal is the page's
 * heading, large and in the middle of the screen, so it is the first thing read; the
 * short-term goal under it, smaller. Each opens its own panel. This week and the notes left
 * Home that day: the week is on Goal, and a note is written from ⌘K. The week's list stays a
 * panel for "Choose from this week".
 */
export function HomeFacts({ v }: { v: TodayView }) {
  const { week, today, user, nearestGoal, shortGoal, now } = v;
  // A Big 3 finished a moment ago gives its ticket here too (WI-179).
  const ticket = ticketFor(week, now, user.timezone);
  const listed = week;
  const longDay = nearestGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  const shortDay = shortGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  return (
    <>
      <div
        className="mx-auto mt-5 flex max-w-3xl flex-col items-center gap-1.5 text-center phone:mt-2 phone:gap-0.5"
        role="group"
        aria-label="Your goals"
      >
        <span className="text-label font-semibold tracking-[0.08em] text-meta uppercase">
          Long-term goal
        </span>
        <h1 className="m-0 font-display text-[40px] leading-[1.1] font-semibold tracking-[-0.01em] text-ink [overflow-wrap:anywhere] phone:text-[24px]">
          <PanelButton
            panel="goal"
            className="cursor-pointer border-0 bg-transparent p-0 text-center font-[inherit] text-inherit decoration-border decoration-2 underline-offset-[6px] hover:underline"
          >
            {nearestGoal ? nearestGoal.title : 'Set a long-term goal'}
          </PanelButton>
        </h1>
        {nearestGoal && longDay && (
          <span className="text-row-2 text-meta">
            {targetLabel(longDay, today)}
          </span>
        )}
        <p className="m-0 mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2 text-row phone:mt-0.5">
          <span className="text-meta">Short-term goal</span>
          <PanelButton
            panel="short-goal"
            {...buttonProps(
              { variant: 'link' },
              'text-[18px] font-semibold phone:text-row',
            )}
          >
            {shortGoal ? shortGoal.title : 'Set one'}
            {!shortGoal && <span className="sr-only"> short-term goal</span>}
          </PanelButton>
          {shortGoal && shortDay && (
            <span className="text-row-2 text-meta">
              · {targetLabel(shortDay, today)}
            </span>
          )}
        </p>
        {/* The week's Big 3 as one quiet line (WI-179, the owner's choice of 2026-12-14). */}
        <BigThreeLine goals={week} />
      </div>
      {ticket && <BigTicket ticket={ticket} />}
      <SidePanel id="week-goals" title="This week’s goals">
        {listed.length ? (
          <WeekGoalList
            goals={listed}
            today={today}
            zone={user.timezone}
            mode="home"
          />
        ) : (
          <p className="m-0 text-ink-2">
            None chosen yet. A short list for the week keeps each day small.
          </p>
        )}
        <p className="m-0 mt-2">
          <Link {...linkProps()} href="/calendar" prefetch={false}>
            {listed.length ? 'Open Goal' : 'Choose this week’s goals'}{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
      </SidePanel>
    </>
  );
}
