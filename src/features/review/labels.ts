/** Weekly review labels (WI-125, moved from the page). Pure; dates are labels. */
import { formatInTimeZone } from 'date-fns-tz';
import { shiftDay } from '@/lib/day';

const label = (day: string, pattern: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', pattern);
/** "19 – 25 Oct", or "26 Oct – 1 Nov": a week, day first, as on Goal (WI-097). */
export const shortWeekLabel = (monday: string) => {
  const sunday = shiftDay(monday, 6);
  return label(monday, 'MMM') === label(sunday, 'MMM')
    ? `${label(monday, 'd')} – ${label(sunday, 'd MMM')}`
    : `${label(monday, 'd MMM')} – ${label(sunday, 'd MMM')}`;
};
/** A kind's name on the review (WI-156, UX-11): DSA reads as Practice, the rest as they are. */
export const kindName = (group: string) =>
  group === 'DSA' ? 'Practice' : group;
