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

/** The zones this runtime knows, with UTC and the owner's current one, in order. */
export function zoneChoices(...also: (string | null | undefined)[]) {
  const known =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [];
  const extra = also.filter((z): z is string => !!z && isIanaZone(z));
  return [...new Set([...known, 'UTC', ...extra])].sort();
}

/** "America/Port_of_Spain" reads "America/Port of Spain". */
export const zoneLabel = (zone: string) => zone.replaceAll('_', ' ');
