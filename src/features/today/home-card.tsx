import { Suspense } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { StreakNotes } from '@/features/streak/line';
import { QuoteLine } from './daily-line-card';
import { dayPart, greeting } from './daily-line';
import type { TodayView } from './page-data';

/**
 * The top of Home (WI-152; redrawn on 2026-12-04 after the owner called the card cluttered):
 * no card. The greeting is the page's title on the canvas and the quotation one quiet line under
 * it; the one streak is the header's pill (2026-12-05). The day's numbers, the week
 * and the Target are not repeated here: the list below counts the day, and the week and the
 * Target sit beside it.
 */
export function HomeHello({ v }: { v: TodayView }) {
  const { user, now, day } = v;
  const part = dayPart(Number(formatInTimeZone(now, user.timezone, 'H')));
  return (
    <section
      className="mb-5 border-b border-divider pb-5"
      aria-label="Today at a glance"
    >
      <p className="m-0 font-display text-[2.3rem] leading-[1.05] phone:text-[1.8rem]">
        {greeting(part, user.name)}
      </p>
      <QuoteLine day={day} part={part} />
      <Suspense fallback={null}>
        <StreakNotes user={user} now={now} />
      </Suspense>
    </section>
  );
}
