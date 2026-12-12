import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { StreakNotes } from '@/features/streak/line';
import { QuoteLine } from './daily-line-card';
import { dayPart, greeting } from './daily-line';
import type { TodayView } from './page-data';
import { PAGE_TITLE_LONG } from '@/components/bar-title';

/**
 * The top of Home (WI-152; redrawn on 2026-12-04 after the owner called the card cluttered):
 * no card. The greeting is the page's title on the canvas and the quotation one quiet line under
 * it; the one streak is the header's pill (2026-12-05). The day's numbers, the week
 * and the Target are not repeated here: the list below counts the day, and the week and the
 * Target sit beside it.
 */
export async function HomeHello({ v }: { v: TodayView }) {
  const { user, now, day } = v;
  // The quotation's switch, read here so the first draw is already right.
  const quoteOn = (await cookies()).get('silsila-daily-line')?.value !== 'off';
  const part = dayPart(Number(formatInTimeZone(now, user.timezone, 'H')));
  return (
    <section
      className="mb-5 border-b border-divider pb-5"
      aria-label="Today at a glance"
    >
      {/* One page-title look (WI-166, UX-3); the page's h1 is "Today", for screen readers. */}
      <p className={PAGE_TITLE_LONG}>{greeting(part, user.name)}</p>
      <QuoteLine day={day} part={part} initial={quoteOn} />
      <Suspense fallback={null}>
        <StreakNotes user={user} now={now} />
      </Suspense>
    </section>
  );
}
