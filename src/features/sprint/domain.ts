import { plural } from '@/lib/copy';
import { shortDate } from '@/lib/time';

/**
 * Sprints (WI-169, ADR-044) as pure rules. A sprint is the stretch between two Start fresh
 * presses, with a length only when the owner chose one. Start fresh may keep the stretch: its
 * summary (below) and the export of that day are frozen into a `Sprint` row, and the records
 * themselves go.
 */

/** The lengths the owner can choose; no length is the default. */
export const SPRINT_LENGTHS = [7, 14, 30] as const;

/** The word typed to confirm Start fresh. */
export const RESET_WORD = 'RESET';

/** Whole days from one calendar label to another (DATE labels, never instants). */
export const daysBetween = (from: string, to: string) =>
  Math.round(
    (+new Date(`${to}T12:00:00Z`) - +new Date(`${from}T12:00:00Z`)) /
      86_400_000,
  );

/**
 * Where the sprint stands today, for Home's chip and end card: day N of its length, and whether
 * the length has run out. Null without a length, or before the sprint's first day.
 */
export function sprintStatus(
  sprint: { startedOn: string | null; days: number | null },
  today: string,
) {
  if (!sprint.startedOn || !sprint.days) return null;
  const day = daysBetween(sprint.startedOn, today) + 1;
  if (day < 1) return null;
  return {
    day: Math.min(day, sprint.days),
    of: sprint.days,
    /** The length has run out: today is after its last day. */
    ended: day > sprint.days,
  };
}

/** Home's chip: "Day 3 of 7". */
export const sprintChip = (s: { day: number; of: number }) =>
  `Day ${s.day} of ${s.of}`;

/** Home's end card's one sentence: "7 days are done." */
export const sprintEndLine = (days: number) =>
  `${days === 1 ? '1 day is' : `${days} days are`} done.`;

/** What a stretch held: the summary Start fresh shows and a kept sprint freezes. */
export type SprintReport = {
  startedOn: string;
  endedOn: string;
  days: number;
  goals: { listed: number; done: number };
  daysCounted: number;
  bestRun: number;
  /** Recorded time, every kind, and by kind (largest first). */
  minutes: number;
  byKind: { kind: string; minutes: number }[];
  /** Distinct problems with an attempt (ADR-038: solved is any attempt). */
  problemsSolved: number;
  attempts: number;
  /** Practice lessons done, and other roadmap items done. */
  lessonsDone: number;
  itemsDone: number;
  applications: number;
  rounds: number;
  /** The week goals finished in the stretch, in the order they were finished. */
  goalsDone: string[];
  /** The Targets of the stretch. */
  targets: string[];
  /** Notes written in the stretch (WI-169: they go too, so they make it worth keeping). */
  notes: number;
};

/** At most this many finished goals are named in a report; the count covers the rest. */
export const GOALS_NAMED = 40;

