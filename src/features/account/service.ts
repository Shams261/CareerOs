import 'server-only';
import { getTimezoneOffset } from 'date-fns-tz';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { isIanaZone, zoneLabel } from '@/lib/zones';
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { plural } from '@/lib/copy';
import { readStreak } from '@/features/streak/service';

/**
 * WI-164 (the owner's rule of 2026-12-11): a change of zone is shown before it is saved. Every
 * day is counted by the owner's calendar day (ADR-035), so a new zone can move past days, the
 * runs they made and today itself; the owner reads that, then confirms. `token` is the zone the
 * lines were written for.
 */
export class ZonePreview extends Error {
  constructor(
    public token: string,
    public lines: string[],
  ) {
    super(`Changing to ${zoneLabel(token)} would do this. Confirm to save it.`);
  }
}

const shift = (minutes: number) => {
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  const size = [h ? plural(h, 'hour') : '', m ? `${m} min` : '']
    .filter(Boolean)
    .join(' ');
  return `${size} ${minutes > 0 ? 'later' : 'earlier'}`;
};

/** What saving `zone` would change for this owner, in lines the confirmation shows. */
export async function zoneChangeLines(
  user: ScheduleUser,
  zone: string,
  now: Date,
) {
  const [was, next] = await Promise.all([
    readStreak(user, now),
    readStreak({ ...user, timezone: zone }, now),
  ]);
  const lines: string[] = [];
  const today = dayKey(now, zone);
  lines.push(
    today === dayKey(now, user.timezone)
      ? `It is ${clockTime(now, zone)} there now; today stays ${weekdayDate(today)}.`
      : `It is ${clockTime(now, zone)} there now, so today becomes ${weekdayDate(today)}.`,
  );
  const moved =
    was.counted.filter((d) => !next.counted.includes(d)).length +
    next.counted.filter((d) => !was.counted.includes(d)).length;
  // Only what changes is said: "your run of 0 becomes 0" tells the owner nothing.
  const changes = [
    was.counted.length !== next.counted.length
      ? `${plural(was.counted.length, 'day')} counted becomes ${next.counted.length}`
      : '',
    was.current !== next.current
      ? `your run of ${was.current} becomes ${next.current}`
      : '',
    was.best !== next.best
      ? `your best run of ${was.best} becomes ${next.best}`
      : '',
  ].filter(Boolean);
  if (changes.length || moved)
    lines.push(
      `Your days are counted again by the new zone: ${
        changes.length
          ? changes.join(', ')
          : `${plural(Math.max(1, Math.round(moved / 2)), 'day')} counted on another date`
      }. Earlier weeks on Progress may change.`,
    );
  else lines.push('Your streak and your earlier weeks stay as they are.');
  const by = Math.round(
    (getTimezoneOffset(zone, now) - getTimezoneOffset(user.timezone, now)) /
      60_000,
  );
  if (by)
    lines.push(
      `Goals that already have a time keep their moment, so their clock times read ${shift(by)}. A goal near midnight may show under another day.`,
    );
  lines.push(
    'Reminder times you set (Revision, job follow-up) keep their clock time in the new zone.',
  );
  return lines;
}

/** A zone as the owner chose it, or a refusal in their words. */
export function checkZone(value: unknown) {
  const zone = typeof value === 'string' ? value.trim() : '';
  if (!isIanaZone(zone))
    throw new UserError(
      'Timezone: choose a zone from the list, such as Asia/Kolkata.',
    );
  return zone;
}

/**
 * The owner's timezone (WI-153), from the first screen and Settings → Account. It sets every
 * local day, so it is written with the copy each reminder preference keeps, in one transaction
 * under the owner lock. The first screen also saves which areas are on (Practice, Jobs).
 * Planned goals are instants and stay where they are; generation reads the new zone from here on.
 */
export async function setTimezone(
  user: { id: string },
  value: unknown,
  areas?: { practiceOn: boolean; jobsOn: boolean },
) {
  const zone = checkZone(value);
  await locked(user.id, async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { timezone: zone, ...areas },
    });
    await tx.notificationPreference.updateMany({
      where: { userId: user.id },
      data: { timezone: zone },
    });
  });
  return zone;
}
