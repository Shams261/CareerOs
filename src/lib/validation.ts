import { z } from 'zod';
import { to24 } from './time-input';
import { isLocalTime, isTimeZone } from './time';

/** "confidenceAfter" → "Confidence after", "contacts.0.email" → "Contacts email". */
export const fieldLabel = (path: PropertyKey[]) =>
  path
    .filter((p) => typeof p === 'string')
    .map((p) =>
      String(p)
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .toLowerCase(),
    )
    .join(' ')
    .replace(/^./, (c) => c.toUpperCase());

/**
 * One line per Zod issue for form feedback. The field is named in words, never as the raw
 * schema key, and not repeated when the message already starts with it.
 */
export function issueMessages(issues: z.core.$ZodIssue[]) {
  return [
    ...new Set(
      issues.map((i) => {
        const label = fieldLabel(i.path);
        return label && !i.message.toLowerCase().startsWith(label.toLowerCase())
          ? `${label}: ${i.message}`
          : i.message;
      }),
    ),
  ].join('; ');
}
export const resourceUrl = z.url().refine((v) => {
  if (!URL.canParse(v)) return false;
  const u = new URL(v);
  return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password;
}, 'Use an HTTP or HTTPS URL without credentials');
/**
 * A time typed in a form, kept as "HH:MM" (24-hour): the field shows 12-hour times since
 * WI-178, so "9:30 PM" arrives as typed and is read here ("21:30" still is).
 */
export const localTime = z.preprocess(
  (v) => (typeof v === 'string' ? (to24(v) ?? v) : v),
  z.string().refine(isLocalTime, 'Type a time such as 9:30 AM.'),
);

/**
 * An id read from the address (`?c=`, `?block=`, `/jobs/[id]`), or undefined when it cannot be
 * one (WI-166). Every id is a cuid or a short key of letters, digits, `_` and `-`; anything else
 * (a NUL byte, which PostgreSQL refuses in text, or a repeated parameter) is treated as missing,
 * so the page shows its own "not found" or default view instead of the error page.
 */
export function addressId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[\w-]{1,128}$/.test(value)
    ? value
    : undefined;
}
/** Text read from the address with any NUL byte removed (WI-166): PostgreSQL refuses `\0`. */
export const withoutNul = (value: string) => value.replaceAll('\u0000', '');
export const timezone = z
  .string()
  .refine(isTimeZone, 'Use a valid IANA timezone');
