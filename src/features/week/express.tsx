import { hourIn, stopLook, timeOfDay, weekDates } from './express-domain';
import {
  ExpressBack,
  ExpressDefs,
  ExpressFront,
  ExpressStation,
  ExpressTrain,
} from './express-scene';
import { ExpressView } from './express-view';
import { pathDayWords, walkedTo, walkerAt, type PathDay } from './path-domain';

const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
/**
 * The week on Goal as the Weekly Express (WI-170, the owner's choice of 2026-12-13, replacing
 * the road trip): a station a day, gold once it counted by the streak's rule; the train at
 * today, or at the week's last kept day once the week is over; the goals station's windows lit
 * one per goal done; the sky by the owner's clock. The facts under the picture say the same in
 * words, and the stations are buttons with their day's words.
 */
export function WeekExpress({
  days,
  path,
  today,
  done,
  total,
  zone,
  now,
  current,
}: {
  days: string[];
  path: PathDay[];
  today: string;
  done: number;
  total: number;
  zone: string;
  now: Date;
  /** The week shown is this week: the train stands at today. */
  current: boolean;
}) {
  const todayAt = current ? walkerAt(days, today) : -1;
  const at = todayAt >= 0 ? todayAt : walkedTo(path, -1, days[6] < today);
  return (
    <ExpressView
      // A new day (the page left open past midnight) or another week starts the view afresh.
      key={`${days[0]}:${at}`}
      stops={path.map((d, i) => ({
        short: SHORT[i],
        long: LONG[i],
        words: pathDayWords(d),
        look: stopLook(d.state),
      }))}
      at={at}
      today={todayAt}
      counted={path.filter((d) => d.state === 'counted').length}
      done={done}
      total={total}
      dates={weekDates(days[0], days[6])}
      zone={zone}
      time={timeOfDay(hourIn(zone, now))}
      goalsHref="#week-goals-heading"
      defs={<ExpressDefs />}
      back={<ExpressBack />}
      station={<ExpressStation done={done} total={total} />}
      train={<ExpressTrain />}
      front={<ExpressFront />}
    />
  );
}