/** Recorded time in words: "45 min", "3 h", "26 h 30 min". */
export function timeWords(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** The stretch's dates: "12 Nov – 12 Dec", one date when it is one day. */
export const datesWords = (r: { startedOn: string; endedOn: string }) =>
  r.startedOn === r.endedOn
    ? shortDate(r.startedOn)
    : `${shortDate(r.startedOn)} – ${shortDate(r.endedOn)}`;

/**
 * The stretch in one line, as Start fresh shows it:
 * "12 Nov – 12 Dec · 31 days · 14 of 22 goals · 19 days counted · best streak 9 · 26 h recorded".
 * A part with nothing in it is left out.
 */
export function stretchLine(r: SprintReport) {
  return [
    datesWords(r),
    plural(r.days, 'day'),
    r.goals.listed
      ? `${r.goals.done} of ${plural(r.goals.listed, 'goal')}`
      : '',
    r.daysCounted ? `${plural(r.daysCounted, 'day')} counted` : '',
    r.bestRun ? `best streak ${r.bestRun}` : '',
    r.minutes ? `${timeWords(r.minutes)} recorded` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** True when the stretch holds nothing worth keeping. */
export const emptyStretch = (r: SprintReport) =>
  !r.goals.listed &&
  !r.daysCounted &&
  !r.minutes &&
  !r.attempts &&
  !r.lessonsDone &&
  !r.itemsDone &&
  !r.applications &&
  !r.rounds &&
  !r.problemsSolved &&
  !r.targets.length &&
  !r.notes;

/** The name Start fresh offers: "Sprint 2 · 12 Nov – 12 Dec". */
export const defaultSprintName = (
  kept: number,
  r: { startedOn: string; endedOn: string },
) => `Sprint ${kept + 1} · ${datesWords(r)}`;

/** A kept sprint's facts as labelled numbers, for its page and its report; empty ones left out. */
export function reportFacts(r: SprintReport) {
  return [
    [
      'Goals done',
      r.goals.listed ? `${r.goals.done} of ${r.goals.listed}` : '',
    ],
    ['Days counted', r.daysCounted ? `${r.daysCounted} of ${r.days}` : ''],
    ['Best streak', r.bestRun ? plural(r.bestRun, 'day') : ''],
    ['Time recorded', r.minutes ? timeWords(r.minutes) : ''],
    ['Problems solved', r.problemsSolved ? String(r.problemsSolved) : ''],
    ['Lessons done', r.lessonsDone ? String(r.lessonsDone) : ''],
    ['Roadmap items done', r.itemsDone ? String(r.itemsDone) : ''],
    ['Applications', r.applications ? String(r.applications) : ''],
    ['Interview rounds', r.rounds ? String(r.rounds) : ''],
  ].filter(([, v]) => v) as [string, string][];
}

/** How strong a fact is, for its bubble's colour and size (the owner's ask of 2026-12-12). */
export type BubbleTone = 'gold' | 'strong' | 'good' | 'soft';
/** Which fact a bubble is: its colour is the fact's own, the same in every sprint. */
type BubbleKey =
  | 'goals'
  | 'days'
  | 'streak'
  | 'time'
  | 'problems'
  | 'lessons'
  | 'items'
  | 'apps'
  | 'rounds';
export type Bubble = {
  key: BubbleKey;
  label: string;
  value: string;
  tone: BubbleTone;
};

/** A share in four steps: 75% or more is the best colour, never a red one for a low share. */
const shareTone = (done: number, of: number): BubbleTone =>
  !of
    ? 'soft'
    : done / of >= 0.75
      ? 'gold'
      : done / of >= 0.5
        ? 'strong'
        : done / of >= 0.25
          ? 'good'
          : 'soft';

/** A count against its own steps (a streak of 7, ten hours). */
const countTone = (n: number, steps: [number, number, number]): BubbleTone =>
  n >= steps[2]
    ? 'gold'
    : n >= steps[1]
      ? 'strong'
      : n >= steps[0]
        ? 'good'
        : 'soft';

/**
 * A kept sprint's facts as bubbles: the same facts as `reportFacts`, each with a tone by how
 * well it went. Shares by their share; counts by steps of their own.
 */
export function reportBubbles(r: SprintReport): Bubble[] {
  const hours = r.minutes / 60;
  const all: (Bubble | null)[] = [
    r.goals.listed
      ? {
          key: 'goals',
          label: 'Goals done',
          value: `${r.goals.done} of ${r.goals.listed}`,
          tone: shareTone(r.goals.done, r.goals.listed),
        }
      : null,
    r.daysCounted
      ? {
          key: 'days',
          label: 'Days counted',
          value: `${r.daysCounted} of ${r.days}`,
          tone: shareTone(r.daysCounted, r.days),
        }
      : null,
    r.bestRun
      ? {
          key: 'streak',
          label: 'Best streak',
          value: plural(r.bestRun, 'day'),
          tone: countTone(r.bestRun, [2, 4, 7]),
        }
      : null,
    r.minutes
      ? {
          key: 'time',
          label: 'Time recorded',
          value: timeWords(r.minutes),
          tone: countTone(hours, [2, 5, 10]),
        }
      : null,
    r.problemsSolved
      ? {
          key: 'problems',
          label: 'Problems solved',
          value: String(r.problemsSolved),
          tone: countTone(r.problemsSolved, [3, 7, 15]),
        }
      : null,
    r.lessonsDone
      ? {
          key: 'lessons',
          label: 'Lessons done',
          value: String(r.lessonsDone),
          tone: countTone(r.lessonsDone, [2, 5, 10]),
        }
      : null,
    r.itemsDone
      ? {
          key: 'items',
          label: 'Roadmap items done',
          value: String(r.itemsDone),
          tone: countTone(r.itemsDone, [2, 5, 10]),
        }
      : null,
    r.applications
      ? {
          key: 'apps',
          label: 'Applications',
          value: String(r.applications),
          tone: countTone(r.applications, [2, 5, 10]),
        }
      : null,
    r.rounds
      ? {
          key: 'rounds',
          label: 'Interview rounds',
          value: String(r.rounds),
          tone: countTone(r.rounds, [1, 2, 4]),
        }
      : null,
  ];
  return all.filter((b): b is Bubble => !!b);
}

/**
 * The live stretch's bubbles on Progress (WI-171): an area that is off is hidden everywhere
 * (ADR-037), so its facts are left out. A kept sprint's page shows them all: it is a record.
 */
export const areaBubbles = (
  bubbles: Bubble[],
  areas: { practice: boolean; jobs: boolean },
) =>
  bubbles.filter(
    (b) =>
      (areas.practice || (b.key !== 'problems' && b.key !== 'lessons')) &&
      (areas.jobs || (b.key !== 'apps' && b.key !== 'rounds')),
  );
