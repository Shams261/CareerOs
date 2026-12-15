/**
 * The one time field's rules (`src/components/time-field.tsx`); 12-hour on screen since WI-178. A browser's own time
 * picker follows the device's locale and shows "02:30 PM" whatever the page's language, so
 * times are typed as text: "HH:MM", 00:00 to 23:59. Client-safe: no imports.
 */

/** What a field accepts, as an HTML `pattern` (anchored by the browser). */
export const TIME_PATTERN = '([01]\\d|2[0-3]):[0-5]\\d';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (h: string, m: string) => {
  const hours = Number(h);
  const minutes = Number(m);
  return hours > 23 || minutes > 59 ? null : `${pad(hours)}:${pad(minutes)}`;
};

/**
 * The typed time made tidy when the field is left: "930" → "09:30", "9" → "09:00",
 * "9:5" → "09:05", "2359" → "23:59". A value it cannot read ("24:00", "12:60", "ab") and an
 * empty one come back as typed, so the field's pattern refuses the first and an optional
 * field still posts "".
 */
export function tidyTime(raw: string): string {
  const s = raw.trim();
  let hhmm: string | null = null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{1,2})[:.](\d{1,2})$/.exec(s))) hhmm = clock(m[1], m[2]);
  else if ((m = /^(\d{1,2})[:.]?$/.exec(s))) hhmm = clock(m[1], '0');
  else if ((m = /^(\d{1,2})(\d{2})$/.exec(s))) hhmm = clock(m[1], m[2]);
  return hhmm ?? raw;
}

/**
 * The value while typing at its end: the colon goes in after two digits that make an hour
 * ("14" → "14:", "143" → "14:3"). Two digits that cannot be an hour ("93") are left for
 * `tidyTime` ("930" → "09:30").
 */
export function typedTime(value: string): string {
  const m = /^(\d{2})(\d{0,2})$/.exec(value);
  if (!m || Number(m[1]) > 23) return value;
  return `${m[1]}:${m[2]}`;
}

/**
 * A typed time as "HH:MM" (WI-178, the owner's ask: 12-hour times, "24 is confusing"): it
 * reads "9:30 AM", "9:30am", "930p", "9 pm", "12:15 AM" and still "21:30" or "0930". A bare
 * hour or hh:mm with no AM or PM is read as 24-hour ("9" is 09:00, "21:30" stays). Null when
 * it is not a time.
 */
export function to24(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))? ?([ap])\.?m?\.?$/.exec(s);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2] ?? '0');
    if (h < 1 || h > 12 || min > 59) return null;
    const hours = (h % 12) + (m[3] === 'p' ? 12 : 0);
    return `${pad(hours)}:${pad(min)}`;
  }
  const t = tidyTime(s);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null;
}

/** "HH:MM" as the screen shows it: "09:00" → "9:00 AM", "21:30" → "9:30 PM". */
export function clockOf(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}
