/**
 * Which errors may speak to the owner (WI-122). Services refuse with `new Error('<a sentence
 * for the owner>')` or a `UserError`; everything else (a TypeError, a Prisma error, anything
 * carrying a `code` or Next's `digest`) is unexpected, so its text never reaches the screen.
 */

/** An expected refusal whose message is written for the owner. */
export class UserError extends Error {
  name = 'UserError';
}

/** The owner-facing words of an error, or null when the error is unexpected. */
export function ownerWords(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  if ('code' in error || 'digest' in error) return null;
  const plain = Object.getPrototypeOf(error) === Error.prototype;
  return (plain || error instanceof UserError) && error.message
    ? error.message
    : null;
}

/** A Prisma or pg error code, or '' (codes are safe to log; messages are not). */
export const errorCode = (error: unknown) =>
  error && typeof error === 'object' && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';

/** The words for text holding a NUL byte (`\u0000`), which PostgreSQL refuses in text (WI-166). */
export const NUL_WORDS =
  "Text can't contain a hidden null character. Remove it and try again.";

/**
 * Whether the database refused a NUL byte in text (SQLSTATE 22021), as pg raises it or as
 * Prisma's driver adapter wraps it (`meta.driverAdapterError.cause.originalCode`). The owner
 * typed it, so it is answered in words, never as "Unable to save… Reference" (WI-166).
 */
export function isNulRefusal(error: unknown): boolean {
  const seen: unknown[] = [];
  let at: unknown = error;
  while (at && typeof at === 'object' && !seen.includes(at)) {
    seen.push(at);
    const e = at as {
      code?: unknown;
      originalCode?: unknown;
      meta?: { driverAdapterError?: unknown };
      cause?: unknown;
    };
    if (e.code === '22021' || e.originalCode === '22021') return true;
    at = e.meta?.driverAdapterError ?? e.cause;
  }
  return false;
}

/** The fallback line with a short reference the owner can quote; the log carries the same. */
export const withReference = (fallback: string, ref: string) =>
  `${fallback} Reference ${ref}.`;
