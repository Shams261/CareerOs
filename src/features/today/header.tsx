import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { shiftDay } from '@/lib/day';
import { DatePick } from './date-pick';

/**
 * Today's header (WI-152, the owner's choice of 2026-12-04): one row with the day arrows, the
 * date (which opens another day) and the bell. There is no More menu: what it held is on the
 * page (Add a goal, Log what I did, the day's review), beside it (the Target, Notes) or on
 * Progress (Activity).
 */
export function TodayHeader({
  day,
  today,
  zone,
  bounds,
  bell = null,
}: {
  day: string;
  today: string;
  zone: string;
  bounds: { start: Date };
  /** The bell that opens what needs attention; today only. */
  bell?: ReactNode;
}) {
  const isToday = day === today;
  const step =
    'button secondary small min-w-9 px-0 inline-grid place-items-center';
  return (
    <header className="mb-4">
      <div className="flex items-center gap-2">
        <h1
          className={
            isToday ? 'sr-only' : 'm-0 mr-1 text-[1.25rem] leading-none'
          }
        >
          {isToday ? 'Today' : day < today ? 'Past day' : 'Upcoming day'}
        </h1>
        <nav className="flex items-center gap-1" aria-label="Day navigation">
          <Link
            className={step}
            href={`/today?date=${shiftDay(day, -1)}`}
            aria-label="Previous day"
            prefetch={false}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          <DatePick
            key={day}
            value={day}
            long={formatInTimeZone(bounds.start, zone, 'EEEE, d MMMM')}
            short={formatInTimeZone(bounds.start, zone, 'EEE d MMM')}
          />
          <Link
            className={step}
            href={`/today?date=${shiftDay(day, 1)}`}
            aria-label="Next day"
            prefetch={false}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          {!isToday && (
            <Link
              className="button secondary small"
              href="/today"
              prefetch={false}
            >
              Today
            </Link>
          )}
        </nav>
        <span className="flex-1" />
        {bell}
      </div>
      <FeedbackOutlet channel="review" className="mt-2" />
    </header>
  );
}
