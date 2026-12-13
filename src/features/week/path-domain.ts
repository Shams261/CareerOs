import { longDate } from '@/lib/time';

/** A day of the week's path (WI-170): how it went, by the streak's own rule. */
export type PathDay = {
  day: string;
  /**
   * Counted, kept by a saved point, gone without counting, before the first counted day (the
   * header's dots read it as ahead: no run to end), today, or still ahead.
   */
  state: 'counted' | 'bridged' | 'quiet' | 'before' | 'today' | 'ahead';
};

/**
 * The seven days of a week as stops of a path: a day counted (or bridged) by the streak's rule,
 * a past day that did not count (neutral, never red), today, and the days ahead. Read from the
 * streak's counted and bridged days, so the path and the header's dots never disagree.
 */
export function pathDays(
  days: string[],
  today: string,
  counted: readonly string[],
  bridged: readonly string[],
): PathDay[] {
  const done = new Set(counted);
  const kept = new Set(bridged);
  // The streak's first counted day (its list is oldest first): nothing before it is a gap.
  const first = counted[0] ?? null;
  return days.map((day) => ({
    day,
    state: done.has(day)
      ? 'counted'
      : kept.has(day)
        ? 'bridged'
        : day === today
          ? 'today'
          : day > today
            ? 'ahead'
            : !first || day < first
              ? 'before'
              : 'quiet',
  }));
}

/** The path's words for a screen reader: "Mon 7 Dec, counted" (the year when not this year's). */
export function pathDayWords(d: PathDay) {
  const what = {
    counted: 'counted',
    bridged: 'kept with a saved point',
    quiet: 'did not count',
    before: 'before your first counted day',
    today: 'today',
    ahead: 'ahead',
  }[d.state];
  return `${longDate(d.day)}, ${what}`;
}

/** Where the walker stands: today's stop, the week's last day once it is over, none ahead. */
export function walkerAt(days: string[], today: string) {
  if (today < days[0]) return -1;
  if (today > days[6]) return 6;
  return days.indexOf(today);
}

/** The days of the path that counted, by the streak's rule: a bridged day is kept, not counted. */
export const countedOn = (path: PathDay[]) =>
  path.filter((d) => d.state === 'counted').length;

/** How far the route is walked: to today this week, to the last day kept in a week gone. */
export function walkedTo(path: PathDay[], at: number, over: boolean) {
  if (!over) return Math.max(at, 0);
  const kept = path.map((d) => d.state).lastIndexOf('counted');
  return Math.max(kept, path.map((d) => d.state).lastIndexOf('bridged'), 0);
}
