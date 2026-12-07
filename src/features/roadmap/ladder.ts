import {
  ladderState,
  revisionIsDue,
  revisionWord,
  startLadder,
  withStep,
  type LadderState,
} from '@/features/dsa/domain';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';
import { dayKey, shortDate } from '@/lib/time';

/**
 * Revision on a roadmap (WI-159, ADR-040): the owner's choice per roadmap, on Practice's manual
 * ladder (ADR-038). With the switch on, Done starts three steps on +3, +7 and +14 days; the
 * owner sets each Completed or Not completed, in any order, and back. A step is due when its
 * day is today or gone and it is not completed; nothing is ever "overdue" or missed. With the
 * switch off, nothing on the roadmap is due anywhere. A reading never revises, and an item that
 * follows a Practice problem has its revision there (ADR-025).
 */

export type RevisingRoadmap = {
  revisionOn?: boolean | null;
  key?: string | null;
  surface?: string | null;
};
/**
 * The roadmap's items come back for revision: its switch is on, or it is the DSA curriculum
 * while Practice presents it (Practice is where revision lives, ADR-038; it has no switch).
 */
export const revises = (r: RevisingRoadmap | null | undefined) =>
  !!r &&
  (!!r.revisionOn || (r.key === DSA_ROADMAP_KEY && r.surface === 'PRACTICE'));

/** The same rule as a database filter on `Roadmap`. */
const REVISING_ROADMAP = {
  OR: [
    { revisionOn: true },
    { key: DSA_ROADMAP_KEY, surface: 'PRACTICE' as const },
  ],
};

/**
 * Every item the due rule can name on `day`, for the readers that count in SQL: done, not a
 * reading, not a problem's item, on a live roadmap that revises, its earliest open step's day
 * today or gone. The stored date is the ladder's own (or, on a lesson done before WI-159, the
 * old schedule's, due until the owner sets a step), so the filter is the rule itself.
 */
export const dueItemWhere = (day: string) => ({
  status: 'DONE' as const,
  dsaProblemId: null,
  nextRevisionAt: { lte: new Date(day) },
  OR: [{ practiceRole: null }, { practiceRole: { not: 'RESOURCE' as const } }],
  roadmap: { archivedAt: null, ...REVISING_ROADMAP },
});

export type LadderItem = {
  status: string;
  completedAt: Date | null;
  nextRevisionAt: Date | null;
  revisionStartedOn: Date | null;
  revisionOutcomes: string[];
  practiceRole?: string | null;
  dsaProblemId?: string | null;
};

/** A reading is read once; a problem's item revises in Practice. */
const ownsRevision = (i: Pick<LadderItem, 'practiceRole' | 'dsaProblemId'>) =>
  i.practiceRole !== 'RESOURCE' && !i.dsaProblemId;

/** The ladder fields a Done writes (`revises`): three steps from `day`, none completed. */
export function itemLadderStart(day: string) {
  return {
    revisionStartedOn: new Date(day),
    ...ladderFields(startLadder(day)),
  };
}
/** The ladder's own columns: a problem's also carries `revisionManual`, an item has none. */
const ladderFields = (d: {
  revisionOutcomes: string[];
  revisionStage: number;
  nextRevisionAt: Date | null;
}) => ({
  revisionOutcomes: d.revisionOutcomes,
  revisionStage: d.revisionStage,
  nextRevisionAt: d.nextRevisionAt,
});

/** Reopen, Back to not started: the ladder goes with the mark; Undo brings it back. */
export const CLEARED_LADDER = {
  revisionStartedOn: null,
  revisionOutcomes: [] as string[],
  nextRevisionAt: null,
  revisionStage: 0,
};

/**
 * The day an item's ladder runs from: its own, or, for a lesson done before WI-159 that has
 * none, the day it was done. Null when it is not done.
 */
function ladderStart(i: LadderItem, zone: string) {
  if (i.revisionStartedOn) return i.revisionStartedOn;
  if (i.status !== 'DONE' || !i.completedAt) return null;
  return new Date(dayKey(i.completedAt, zone));
}

/** Due by the one rule: the earliest open step's day is today or gone. */
export function itemIsDue(i: LadderItem, day: string) {
  if (i.status !== 'DONE' || !ownsRevision(i)) return false;
  return revisionIsDue({ ...i, attemptsCount: 1 }, day);
}

export type ItemLadder = LadderState & {
  /** "R1 · Wed 9 Dec" for the row, with its tone; null before the ladder. */
  word: ReturnType<typeof revisionWord>;
};

/**
 * An item's ladder as the row shows it, or null when it has none to show: not done, a reading,
 * a problem's item, or a roadmap that does not revise. A lesson done before WI-159 shows the
 * three steps from the day it was done; until the owner sets one, its stored date alone says
 * whether a step is due, so the row, the bell and the reminder agree.
 */
export function itemLadder(
  i: LadderItem,
  roadmap: RevisingRoadmap,
  today: string,
  zone: string,
): ItemLadder | null {
  if (i.status !== 'DONE' || !ownsRevision(i) || !revises(roadmap)) return null;
  const start = ladderStart(i, zone);
  if (!start) return null;
  const state = ladderState(
    { ...i, attemptsCount: 1, revisionStartedOn: start },
    today,
  );
  if (!i.revisionStartedOn) {
    const due = itemIsDue(i, today);
    let marked = false;
    state.steps = state.steps.map((s) => {
      const on = due && s.due && !marked;
      if (on) marked = true;
      return { ...s, due: on };
    });
    state.dueStep = state.steps.find((s) => s.due)?.n ?? null;
  }
  return { ...state, word: revisionWord(state) };
}

/**
 * Step `step` set Completed or Not completed (the owner's select). A lesson done before WI-159
 * gets its ladder stored from the day it was done with this first change.
 */
export function itemStepData(
  i: LadderItem,
  step: number,
  done: boolean,
  zone: string,
) {
  const start = ladderStart(i, zone);
  if (i.status !== 'DONE' || !start)
    throw new Error('Revision dates start when you mark it done.');
  const data = ladderFields(
    withStep(
      {
        attemptsCount: 1,
        nextRevisionAt: i.nextRevisionAt,
        revisionStartedOn: start,
        revisionOutcomes: i.revisionStartedOn ? i.revisionOutcomes : [],
      },
      step,
      done,
    ),
  );
  return { revisionStartedOn: start, ...data };
}

/**
 * The row's state in words (WI-158, UX-6; WI-159): "Due today", "Due since 5 Dec" while a step
 * is due, "Done 30 Oct" once done, "Started" while started; nothing before. Never "overdue".
 */
export function itemStateText(
  i: LadderItem,
  ladder: ItemLadder | null,
  today: string,
  zone: string,
): { text: string; due: boolean } | null {
  if (ladder?.dueStep) {
    const since =
      ladder.steps.find((s) => s.due)?.day ??
      (i.nextRevisionAt ? i.nextRevisionAt.toISOString().slice(0, 10) : today);
    return {
      text: since >= today ? 'Due today' : `Due since ${shortDate(since)}`,
      due: true,
    };
  }
  if (i.status === 'DONE')
    return {
      text: i.completedAt
        ? `Done ${shortDate(dayKey(i.completedAt, zone))}`
        : 'Done',
      due: false,
    };
  if (i.status === 'IN_PROGRESS') return { text: 'Started', due: false };
  return null;
}
