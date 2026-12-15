import { BAR_TITLE } from '@/components/bar-title';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { shiftDay } from '@/lib/day';
import { DatePick } from './date-pick';
import { buttonProps } from '@/components/ui/button-class';

/**
 * Today's header (WI-152, the owner's choice of 2026-12-04): one row with the day arrows, the
 * date (which opens another day). The bell is beside the brand on every page. There is no More menu: what it held is on the
 * page (Add a goal, Log what I did, the day's review), beside it (the Target, Notes) or on
 * Progress (Activity).
 */
export function TodayHeader({
  day,
  today,
  zone,
  bounds,
}: {
  day: string;
  today: string;
  zone: string;
  bounds: { start: Date };
}) {
  const isToday = day === today;
  const step = buttonProps(
    { variant: 'secondary', size: 'small' },
    'min-w-9 px-0 inline-grid place-items-center phone:min-h-10 phone:min-w-10',
  );
  return (
    <header>
      <div className={cn(BAR_TITLE, 'gap-x-2')}>
        <nav className="flex items-center gap-1" aria-label="Day navigation">
          <Link
            {...step}
            href={`/today?date=${shiftDay(day, -1)}`}
            aria-label="Previous day"
            prefetch={false}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          <DatePick
            key={day}
            value={day}
            // One date look on every page (WI-167, UX-12): short, as on a phone.
            long={formatInTimeZone(bounds.start, zone, 'EEE d MMM')}
            short={formatInTimeZone(bounds.start, zone, 'EEE d MMM')}
          />
          <Link
            {...step}
            href={`/today?date=${shiftDay(day, 1)}`}
            aria-label="Next day"
            prefetch={false}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          {!isToday && (
            <Link
              {...buttonProps({ variant: 'secondary', size: 'small' })}
              href="/today"
              prefetch={false}
            >
              Today
            </Link>
          )}
        </nav>
        {/* After the arrows, so they never move as the day changes (2026-12-05). */}
        {/* Today's heading is the long-term goal under the greeting (WI-178, the owner's ask of
            2026-12-14); another day is named here. */}
        {isToday ? (
          <p className="sr-only">Today</p>
        ) : (
          <h1 className="m-0 ml-2 text-row font-semibold leading-none text-meta phone:hidden">
            {day < today ? 'Past day' : 'Upcoming day'}
          </h1>
        )}
      </div>
      <FeedbackOutlet channel="review" className="mb-3" />
    </header>
  );
}
