import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { weekdayDate } from '@/lib/time';
import { progressWords } from '@/features/week/domain';
import type { WeekGoalView } from '@/features/week/page-data';
import { forDay } from './home-goals';
import {
  FinishGoal,
  MoveGoal,
  StartGoal,
} from '@/features/quicklog/goal-controls';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { ROW_META, ROW_TITLE } from '@/components/ui/classes';

/**
 * Today's goals that have no time (WI-152): the same Start, Done and Move as a timed goal.
 * The goal the top of the page already offers has no second Start here. A goal that work was
 * logged on today stays in view with what was done, after the rest moved to another day.
 */
export function UntimedGoals({
  goals,
  day,
  today,
  heroGoalId,
}: {
  goals: WeekGoalView[];
  day: string;
  today: string;
  /** The goal the top of the page offers: its Start is there. */
  heroGoalId: string | null;
}) {
  // The goal shown large at the top of the day is not listed a second time.
  goals = goals.filter((g) => g.id !== heroGoalId);
  if (!goals.length) return null;
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const next = tomorrow.toISOString().slice(0, 10);
  return (
    <ol
      className="m-0 mb-2 flex list-none flex-col p-0"
      aria-label="Goals for any time"
    >
      {goals.map((g) => {
        const here = forDay(g, day);
        // A counted goal keeps its +1 done on Home while units are left (2026-12-05).
        // A goal carried into next week (Move past Sunday) keeps only what was done today.
        const open =
          !g.done &&
          !g.settledAt &&
          day === today &&
          (here || !!g.progress?.left);
        const facts = [
          g.source === 'Your own' ? null : g.source,
          g.progress ? progressWords(g.progress, g.unit) : null,
          g.loggedToday > 0 && day === today
            ? `${g.loggedToday} done today`
            : null,
          !g.done && g.settledAt
            ? 'the rest is next week'
            : !g.done && !here && g.day
              ? `the rest is on ${weekdayDate(g.day)}`
              : null,
          // A done goal is struck through; no word under it (WI-178).
          !g.done && !open && here ? 'any time' : null,
        ].filter(Boolean);
        return (
          <li
            key={g.id}
            // WI-170: the day trail's stop for this goal points here.
            id={`goal-${g.id}`}
            className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 border-t border-divider py-3 first:border-t-0"
          >
            <span
              aria-hidden="true"
              className={cn(
                'mt-1 grid size-[1.15rem] place-items-center rounded-full border-[1.6px]',
                g.done
                  ? 'border-success bg-success text-surface'
                  : g.loggedToday > 0
                    ? 'border-warning'
                    : 'border-border',
              )}
            >
              {g.done && <Check size={12} strokeWidth={3} />}
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  'm-0 [overflow-wrap:anywhere]',
                  ROW_TITLE,
                  // Done reads as done at a glance, struck through (WI-178).
                  g.done &&
                    'font-medium text-ink-2 line-through decoration-success decoration-[1.5px]',
                )}
              >
                {g.href ? (
                  <Link {...linkProps()} href={g.href} prefetch={false}>
                    {g.title}
                  </Link>
                ) : (
                  g.title
                )}
                {g.done && <span className="sr-only"> (done)</span>}
              </p>
              {facts.length > 0 && (
                <p className={cn('m-0', ROW_META)}>{facts.join(' · ')}</p>
              )}
              {/* The goal the top of the page offers has its Start, Done and Move there. */}
              {open && g.id !== heroGoalId && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StartGoal goalId={g.id} title={g.title} small />
                  {g.kind === 'own' ? (
                    <FinishGoal
                      goalId={g.id}
                      title={g.title}
                      requestId={randomUUID()}
                      left={g.progress?.left}
                      unit={g.unit}
                      small
                    />
                  ) : (
                    g.href && (
                      <Link
                        {...buttonProps({
                          variant: 'secondary',
                          size: 'small',
                        })}
                        href={g.href}
                        prefetch={false}
                      >
                        {g.kind === 'problem' ? 'Record an attempt' : 'Open'}
                      </Link>
                    )
                  )}
                  <MoveGoal
                    goalId={g.id}
                    title={g.title}
                    tomorrow={next}
                    small
                  />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
