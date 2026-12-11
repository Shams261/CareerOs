/**
 * Pure helpers for the Settings page (WI-025; redrawn in WI-165): the line of what rings
 * today and the words of a reminder row. Covered by tests/settings-domain.test.ts.
 */
import { formatInTimeZone } from 'date-fns-tz';

/**
 * WI-165 (the owner's decision 7): what will still ring today, as one line above the reminder
 * rows. It is built from today's goals that have a time and the switches, with the same leads
 * the reminder job uses (the plan an hour before the first goal, a goal thirty minutes before
 * its start, the evening check from 21:00, the owner's own at their minute). A reminder that
 * depends on the day says so ("if something is left"); nothing is promised that may not come.
 */
export function ringsToday(input: {
  now: Date;
  zone: string;
  plan: boolean;
  goal: boolean;
  wrap: boolean;
  /** Today's goals that have a time and are still to come or to do. */
  starts: Date[];
  revision: { on: boolean; time: string };
  /** The owner's own reminders still waiting today; none while their switch is off. */
  own: Date[];
}) {
  const at = (d: Date) => formatInTimeZone(d, input.zone, 'HH:mm');
  const nowAt = at(input.now);
  const starts = [...input.starts].sort((a, b) => +a - +b);
  const parts: string[] = [];
  const first = starts[0];
  if (input.plan && first) {
    const t = new Date(+first - 60 * 60_000);
    if (+t > +input.now) parts.push(`Plan ${at(t)}`);
  }
  if (input.goal) {
    const times = starts
      .map((s) => new Date(+s - 30 * 60_000))
      .filter((t) => +t > +input.now)
      .map(at);
    if (times.length)
      parts.push(
        `Goal ${times.slice(0, 3).join(', ')}${times.length > 3 ? ` and ${times.length - 3} more` : ''}`,
      );
  }
  if (input.revision.on && input.revision.time > nowAt)
    parts.push(`Revision ${input.revision.time} if something is due`);
  if (input.wrap && starts.length && nowAt < '21:00')
    parts.push('Wrap 21:00 if something is left');
  if (input.own.length)
    parts.push(
      `Yours ${[...input.own]
        .sort((a, b) => +a - +b)
        .map(at)
        .join(', ')}`,
    );
  return parts.length ? parts.join(' · ') : 'Nothing more rings today';
}

/** "3 hours" or "45 min": an interview reminder's lead as a person says it. */
export const leadWords = (minutes: number) =>
  minutes % 60 === 0
    ? `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`
    : `${minutes} min`;

/**
 * " · Last sent Oct 28, 08:00" from the latest time a reminder of these kinds came out, or ""
 * when none has yet (WI-060): the row shows that reminders really go.
 */
export function lastSentText(dates: (Date | null)[], zone: string) {
  const latest = dates.filter((d): d is Date => !!d).sort((a, b) => +b - +a)[0];
  return latest
    ? ` · Last sent ${formatInTimeZone(latest, zone, 'd MMM, HH:mm')}`
    : '';
}
