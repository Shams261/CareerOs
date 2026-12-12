import { z } from 'zod';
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
export const localTime = z.string().refine(isLocalTime);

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
