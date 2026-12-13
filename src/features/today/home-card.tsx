import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { StreakNotes } from '@/features/streak/line';
import { QuoteLine } from './daily-line-card';
import { dayPart, greeting } from './daily-line';
import type { TodayView } from './page-data';
import { HomeFacts } from './home-facts';
import { PAGE_TITLE_LONG } from '@/components/bar-title';
import { SprintEnd } from '@/features/sprint/home';
import { sprintChip, sprintStatus } from '@/features/sprint/domain';
import { pillClass } from '@/components/ui/classes';

/**
 * The top of Home (WI-152; redrawn on 2026-12-04 after the owner called the card cluttered):
 * no card. The greeting is the page's title on the canvas and the quotation one quiet line under
 * it; the one streak is the header's pill (2026-12-05). The day's numbers are not repeated
 * here: the list below counts the day. Since WI-170 the Target, the week and the notes are one
 * line under the greeting (`HomeFacts`).
 */
export async function HomeHello({ v }: { v: TodayView }) {
  const { user, now, day, today } = v;
  // WI-169: the sprint's day when the owner gave it a length.
  const sprint = sprintStatus(
    {
      startedOn: user.sprintStartedOn?.toISOString().slice(0, 10) ?? null,
      days: user.sprintDays,
    },
    today,
  );
  // The quotation's switch, read here so the first draw is already right.
  const quoteOn = (await cookies()).get('silsila-daily-line')?.value !== 'off';
  const part = dayPart(Number(formatInTimeZone(now, user.timezone, 'H')));
  return (
    <section
      className="mb-5 border-b border-divider pb-5"
      aria-label="Today at a glance"
    >
      {/* One page-title look (WI-166, UX-3); the page's h1 is "Today", for screen readers. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className={PAGE_TITLE_LONG}>{greeting(part, user.name)}</p>
        {sprint && !sprint.ended && (
          <span className={pillClass('info')} data-testid="sprint-chip">
            {sprintChip(sprint)}
          </span>
        )}
      </div>
      <QuoteLine day={day} part={part} initial={quoteOn} />
      <HomeFacts v={v} />
      {sprint?.ended && <SprintEnd days={sprint.of} />}
      <Suspense fallback={null}>
        <StreakNotes user={user} now={now} />
      </Suspense>
    </section>
  );
}
