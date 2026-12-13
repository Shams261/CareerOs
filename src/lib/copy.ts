/** Copy rules shared by every feature that writes words for the owner (WI-123). */

/** Words that never appear in nudge, Rumi or coach copy (tested). */
export const BANNED_WORDS = [
  'missed',
  'failed',
  "didn't",
  'didn’t',
  'streak',
  "don't break",
  'don’t break',
  // Reminder copy says what is true now, not what was not done (WI-049).
  "haven't",
  'haven’t',
];

/** "1 block", "3 blocks"; `many` for irregular words. */
export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * A title as a line on screen starts with a capital (WI-174, the owner's rule): the curriculum
 * names its problems in lower case ("contains duplicate"). Only the first letter changes, and
 * only on screen; the stored title is the owner's and is never rewritten.
 */
export const sentenceStart = (title: string) =>
  /^[a-z]/.test(title) ? title[0].toUpperCase() + title.slice(1) : title;

/**
 * How many of a long list are shown first (WI-174, the owner's choice after the walk-through):
 * "3 revisions for today · 23 more". The rest open with Show; no record changes.
 */
export const TODAY_FIRST = 3;
