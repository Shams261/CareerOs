import { formatInTimeZone } from 'date-fns-tz';
import { plural } from '@/lib/copy';
import { shortDate } from '@/lib/time';
import { weekOf } from '@/lib/day';
import type { Dot } from '@/features/streak/domain';
import { daysCounted } from '@/features/streak/domain';
import { formatDuration } from '@/features/schedule/row';
import { shortWeekLabel } from '@/features/review/labels';

/**
 * Progress in words (WI-157, ADR-039). Pure: the week's one number, the dots said in words, the
 * run history, the bests, the season line and an earlier week's row, each from the records the
 * streak and the week already read. No score, no comparison, no forecast.
 */

/** "Tue", for a DATE label. */
const weekday = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'EEE');
/** "Mon", "Mon and Thu", "Mon, Wed and Thu". */
const listed = (words: string[]) =>
  words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/**
 * The week's one number (the owner's decision 1): "4 of 6 goals · 5 of 7 days counted". The
 * goals are this week's listed ones, each once; the days are counted by the streak's own rule.
 * With no goals the days alone.
 */
export function weekNumber(
  goals: { listed: boolean; done: boolean }[],
  week: { dot: Dot }[],
) {
  const list = goals.filter((g) => g.listed);
  const done = list.filter((g) => g.done).length;
  const counted = daysCounted(week);
  const days = `${counted} of 7 days counted`;
  return {
    goals: { done, total: list.length },
    counted,
    line: list.length
      ? `${done} of ${plural(list.length, 'goal')} · ${days}`
      : days,
  };
}

/**
 * Recorded time as one line (decision 1): every kind, the minutes the streak counts. An empty
 * week says so instead of a row of zeros (K).
 */
export const recordedLine = (minutes: number) =>
  minutes > 0
    ? `${formatDuration(minutes)} recorded`
    : 'Nothing recorded yet this week';

/**
 * The week's dots in words for sighted readers (UX-13): only what is not plain from a filled
 * dot. "Tue brought back with a point · Wed did not count". Null when every day so far counted.
 */
export function dotWords(week: { day: string; dot: Dot }[]) {
  const of = (dot: Dot) =>
    week.filter((d) => d.dot === dot).map((d) => weekday(d.day));
  const bridged = of('bridged');
  const none = of('none');
  const parts = [
    bridged.length ? `${listed(bridged)} brought back with a point` : '',
    none.length ? `${listed(none)} did not count` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** Ended runs shown before "…" takes the rest. */
const RUNS_SHOWN = 5;
/**
 * The chain's history in one line (T): "Runs since 26 Oct: 20 days · 9 days · now 10". Only
 * once a run has ended; the run going on is the headline's.
 */
export function runHistory(input: {
  since: string | null;
  runs: number[];
  current: number;
}) {
  if (!input.since || !input.runs.length) return null;
  const shown = input.runs.slice(-RUNS_SHOWN).map((n) => plural(n, 'day'));
  const parts = [
    ...(input.runs.length > RUNS_SHOWN ? ['…'] : []),
    ...shown,
    ...(input.current ? [`now ${input.current}`] : []),
  ];
  return `Runs since ${shortDate(input.since)}: ${parts.join(' · ')}`;
}

/** Days counted in one week, from the streak's counted days. */
export const daysIn = (counted: readonly string[], monday: string) =>
  counted.filter((d) => weekOf(d) === monday).length;

/**
 * The owner's own bests (T), each only once it is more than zero: the longest run, the most
 * days counted in one week and the most goals done in one week. They cover the window the
 * streak reads (`since`).
 */
export function bestsList(input: {
  longestRun: number;
  counted: readonly string[];
  goalsByWeek: Record<string, number>;
}) {
  const perWeek = new Map<string, number>();
  for (const d of input.counted)
    perWeek.set(weekOf(d), (perWeek.get(weekOf(d)) ?? 0) + 1);
  const days = Math.max(0, ...perWeek.values());
  const goals = Math.max(0, ...Object.values(input.goalsByWeek));
  return [
    input.longestRun ? `${plural(input.longestRun, 'day')} in a row` : '',
    days ? `${plural(days, 'day')} counted in one week` : '',
    goals ? `${plural(goals, 'goal')} done in one week` : '',
  ].filter(Boolean);
}

/**
 * The season in one line (U): from the first day with a session, the days since and the
 * sessions recorded. "Since 26 Oct · 42 days · 105 sessions". Null before the first session.
 */
export function seasonLine(
  weeks: { day: string; sessions: number; future: boolean }[][],
) {
  const days = weeks.flat().filter((c) => !c.future);
  const first = days.findIndex((c) => c.sessions > 0);
  if (first < 0) return null;
  const season = days.slice(first);
  const sessions = season.reduce((n, c) => n + c.sessions, 0);
  return `Since ${shortDate(season[0].day)} · ${plural(season.length, 'day')} · ${plural(sessions, 'session')}`;
}

/**
 * An earlier week in one row (T): "23 – 29 Nov · 3 of 5 goals · 6 of 7 days" (since WI-170 the
 * carried and dropped are said by each goal when the week opens). Parts that are zero are left
 * out; a week with no goals gives its days alone.
 */
export function earlierWeekLine(w: {
  weekStart: string;
  total: number;
  done: number;
  carried: number;
  dropped: number;
  days: number;
}) {
  return [
    shortWeekLabel(w.weekStart),
    w.total ? `${w.done} of ${plural(w.total, 'goal')}` : '',
    // Carried and dropped are said by each goal's row when the week opens (WI-170 review).
    w.days ? `${w.days} of 7 days` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
