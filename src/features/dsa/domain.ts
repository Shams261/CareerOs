import { z } from 'zod';
import { shiftDay } from '@/lib/day';
import { isDsa } from '@/lib/categories';
import { weekdayDate } from '@/lib/time';
const confidence = z.enum(['RED', 'YELLOW', 'GREEN']);
export const attemptInput = z
  .object({
    problemId: z.string().min(1),
    requestId: z.uuid(),
    confidenceAfter: confidence,
    solvedIndependently: z.enum(['YES', 'PARTIAL', 'NO']),
    durationMinutes: z.preprocess(
      (v) => (v === '' || v == null ? undefined : v),
      z.coerce.number().int().min(1).max(1440).optional(),
    ),
    notes: z.string().trim().max(2000).default(''),
    mistake: z.string().trim().max(1000).default(''),
  })
  .refine(
    (v) =>
      v.solvedIndependently === 'YES'
        ? v.confidenceAfter !== 'RED'
        : v.confidenceAfter !== 'GREEN',
    {
      message:
        'Solved on your own needs Okay or Solid; with hints or the solution, Shaky or Okay.',
      path: ['confidenceAfter'],
    },
  );
/** A session with what its block is for, as an attempt reads it (WI-154). */
export type SessionFor = {
  category: string;
  task: {
    dsaProblemId: string | null;
    roadmapItemId: string | null;
    interviewRoundId: string | null;
    weekGoalId: string | null;
  } | null;
};
/** What a session's block is for, selected with the session. */
export const SESSION_FOR_SELECT = {
  category: true,
  task: {
    select: {
      dsaProblemId: true,
      roadmapItemId: true,
      interviewRoundId: true,
      weekGoalId: true,
    },
  },
} as const;
/**
 * Whether a session's time belongs to an attempt on this problem (WI-154): its block is for
 * this problem, or is for nothing at all and is DSA work. A session for another problem, a
 * lesson, an interview round or a goal of the owner's own is never this problem's time.
 */
export function sessionServes(s: SessionFor, problemId: string) {
  if (s.task?.dsaProblemId) return s.task.dsaProblemId === problemId;
  const forNothing =
    !s.task ||
    (!s.task.roadmapItemId && !s.task.interviewRoundId && !s.task.weekGoalId);
  return forNothing && isDsa(s.category);
}
/** How an attempt was solved, in the owner's words. */
export const solvedText = {
  YES: 'on my own',
  PARTIAL: 'with hints',
  NO: 'needed the solution',
} as const;
/**
 * The revision ladder (WI-094, made manual by ADR-038 in WI-155): three revisions of a solved
 * problem, 3, 7 and 14 days after the day it was first solved. The owner alone marks a step
 * Completed or Not completed, in any order, and can take it back. Nothing settles by itself: a
 * step whose day has passed stays Not completed, and is due until the owner completes it.
 */
const LADDER_DAYS = [3, 7, 14] as const;
const LADDER_STEPS = LADDER_DAYS.length;
/** A step's stored status: "done" when the owner completed it, "" when not. */
const DONE = 'done';
export type LadderProblem = {
  attemptsCount: number;
  nextRevisionAt: Date | null;
  revisionStartedOn: Date | null;
  revisionOutcomes: string[];
};
// @db.Date values are calendar labels represented by UTC midnight, not instants to zone-format.
const revisionDay = (value: Date) => value.toISOString().slice(0, 10);
/** The day step `n` (1–3) of a ladder started on `startedOn` falls on. */
const stepDay = (startedOn: string, n: number) =>
  shiftDay(startedOn, LADDER_DAYS[n - 1]);
/**
 * Each step's status from the stored outcomes, three slots. Rows written before WI-155 hold
 * "revised" (read as completed) or "missed" (read as not completed); they are read, never
 * rewritten.
 */
const stepsDone = (outcomes: string[]) =>
  LADDER_DAYS.map((_, i) => outcomes[i] === DONE || outcomes[i] === 'revised');
