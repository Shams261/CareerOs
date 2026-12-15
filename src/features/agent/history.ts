/**
 * History on /rumi (WI-162, audit F): the conversations grouped by the owner's day (Today, This
 * week, Earlier), each with its day and time as the screens write them, and the search's one
 * rule. Pure and client-safe; covered by tests/rumi-chat.test.ts.
 */
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { weekOf } from '@/lib/day';

export const HISTORY_GROUPS = ['Today', 'This week', 'Earlier'] as const;
type HistoryGroup = (typeof HISTORY_GROUPS)[number];
export type HistoryRow = {
  id: string;
  title: string;
  /** "Tue 8 Dec · 10:54". */
  when: string;
  group: HistoryGroup;
};

export function historyRows(
  list: readonly { id: string; title: string; updatedAt: Date }[],
  now: Date,
  zone: string,
): HistoryRow[] {
  const today = dayKey(now, zone);
  const monday = weekOf(today);
  return list.map((c) => {
    const day = dayKey(c.updatedAt, zone);
    return {
      id: c.id,
      title: c.title,
      when: `${weekdayDate(day)} · ${clockTime(c.updatedAt, zone)}`,
      group: day === today ? 'Today' : day >= monday ? 'This week' : 'Earlier',
    };
  });
}

/** The search: every typed word in the title, case and accents aside. */
export function matchesSearch(title: string, query: string) {
  const plain = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const t = plain(title);
  return plain(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}
