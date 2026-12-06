import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageShortcuts } from '@/components/shortcuts';
import { UtilityMenu } from '@/components/utility-menu';
import { shiftDay } from '@/lib/day';
import { reviewSummaryLine } from '../domain';
import { STEPS, shortWeekLabel, weekLabel } from '../labels';
import type { ReviewView } from '../page-data';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import {
  TODAY_HEAD,
  TODAY_HEAD_ROW,
  TODAY_SUMMARY,
  TODAY_TITLE,
  TODAY_UTIL,
} from '@/components/ui/classes';

// The week beside the title. A phone hides it: the facts line under the title leads with it.
const WEEK =
  'text-[20px] font-normal text-ink-2 phone:hidden phone:min-w-0 phone:overflow-hidden phone:text-[16px] phone:text-ellipsis phone:whitespace-nowrap';
// The arrows and This week sit in the title's row; a phone keeps them on one line.
const WEEK_NAV =
  'm-0 inline-flex flex-wrap items-center gap-1.5 phone:shrink-0 phone:flex-nowrap phone:gap-0.5';
// An arrow is a small square button whose mark turns teal when pointed at; a phone gives it a
// bare 32px target. (The button's own rules keep its border, ink and height.)
const WEEK_ARROW = 'min-w-7 hover:text-primary phone:min-w-8 phone:p-0';
// The three steps as tabs in one tinted strip; three equal tabs on a phone.
const STEPS_BAR =
  'mb-6 flex w-fit max-w-full flex-wrap gap-1.5 rounded-md bg-subtle p-1 phone:grid phone:w-auto phone:grid-cols-[repeat(3,minmax(0,1fr))] phone:gap-1';
const STEP =
  'inline-flex min-h-10 items-center gap-2 rounded-sm px-3.5 py-2 text-[13px] font-semibold phone:min-h-[38px] phone:justify-center phone:px-1.5 phone:py-2';
// The step that is open is a raised white tab; the others darken when pointed at.
const STEP_CURRENT = 'bg-surface text-ink [box-shadow:var(--shadow-sm)]';
const STEP_OTHER = 'text-ink-2 hover:text-ink';
// The step's number in a small disc, teal on the open step; a phone has no room for it.
const STEP_NUMBER =
  'inline-grid size-[22px] place-items-center rounded-[50%] text-[11px] phone:hidden';

/** The page head: the week, its navigation, Details and Look back, and the steps. */
export function ReviewHeader({ v }: { v: ReviewView }) {
  const {
    thisWeek,
    monday,
    nextMonday,
    step,
    s,
    hasNext,
    status,
    weekWord,
    href,
  } = v;
  return (
    <>
      <PageShortcuts
        shortcuts={[]}
        prev={href(step, shiftDay(monday, -7))}
        next={hasNext ? href(step, nextMonday) : undefined}
      />
      <header className={TODAY_HEAD} data-ui="today-head">
        <div className={TODAY_HEAD_ROW}>
          <div className={TODAY_TITLE}>
            <h1>Weekly review</h1>
            <span className={WEEK} aria-label={weekLabel(monday)}>
              {shortWeekLabel(monday)}
            </span>
            <nav className={WEEK_NAV} aria-label="Week navigation">
              <Link
                {...buttonProps(
                  { variant: 'secondary', size: 'small' },
                  WEEK_ARROW,
                )}
                href={href(step, shiftDay(monday, -7))}
                aria-label="Earlier week"
                prefetch={false}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </Link>
              {/* Earlier / Later, so the stepper's Next week keeps its name to itself. */}
              {hasNext && (
                <Link
                  {...buttonProps(
                    { variant: 'secondary', size: 'small' },
                    WEEK_ARROW,
                  )}
                  href={href(step, nextMonday)}
                  aria-label="Later week"
                  prefetch={false}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              )}
              {monday !== thisWeek && (
                <Link
                  {...buttonProps(
                    { variant: 'secondary', size: 'small' },
                    'phone:hidden',
                  )}
                  href={href(step, thisWeek)}
                  prefetch={false}
                >
                  This week
                </Link>
              )}
            </nav>
          </div>
          <UtilityMenu>
            <Link
              {...buttonProps(
                { variant: 'link', hook: 'today-util' },
                TODAY_UTIL,
              )}
              href={href('details')}
              aria-current={step === 'details' ? 'page' : undefined}
              prefetch={false}
            >
              Details
            </Link>
            <Link
              {...buttonProps(
                { variant: 'link', hook: 'today-util' },
                TODAY_UTIL,
              )}
              href="/review/look-back"
              prefetch={false}
            >
              Look back
            </Link>
          </UtilityMenu>
        </div>
        <p className={TODAY_SUMMARY} data-ui="today-summary">
          {/* One span: the summary is a flex row and would wrap at every text node. */}
          <span>
            <span className="hidden phone:inline">
              {shortWeekLabel(monday)} ·{' '}
            </span>
            {weekWord} · {reviewSummaryLine(status, s.totals, s.focus.actual)}
          </span>
        </p>
      </header>
      <nav className={STEPS_BAR} aria-label="Review steps">
        {STEPS.map(([key, title], i) => (
          <Link
            key={key}
            href={href(key)}
            aria-current={step === key ? 'step' : undefined}
            prefetch={false}
            className={cn(STEP, step === key ? STEP_CURRENT : STEP_OTHER)}
          >
            <span
              className={cn(
                STEP_NUMBER,
                step === key ? 'bg-primary text-on-brand' : 'bg-subtle',
              )}
              aria-hidden="true"
            >
              {i + 1}
            </span>
            {title}
          </Link>
        ))}
      </nav>
    </>
  );
}
