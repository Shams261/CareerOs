/**
 * Today's words and counts (WI-065, ADR-027): the facts first, then one short line that cheers
 * them on. The owner chose short motivational lines beside the facts and a thin bar for the
 * week; never a streak, a score, a pace forecast or guilt. Every line is fixed text, checked
 * against BANNED_WORDS in the tests. Pure, importing only the schedule's pure plan lines, so
 * client parts can use it too.
 */
import { PLAN_LINES, planLine } from '@/features/schedule/plan-lines';

export { PLAN_LINES, planLine };

/** A line under Today's title, chosen by the day's facts; the day seeds the quiet ones. */
export const QUIET_LINES = [
  'A little progress is still progress.',
  'One clear step is enough to start.',
  'Show up first. The rest follows.',
] as const;

export function headerLine(input: {
  completed: number;
  planned: number;
  /** The day as YYYY-MM-DD; the same day always reads the same quiet line. */
  day: string;
}) {
  const { completed, planned, day } = input;
  if (planned > 0 && completed >= planned)
    return "Today's plan is done. Well kept.";
  if (completed === 1) return 'One goal done today. It counts.';
  if (completed > 1) return `${completed} goals done today. Keep the rhythm.`;
  const seed = [...day].reduce((n, c) => n + c.charCodeAt(0), 0);
  return QUIET_LINES[seed % QUIET_LINES.length];
}

type Milestone = 'none' | 'first' | 'half' | 'done';

/** This week as blocks done of blocks planned (cancelled ones left out), with its line. */
export function weekProgress(input: { done: number; planned: number }) {
  const { done, planned } = input;
  const ratio = planned ? Math.min(1, done / planned) : 0;
  const milestone: Milestone = !planned
    ? 'none'
    : done >= planned
      ? 'done'
      : done * 2 >= planned
        ? 'half'
        : done > 0
          ? 'first'
          : 'none';
  const line = !planned
    ? 'Plan a few goals and the week fills in here.'
    : {
        none: 'Each goal you finish shows here.',
        first: 'One session in. That counts.',
        half: "Halfway through this week's plan.",
        done: "This week's plan is done. Well kept.",
      }[milestone];
  return { done, planned, ratio, milestone, line };
}

/** Every fixed line on Today's home, for the copy check. */

export const HOME_COPY = [
  ...QUIET_LINES,
  ...PLAN_LINES,
  "Today's plan is done. Well kept.",
  'One goal done today. It counts.',
  'goals done today. Keep the rhythm.',
  'Plan a few goals and the week fills in here.',
  'Each goal you finish shows here.',
  'One session in. That counts.',
  "Halfway through this week's plan.",
  "This week's plan is done. Well kept.",
  // The first screen (WI-153).
  'Welcome',
  'Start small. Build your rhythm.',
  'Your timezone',
  'I practise coding problems',
  "I'm looking for a job",
  'Your Target',
  'Set a target',
  'Your first goal',
  'Add my first goal',
];
