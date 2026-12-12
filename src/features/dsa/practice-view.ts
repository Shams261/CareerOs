import { PHASES, PHASE_LABEL, type Phase } from './manifest';
import { ladderState, revisionWord, type LadderProblem } from './domain';

/**
 * Practice's page as a view model (WI-155). Pure: the page gives it the workspace of the open
 * phase and the owner's marks, and it answers with the three phase sections, the patterns of
 * the open one and the pattern the owner opened. Nothing here reads, writes or decides what
 * comes next; the current study does.
 */

/** The address word of each phase (`?phase=`), and `none` when every section is closed. */
export const PHASE_WORD: Record<Phase, string> = {
  ESSENTIALS: 'essentials',
  VARIATIONS: 'variations',
  ADVANCED: 'advanced',
};
const BY_WORD = new Map(PHASES.map((p) => [PHASE_WORD[p], p]));

/**
 * The phase section that is open: the one the address names, none when it says `none`, else
 * the phase of the current study, else Essentials. The old fourth tab (`all`) opens the current
 * phase too: searching every phase is Find a problem.
 */
export function openPhase(
  asked: string | undefined,
  current: Phase | null,
): Phase | null {
  if (asked === 'none') return null;
  return BY_WORD.get(asked ?? '') ?? current ?? 'ESSENTIALS';
}

const LEVEL = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' } as const;

/** One problem in the grid: name, difficulty, Solved, its revision state, the way out. */
export type ProblemRowView = {
  id: string;
  title: string;
  level: 'Easy' | 'Medium' | 'Hard';
  /** Any attempt (ADR-038, WI-155). */
  solved: boolean;
  /** The next revision not completed, "R1 · Wed 9 Dec" (due or next), "All revised", or null. */
  revision: ReturnType<typeof revisionWord>;
  url: string | null;
  /** Where the link goes ("LeetCode"). */
  platform: string;
};
export function problemRow(
  p: LadderProblem & {
    id: string;
    title: string;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    platform: string;
  },
  day: string,
  url: string | null,
): ProblemRowView {
  return {
    id: p.id,
    title: p.title,
    level: LEVEL[p.difficulty],
    solved: p.attemptsCount > 0,
    revision: revisionWord(ladderState(p, day)),
    url,
    platform: p.platform.trim() || 'the web',
  };
}

type InGroup<R> = {
  topic: { id: string; name: string };
  label: string;
  rows: R[];
  learn: { id: string; title: string; status: string }[];
  total: number;
  solved: number;
  due: number;
  /** A real pattern the owner can Start and mark complete; false for problems not in a phase. */
  workable?: boolean;
};

export type PatternView = {
  id: string;
  name: string;
  /** `lessons`: a pattern of lessons alone (Foundations), counted as lessons done. */
  kind: 'problems' | 'lessons';
  /** Solved problems, or lessons done. */
  done: number;
  total: number;
  due: number;
  lessons: { id: string; title: string; done: boolean; href: string }[];
  rows: ProblemRowView[];
  /** The current study's pattern in the phase the banner shows: its name is bold. */
  current: boolean;
  /** Marked done by the owner: "Done ✓", quieter, Not done to undo. */
  complete: boolean;
  /** A real pattern (not the problems outside a phase): Start and Mark done can apply to it. */
  workable: boolean;
  /**
   * This row is the phase the pattern is worked in (WI-167, T1-8): Start and Mark done are
   * offered here only, so Start lands on the row pressed. A pattern is one topic across the
   * phases and the owner's marks name the topic, so a second row of it has no buttons of its own.
   */
  here: boolean;
};

export function practiceView<R>(input: {
  phases: Record<Phase, { total: number; solved: number }>;
  open: Phase | null;
  /** The open phase's pattern groups, as the workspace lists them. */
  groups: InGroup<R>[];
  /** The current study's pattern, when there is one. */
  currentTopicId: string | null;
  /**
   * The current study's phase (WI-167, T1-8): only its row of the pattern reads as current.
   * Absent, every row of the pattern does.
   */
  currentPhase?: Phase | null;
  /**
   * The phase each pattern is worked in (`patternPhases`): Start and Mark done only on that
   * row. Absent, every row offers them.
   */
  homes?: ReadonlyMap<string, Phase | null | undefined>;
  /** The patterns the owner marked complete. */
  completed: ReadonlySet<string>;
  /** A problem as the grid shows it. */
  rowOf: (p: R) => ProblemRowView;
  /** The pattern the owner opened (`?p=`); none opens by itself. */
  asked?: string | null;
}) {
  const phases = PHASES.map((phase) => ({
    phase,
    word: PHASE_WORD[phase],
    label: PHASE_LABEL[phase],
    solved: input.phases[phase].solved,
    total: input.phases[phase].total,
    open: phase === input.open,
    // Pressing the open section closes it; any other opens it (one at a time).
    href: `/dsa?phase=${phase === input.open ? 'none' : PHASE_WORD[phase]}`,
  }));
  const patterns: PatternView[] = input.groups.map((g) => {
    const lessons = g.learn.map((l) => ({
      id: l.id,
      title: l.title,
      done: l.status === 'DONE',
      href: `/dsa/learn/${l.id}`,
    }));
    const kind = g.total === 0 && lessons.length ? 'lessons' : 'problems';
    return {
      id: g.topic.id,
      name: g.label,
      kind,
      done:
        kind === 'lessons' ? lessons.filter((l) => l.done).length : g.solved,
      total: kind === 'lessons' ? lessons.length : g.total,
      due: g.due,
      // A pattern with problems shows only its problems (WI-155); its lessons stay on their pages.
      lessons: kind === 'lessons' ? lessons : [],
      rows: g.rows.map(input.rowOf),
      current:
        g.topic.id === input.currentTopicId &&
        (input.currentPhase === undefined || input.currentPhase === input.open),
      complete: input.completed.has(g.topic.id),
      workable: g.workable ?? true,
      here: !input.homes || input.homes.get(g.topic.id) === input.open,
    };
  });
  // Only the pattern the owner opened is open; none opens by itself.
  const openPattern = patterns.find((p) => p.id === input.asked)?.id ?? null;
  return { phases, patterns, openPattern };
}
