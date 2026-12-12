/**
 * The one 24-hour time field's rules (`src/components/time-field.tsx`). A browser's own time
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
