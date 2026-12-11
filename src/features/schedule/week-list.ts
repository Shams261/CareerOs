import { formatInTimeZone } from 'date-fns-tz';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const label = (day: string, pattern: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', pattern);

/** "Thu 29". */
export function dayName(day: string) {
  return `${WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()]} ${label(day, 'd')}`;
}

/** "26 Oct – 1 Nov", or "19 – 25 Oct" inside one month. */
export function weekRange(days: string[]) {
  return label(days[0], 'MMM') === label(days[6], 'MMM')
    ? `${label(days[0], 'd')} – ${label(days[6], 'd MMM')}`
    : `${label(days[0], 'd MMM')} – ${label(days[6], 'd MMM')}`;
}
