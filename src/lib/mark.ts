/**
 * A goal's own colour for the small mark before its name (WI-183, the owner's choice of
 * 2026-12-16: the mark is coloured, the name stays ink). Picked from the name, so one goal keeps
 * its colour on Home and Goal and from day to day; nine hues, the kept sprint's bubbles. The
 * mark is decoration: nothing is said by colour alone. Pure.
 */
const MARKS = [
  'text-[var(--bubble-time)]',
  'text-[var(--bubble-goals)]',
  'text-[var(--bubble-problems)]',
  'text-[var(--bubble-days)]',
  'text-[var(--bubble-lessons)]',
  'text-[var(--bubble-items)]',
  'text-[var(--bubble-rounds)]',
  'text-[var(--bubble-apps)]',
  'text-[var(--bubble-streak)]',
] as const;

export function markClass(name: string) {
  let h = 0;
  for (const c of name.trim().toLowerCase())
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return MARKS[h % MARKS.length];
}
