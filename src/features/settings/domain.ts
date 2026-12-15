/**
 * Pure helpers for the Settings page (WI-025; redrawn in WI-165): the line of what rings
 * today and the words of a reminder row. Covered by tests/settings-domain.test.ts.
 */
import { formatInTimeZone } from 'date-fns-tz';
import { clockOf } from '@/lib/time-input';
import { inQuietHours } from '@/features/nudges/domain';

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
  /**
   * WI-166 (the final audit's T2-7): Jobs' reminders the job will still make today (a time at
   * or before now means its next run), and whether today's revision reminder was already made.
   */
  jobs?: { follow: Date[]; interviews: Date[] };
  revisionSent?: boolean;
  /** WI-166: in quiet hours everything but the owner's own waits in the bell. */
  quiet?: { start: string; end: string };
}) {
  const at = (d: Date) => formatInTimeZone(d, input.zone, 'HH:mm');
  const nowAt = at(input.now);
  const quiet = input.quiet;
  let held = false;
  // A time in quiet hours is left out of what rings; the line says the rest waits (WI-166).
  const rings = (local: string) => {
    if (quiet && inQuietHours(local, quiet.start, quiet.end)) {
      held = true;
      return false;
    }
    return true;
  };
  // On screen 12-hour (WI-178); `at` stays 24-hour for the quiet-hours checks.
  const when = (d: Date) => (+d <= +input.now ? 'soon' : clockOf(at(d)));
  const starts = [...input.starts].sort((a, b) => +a - +b);
  const parts: string[] = [];
  const first = starts[0];
  if (input.plan && first) {
    const t = new Date(+first - 60 * 60_000);
    if (+t > +input.now && rings(at(t))) parts.push(`Plan ${clockOf(at(t))}`);
  }
  if (input.goal) {
    const times = starts
      .map((s) => new Date(+s - 30 * 60_000))
      .filter((t) => +t > +input.now)
      .map(at)
      .filter(rings);
    if (times.length)
      parts.push(
        `Goal ${times.slice(0, 3).map(clockOf).join(', ')}${times.length > 3 ? ` and ${times.length - 3} more` : ''}`,
      );
  }
  if (input.revision.on) {
    const time =
      input.revision.time > nowAt
        ? input.revision.time
        : input.revisionSent
          ? null
          : nowAt;
    if (time && rings(time))
      parts.push(
        `Revision ${time === nowAt ? 'soon' : clockOf(time)} if something is due`,
      );
  }
  if (input.jobs) {
    const follow = [...input.jobs.follow]
      .sort((a, b) => +a - +b)
      .filter((d) => rings(at(+d < +input.now ? input.now : d)));
    if (follow.length)
      parts.push(
        `Job follow-up ${when(follow[0])}${follow.length > 1 ? ` (${follow.length})` : ''}`,
      );
    const rounds = [...input.jobs.interviews]
      .sort((a, b) => +a - +b)
      .filter((d) => rings(at(+d < +input.now ? input.now : d)))
      .map(when);
    if (rounds.length)
      parts.push(`Interview ${[...new Set(rounds)].join(', ')}`);
  }
  if (input.wrap && starts.length && nowAt < '21:00' && rings('21:00'))
    parts.push(`Wrap ${clockOf('21:00')} if something is left`);
  if (input.own.length)
    parts.push(
      `Yours ${[...input.own]
        .sort((a, b) => +a - +b)
        .map((d) => clockOf(at(d)))
        .join(', ')}`,
    );
  const line = parts.length ? parts.join(' · ') : 'Nothing more rings today';
  return held ? `${line} · in quiet hours the rest waits in the bell` : line;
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
    ? ` · Last sent ${formatInTimeZone(latest, zone, 'd MMM, h:mm a')}`
    : '';
}
