/**
 * The owner's timezone as an IANA name (WI-153). Client-safe, no Zod: the first screen and
 * Settings → Account list the zones, and the server checks a chosen one before saving it.
 */
import { isTimeZone } from './time';

/**
 * "Asia/Kolkata", "America/Argentina/Buenos_Aires", "Etc/GMT+5" or "UTC". An offset ("+05:30"),
 * an abbreviation ("EST") or a lower-case spelling is refused even where `Intl` would take it:
 * every rule that sets the owner's days reads a zone by its name.
 */
const SHAPE = /^(?:UTC|[A-Z][A-Za-z_-]*(?:\/[A-Z0-9][A-Za-z0-9_+-]*){1,2})$/;

export const isIanaZone = (value: string) =>
  SHAPE.test(value) && isTimeZone(value);

/**
 * WI-164: a runtime may list a city by an older spelling only ("Asia/Calcutta", "Europe/Kiev").
 * Today's name is offered in its place wherever the runtime can use it; both name one zone.
 */
const RENAMED: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Europe/Kiev': 'Europe/Kyiv',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Dacca': 'Asia/Dhaka',
  'Asia/Thimbu': 'Asia/Thimphu',
  'Asia/Macao': 'Asia/Macau',
  'America/Godthab': 'America/Nuuk',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Africa/Asmera': 'Africa/Asmara',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Enderbury': 'Pacific/Kanton',
};

/** The zones this runtime knows, with UTC and the owner's current one, in order. */
export function zoneChoices(...also: (string | null | undefined)[]) {
  const known = (
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : []
  ).map((z) => (RENAMED[z] && isIanaZone(RENAMED[z]) ? RENAMED[z] : z));
  const extra = also.filter((z): z is string => !!z && isIanaZone(z));
  return [...new Set([...known, 'UTC', ...extra])].sort();
}

/** What the owner typed, as a zone is found by it: "new york" finds America/New_York. */
export const zoneMatches = (zone: string, typed: string) => {
  const flat = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s_/-]+/g, ' ')
      .trim();
  const q = flat(typed);
  return !q || flat(zone).includes(q);
};

/** "America/Port_of_Spain" reads "America/Port of Spain". */
export const zoneLabel = (zone: string) => zone.replaceAll('_', ' ');
