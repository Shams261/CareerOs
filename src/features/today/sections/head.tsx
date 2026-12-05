import { TodayHeader } from '../header';
import type { TodayView } from '../page-data';

/** Today's header: the day arrows and the date (WI-152). The bell is in the layout. */
export function TodayHead({ v }: { v: TodayView }) {
  const { user, today, day, bounds } = v;
  return (
    <TodayHeader day={day} today={today} zone={user.timezone} bounds={bounds} />
  );
}
