import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { targetLabel } from '@/features/roadmap/domain';
import { WeekGoalList } from '@/features/quicklog/goal-list';
import { PanelButton, SidePanel } from './panels';
import type { TodayView } from './page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';

/** One fact of the line: a small label, then its value as a link or a press. */
const FACT = 'inline-flex min-w-0 items-baseline gap-1.5';
const FACT_LABEL = 'text-row-2 text-meta';
// A tap's height from its padding, so the line stays short on a phone (two rows at 375px).
const FACT_VALUE =
  'inline-flex min-w-0 items-center gap-1 py-2 text-left text-row font-semibold phone:py-1.5';

/**
 * Under the greeting (WI-170, the owner's ask of 2026-12-12): the two goals (WI-178), this week's count and
 * the notes as one quiet line, so Home is the greeting, the trail and today's goals with no
 * side column. This week opens Goal, where the week is; the Target and the notes open their
 * panels. The week's list stays a panel for "Choose from this week".
 */
export function HomeFacts({ v }: { v: TodayView }) {
  const { week, today, user, nearestGoal, shortGoal, notes } = v;
  const listed = week.filter((g) => g.listed);
  const longDay = nearestGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  const shortDay = shortGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  // One number on every page (WI-166, the final audit's T2-5): the week's listed goals, as on
  // Goal, Progress, Rumi and the reminders (`weekFact`).
  const all = {
    total: listed.length,
    done: listed.filter((g) => g.done).length,
  };
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-0 phone:gap-x-4">
        {/* Two goals, no "Target" (WI-178, the owner's ask of 2026-12-14): the long-term one and
            the short-term one, each opening its own panel. */}
        {(
          [
            ['Long-term', 'Your long-term goal', 'goal', nearestGoal, longDay],
            [
              'Short-term',
              'Your short-term goal',
              'short-goal',
              shortGoal,
              shortDay,
            ],
          ] as const
        ).map(([label, name, panel, goal, date]) => (
          <span
            key={panel}
            role="group"
            // On a phone the two share one line, each half and cut short (WI-178): the day's
            // first goal stays on the first screen.
            className={cn(FACT, 'phone:max-w-[calc(50%-8px)]')}
            aria-label={name}
          >
            <span className={cn(FACT_LABEL, 'shrink-0')}>{label}</span>
            <PanelButton
              panel={panel}
              {...buttonProps({ variant: 'link' }, FACT_VALUE)}
            >
              <span className="phone:truncate">
                {goal ? goal.title : 'Set one'}
                {!goal && (
                  <span className="sr-only"> {label.toLowerCase()} goal</span>
                )}
              </span>
            </PanelButton>
            {goal && date && (
              <span className="text-row-2 whitespace-nowrap text-meta phone:hidden">
                · {targetLabel(date, today)}
              </span>
            )}
          </span>
        ))}
        <span role="group" className={FACT} aria-label="This week’s goals">
          <span className={FACT_LABEL}>This week</span>
          <Link {...linkProps(FACT_VALUE)} href="/calendar" prefetch={false}>
            {all.total
              ? `${all.done} of ${plural(all.total, 'goal')}`
              : 'Choose this week’s goals'}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </span>
        <span role="group" className={FACT} aria-label="Notes">
          <span className={cn(FACT_LABEL, 'phone:sr-only')}>Notes</span>
          <PanelButton
            panel="notes"
            {...buttonProps({ variant: 'link' }, FACT_VALUE)}
          >
            {notes.length ? plural(notes.length, 'note') : 'Write a note'}
            <ChevronRight size={14} aria-hidden="true" />
          </PanelButton>
        </span>
      </div>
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
