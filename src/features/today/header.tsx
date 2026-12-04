import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { DateJump } from '@/components/date-jump';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { shiftDay } from '@/lib/day';
import { PanelButton, PressButton } from './panels';
import { LiveMinutes } from './live-summary';
import { UtilityMenu } from '@/components/utility-menu';

/**
 * The Today header (WI-063, WI-065; WI-152): the heading with the date and the day arrows, the
 * bell, and one More menu for the utilities (date, Activity, Notes, Log, Add, the day's review,
 * Edit target). Today's own facts are in its header card under this; "Add a goal" also lives
 * with the day's list.
 */
export function TodayHeader({
  day,
  today,
  zone,
  bounds,
  summary,
  running,
  renderedAt,
  noteCount,
  reviewed,
  closing = false,
  rested = false,
  goalAction = null,
  bell = null,
}: {
  day: string;
  today: string;
  zone: string;
  bounds: { start: Date };
  summary: {
    completed: number;
    planned: number;
    plannedMinutes: number;
    recordedMinutes: number;
  };
  running: boolean;
  renderedAt: string;
  noteCount: number;
  /** null when the day cannot be reviewed yet (a future date). */
  reviewed: boolean | null;
  /** Close the Day replaces Review day (WI-029). */
  closing?: boolean;
  /** The owner marked this day as rest (WI-028). */
  rested?: boolean;
  /** Edit target or Set a target, kept in More (WI-063). */
  goalAction?: ReactNode;
  /** The bell that opens what needs attention (WI-152); today only. */
  bell?: ReactNode;
}) {
  const isToday = day === today;
  return (
    <header className={`today-head${isToday ? '' : ' is-other-day'}`}>
      <div className="today-head-row">
        <div className="today-title">
          <h1>
            {isToday ? 'Today' : day < today ? 'Past day' : 'Upcoming day'}
          </h1>
          <span className="today-date">
            <span className="today-date-long">
              {formatInTimeZone(bounds.start, zone, 'EEEE, d MMMM')}
            </span>
            {/* One header row on a phone (WI-049): the short date. */}
            <span className="today-date-short" aria-hidden="true">
              {formatInTimeZone(bounds.start, zone, 'EEE d MMM')}
            </span>
          </span>
          <nav className="day-nav" aria-label="Day navigation">
            <Link
              className="button secondary small day-nav-step"
              href={`/today?date=${shiftDay(day, -1)}`}
              aria-label="Previous day"
              prefetch={false}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </Link>
            <Link
              className="button secondary small day-nav-step"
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
        </div>
        {bell}
        <UtilityMenu>
          <span className="today-util-date">
            <DateJump key={day} value={day} path="/today" label="Open a date" />
          </span>
          {isToday && (
            <PanelButton panel="activity" className="link-button today-util">
              Activity <ArrowUpRight size={14} aria-hidden="true" />
            </PanelButton>
          )}
          {isToday && (
            <PanelButton panel="notes" className="link-button today-util">
              Notes{noteCount ? ` · ${noteCount}` : ''}
            </PanelButton>
          )}
          {isToday && (
            <PanelButton panel="log-work" className="button secondary">
              Log what I did
            </PanelButton>
          )}
          <PressButton press="add-block" className="button secondary">
            <Plus size={14} aria-hidden="true" /> Add a goal
          </PressButton>
          {/* The day's review, one entry (WI-152): from the stop time it closes the day. It
              no longer takes the header or the top of the page. */}
          {reviewed !== null && (
            <PanelButton panel="review" className="button secondary">
              {closing && !reviewed
                ? 'Close the day'
                : reviewed
                  ? 'Edit review'
                  : 'Review day'}
            </PanelButton>
          )}
          {goalAction}
        </UtilityMenu>
      </div>
      {/* Today's facts are in its header card (WI-152); another day keeps one line. */}
      {!isToday && (
        <p className="today-facts" aria-label="The day in numbers">
          <span className="today-fact">
            <strong>
              <LiveMinutes
                minutes={summary.recordedMinutes}
                running={running}
                renderedAt={renderedAt}
                day={day}
              />
            </strong>{' '}
            recorded
          </span>
          <span className="today-fact">
            {summary.planned ? (
              <>
                <strong>
                  {summary.completed} of {summary.planned}
                </strong>{' '}
                goal{summary.planned === 1 ? '' : 's'}
              </>
            ) : (
              'Nothing planned'
            )}
          </span>
          {reviewed && <span className="pill success">Reviewed</span>}
          {rested && <span className="pill">Rest day</span>}
        </p>
      )}
      <FeedbackOutlet channel="review" className="mt-2" />
    </header>
  );
}