/** The stored fields for a ladder started on `startedOn` with these steps completed. */
function ladderData(startedOn: string, done: boolean[]) {
  const open = done.findIndex((d) => !d);
  return {
    revisionOutcomes: done.map((d) => (d ? DONE : '')),
    revisionStage: done.filter(Boolean).length,
    // The earliest step not completed, so the index on it still finds what is due.
    nextRevisionAt: open < 0 ? null : new Date(stepDay(startedOn, open + 1)),
    revisionManual: false,
  };
}
/** A ladder begun on `day`, the day of the first attempt: nothing completed. */
export function startLadder(day: string) {
  return {
    revisionStartedOn: new Date(day),
    ...ladderData(day, [false, false, false]),
  };
}
/** Step `step` (1–3) marked Completed or Not completed by the owner; the others as they were. */
export function withStep(p: LadderProblem, step: number, done: boolean) {
  if (!p.revisionStartedOn)
    throw new Error('Revision dates start when you solve it.');
  if (!Number.isInteger(step) || step < 1 || step > LADDER_STEPS)
    throw new Error('Choose revision 1, 2 or 3.');
  const steps = stepsDone(p.revisionOutcomes);
  steps[step - 1] = done;
  return ladderData(revisionDay(p.revisionStartedOn), steps);
}
type LadderStep = {
  n: number;
  /** The step's fixed day: the first solve's day plus 3, 7 or 14. */
  day: string;
  done: boolean;
  /** Its day is today or gone and it is not completed. */
  due: boolean;
};
export type LadderState = {
  /** 'unattempted' | 'none' (attempted, no ladder yet) | 'open' | 'finished' (all completed). */
  state: 'unattempted' | 'none' | 'open' | 'finished';
  steps: LadderStep[];
  /** How many steps are completed. */
  done: number;
  /** The first step that is due, or null. */
  dueStep: number | null;
};
export function ladderState(p: LadderProblem, today: string): LadderState {
  if (!p.attemptsCount || !p.revisionStartedOn)
    return {
      state: p.attemptsCount ? 'none' : 'unattempted',
      steps: [],
      done: 0,
      dueStep: null,
    };
  const start = revisionDay(p.revisionStartedOn);
  const done = stepsDone(p.revisionOutcomes);
  const steps = done.map((d, i) => {
    const day = stepDay(start, i + 1);
    return { n: i + 1, day, done: d, due: !d && day <= today };
  });
  const count = done.filter(Boolean).length;
  return {
    state: count === LADDER_STEPS ? 'finished' : 'open',
    steps,
    done: count,
    dueStep: steps.find((s) => s.due)?.n ?? null,
  };
}
/**
 * A problem's revision state as a date the owner remembers (WI-155): the first step not
 * completed, "R1 · Wed 9 Dec", due when its day is today or gone; "All revised" once all three
 * are completed; null before the ladder starts. `label` is the same for a screen reader.
 */
export function revisionWord(l: LadderState): {
  text: string;
  label: string;
  tone: 'next' | 'due' | 'done';
} | null {
  if (!l.steps.length) return null;
  const next = l.steps.find((s) => !s.done);
  if (!next) return { text: 'All revised', label: 'All revised', tone: 'done' };
  const date = weekdayDate(next.day);
  return {
    text: `R${next.n} · ${date}`,
    label: `Revision ${next.n}, ${date}${next.due ? ', due' : ''}`,
    tone: next.due ? 'due' : 'next',
  };
}
/**
 * The one rule for "due for revision" (ADR-038), read by Practice, the bell, the reminder, the
 * command bar, Rumi and the weekly review: a ladder step whose day is today or gone and that
 * the owner has not completed. A revision date set before the ladder existed stays due until
 * it is done.
 */
export function revisionIsDue(
  p: Omit<LadderProblem, 'revisionStartedOn'> & {
    revisionStartedOn?: Date | null;
  },
  day: string,
) {
  if (!p.attemptsCount) return false;
  if (!p.revisionStartedOn)
    return !!p.nextRevisionAt && revisionDay(p.nextRevisionAt) <= day;
  return (
    ladderState({ ...p, revisionStartedOn: p.revisionStartedOn }, day)
      .dueStep !== null
  );
}
/**
 * A database filter that holds every problem the due rule can name on `day`, for the readers
 * that count in SQL first: the stored earliest open step's day, or a row from before WI-155
 * with a step marked "missed", which is not completed and whose day is gone. Read it with
 * `revisionIsDue`.
 */
export const dueWhere = (day: string) => ({
  attemptsCount: { gt: 0 },
  OR: [
    { nextRevisionAt: { lte: new Date(day) } },
    { revisionOutcomes: { has: 'missed' } },
  ],
});

// The library's filter words live with the other words (WI-145), so its client form
// carries no Zod.
export { STATUS_FILTERS, type StatusFilter } from './words';

/**
 * An imported problem's notes, read for the screen (WI-093). The bundle writes
 * "LeetCode 217 · Companies (Prashad): Google, Amazon · Core list (Arrays & Hashing)": the
 * source's name and the list's name are the import's business, so the line keeps the number
 * and the companies, and the list becomes one word for the eyebrow (Core or More practice).
 */
export function problemNoteLine(notes: string | null | undefined): {
  line: string | null;
  list: 'core' | 'more' | null;
} {
  if (!notes?.trim()) return { line: null, list: null };
  let list: 'core' | 'more' | null = null;
  const kept = notes
    .split(/\s·\s/)
    .map((seg) => seg.trim())
    .filter((seg) => {
      if (/^Core list(\s|\(|$)/.test(seg)) {
        list = 'core';
        return false;
      }
      if (/^More practice(\s|\(|$)/.test(seg)) {
        list = 'more';
        return false;
      }
      return seg.length > 0;
    })
    .map((seg) => seg.replace(/^Companies \([^)]*\):\s*/, 'Companies: '))
    .filter((seg) => !/^Companies:\s*$/.test(seg));
  return { line: kept.length ? kept.join(' · ') : null, list };
}

/** A segment the curriculum's import writes into a problem's notes. */
const IMPORTED_SEGMENT =
  /^(LeetCode \d+|Companies \([^)]*\):.*|Core list(\s.*|\(.*)?|More practice(\s.*|\(.*)?)$/;
/**
 * The owner's own words in a problem's notes, for "What I learned" (WI-155): empty while the
 * notes hold only what the curriculum's import wrote there ("LeetCode 217 · Companies (…): … ·
 * Core list (…)"), so the box starts empty and the owner's words replace that line.
 */
export function ownNote(notes: string | null | undefined) {
  if (!notes?.trim()) return '';
  return notes.split(/\s·\s/).every((seg) => IMPORTED_SEGMENT.test(seg.trim()))
    ? ''
    : notes;
}
