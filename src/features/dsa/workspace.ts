import {
  PHASES,
  PHASE_LABEL,
  patternLabel,
  patternMeta,
  type Phase,
} from './manifest';
import type { StatusFilter } from './words';

/**
 * The Practice workspace as one view model (WI-147). Pure: the page's loader gives it the
 * owner's problems, the DSA curriculum's lessons and the ids solved independently, and it
 * answers with the phases' counts, the pattern groups of the chosen view, the one next action
 * and what is due today. A filter narrows the rows it lists and never a count: progress is
 * always counted over every active, classified problem of a phase.
 */
export const VIEWS = ['essentials', 'variations', 'advanced', 'all'] as const;
export type View = (typeof VIEWS)[number];
const VIEW_PHASE: Record<Exclude<View, 'all'>, Phase> = {
  essentials: 'ESSENTIALS',
  variations: 'VARIATIONS',
  advanced: 'ADVANCED',
};
const viewOf = (phase: Phase): View =>
  phase.toLowerCase() as Exclude<View, 'all'>;
export const VIEW_LABEL: Record<View, string> = {
  essentials: PHASE_LABEL.ESSENTIALS,
  variations: PHASE_LABEL.VARIATIONS,
  advanced: PHASE_LABEL.ADVANCED,
  all: 'All problems',
};
export const PHASE_COOKIE = 'silsila-practice-phase';
const isView = (v: string | undefined): v is View =>
  !!v && (VIEWS as readonly string[]).includes(v);

/**
 * The view to show: the URL's phase when it names one, else the one this browser remembers,
 * else Essentials. A workspace with nothing classified has no phases and shows every problem.
 */
export function chooseView(
  asked: string | undefined,
  remembered: string | undefined,
  phased: boolean,
): View {
  if (!phased) return 'all';
  if (isView(asked)) return asked;
  if (isView(remembered)) return remembered;
  return 'essentials';
}

export const LEVELS = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Level = (typeof LEVELS)[number];
const LEVEL_RANK: Record<string, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };

export type WorkProblem = {
  id: string;
  title: string;
  topicId: string;
  difficulty: Level;
  phase: Phase | null;
  curriculumOrder: number | null;
  confidence: 'RED' | 'YELLOW' | 'GREEN';
  attemptsCount: number;
  nextRevisionAt: Date | null;
  revisionOutcomes: string[];
};
export type WorkLesson = {
  id: string;
  title: string;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
  role: string;
  topicId: string | null;
  /** Its place among the pattern's lessons: the manifest's order, then the roadmap's. */
  ordering: number;
  estimateMinutes: number | null;
  nextRevisionAt: Date | null;
};
export type WorkTopic = { id: string; name: string };

const label = (d: Date) => d.toISOString().slice(0, 10);
const problemDue = (p: WorkProblem, day: string) =>
  p.attemptsCount > 0 && !!p.nextRevisionAt && label(p.nextRevisionAt) <= day;
const lessonDue = (l: WorkLesson, day: string) =>
  l.status === 'DONE' && !!l.nextRevisionAt && label(l.nextRevisionAt) <= day;

/** The phase a pattern's own lessons are shown in. */
const lessonPhase = (topicName: string): Phase =>
  patternMeta(topicName)?.lessons ?? 'ESSENTIALS';

export type PhaseCount = {
  /** Active, classified problems of the phase: the denominator, whatever the filters. */
  total: number;
  /** Distinct problems with at least one attempt solved on the owner's own. */
  solved: number;
  attempted: number;
  /** Attempted and Solid now. */
  solid: number;
  lessons: number;
  lessonsDone: number;
};

export function practiceWorkspace<
  P extends WorkProblem,
  L extends WorkLesson,
>(input: {
  problems: P[];
  topics: WorkTopic[];
  lessons: L[];
  /** Ids of the problems with at least one attempt solved independently. */
  solved: ReadonlySet<string>;
  currentTopicId: string | null;
  day: string;
  view: View;
  q?: string;
  /** `all`: the search runs over the whole bank, whatever phase is open. */
  scope?: 'phase' | 'all';
  status?: StatusFilter;
  level?: Level | '';
}) {
  const { problems, lessons, solved, day, view } = input;
  const q = (input.q ?? '').trim().toLowerCase();
  const status = input.status ?? '';
  const level = input.level ?? '';
  const filtering = !!(q || status || level);
  const whole = view === 'all' || (!!q && input.scope === 'all');
  const phase = view === 'all' ? null : VIEW_PHASE[view];
  const phased = problems.some((p) => p.phase) || lessons.length > 0;

  // Topics in the taxonomy's order, then the owner's own in theirs.
  const rank = (t: WorkTopic) => patternMeta(t.name)?.order ?? 1000;
  const topics = input.topics
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({ t }) => t);
  const topicByName = new Map(topics.map((t) => [t.name, t]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  const inOrder = (rows: P[]) =>
    [...rows].sort(
      (a, b) =>
        (a.curriculumOrder ?? 1e9) - (b.curriculumOrder ?? 1e9) ||
        (LEVEL_RANK[a.difficulty] ?? 3) - (LEVEL_RANK[b.difficulty] ?? 3) ||
        a.title.localeCompare(b.title),
    );
  const lessonsOf = (topicId: string) =>
    lessons
      .filter((l) => l.topicId === topicId)
      .sort((a, b) => a.ordering - b.ordering);

  const count = (ph: Phase): PhaseCount => {
    const mine = problems.filter((p) => p.phase === ph);
    const ls = lessons.filter((l) => {
      const t = l.topicId ? topicById.get(l.topicId) : null;
      return (t ? lessonPhase(t.name) : 'ESSENTIALS') === ph;
    });
    return {
      total: mine.length,
      solved: mine.filter((p) => solved.has(p.id)).length,
      attempted: mine.filter((p) => p.attemptsCount > 0).length,
      solid: mine.filter((p) => p.attemptsCount > 0 && p.confidence === 'GREEN')
        .length,
      lessons: ls.length,
      lessonsDone: ls.filter((l) => l.status === 'DONE').length,
    };
  };
  const phases = Object.fromEntries(PHASES.map((p) => [p, count(p)])) as Record<
    Phase,
    PhaseCount
  >;
  const totals = {
    problems: problems.length,
    solved: problems.filter((p) => solved.has(p.id)).length,
    attempted: problems.filter((p) => p.attemptsCount > 0).length,
    solid: problems.filter(
      (p) => p.attemptsCount > 0 && p.confidence === 'GREEN',
    ).length,
    unclassified: problems.filter((p) => !p.phase).length,
    lessons: lessons.length,
    lessonsDone: lessons.filter((l) => l.status === 'DONE').length,
  };

  const matches = (p: P) =>
    (!level || p.difficulty === level) &&
    (status === '' ||
      (status === 'unattempted' && !p.attemptsCount) ||
      (status === 'due' && problemDue(p, day)) ||
      (status === 'missed' && p.revisionOutcomes.includes('missed')) ||
      (['RED', 'YELLOW', 'GREEN'].includes(status) &&
        p.attemptsCount > 0 &&
        p.confidence === status)) &&
    (!q || p.title.toLowerCase().includes(q));
  // What the view lists before filters: one phase, or the whole bank.
  const listed = (p: P) => (whole ? true : p.phase === phase);
  const unclassified = phased && whole ? problems.filter((p) => !p.phase) : [];

  const groups = topics
    .map((t) => {
      const meta = patternMeta(t.name);
      const pool = problems.filter(
        (p) =>
          p.topicId === t.id && listed(p) && (!phased || !whole || p.phase),
      );
      const rows = inOrder(pool.filter(matches));
      const own = lessonsOf(t.id);
      // A pattern's lessons show in their own phase; everywhere in the whole-bank view.
      const here = whole || lessonPhase(t.name) === phase;
      const learn =
        here && !status && !level
          ? own.filter((l) => !q || l.title.toLowerCase().includes(q))
          : [];
      // Elsewhere, and for a pattern that leans on another's lessons, a link back to them.
      const source = own.length
        ? t
        : meta?.fundamentals
          ? (topicByName.get(meta.fundamentals) ?? null)
          : null;
      const sourceLessons = source ? lessonsOf(source.id) : [];
      const fundamentals =
        !learn.length && source && sourceLessons.length && pool.length
          ? {
              topicId: source.id,
              label: patternLabel(source.name),
              view: viewOf(lessonPhase(source.name)),
              done: sourceLessons.filter((l) => l.status === 'DONE').length,
              total: sourceLessons.length,
            }
          : null;
      return {
        topic: t,
        label: patternLabel(t.name),
        about: meta?.about ?? null,
        prerequisites: (meta?.prerequisites ?? []).map((name) => ({
          label: patternLabel(name),
          topicId: topicByName.get(name)?.id ?? null,
        })),
        learn,
        fundamentals,
        rows,
        /** The pattern's problems in this view before filters. */
        total: pool.length,
        solved: pool.filter((p) => solved.has(p.id)).length,
        attempted: pool.filter((p) => p.attemptsCount > 0).length,
        due:
          pool.filter((p) => problemDue(p, day)).length +
          (here ? own.filter((l) => lessonDue(l, day)).length : 0),
      };
    })
    // Empty sections are hidden: nothing to learn and nothing to practise in this view.
    .filter((g) => g.rows.length > 0 || g.learn.length > 0);

  // The one next action: in the working pattern, the next lesson not done, then the next
  // problem not tried, in curriculum order. The working pattern is the current topic while
  // it has something left, else the first pattern in order that does.
  const nextIn = (ph: Phase | null) => {
    const left = (t: WorkTopic) => {
      const l =
        ph === null || lessonPhase(t.name) === ph
          ? lessonsOf(t.id).find((x) => x.status !== 'DONE')
          : undefined;
      if (l)
        return { kind: 'lesson' as const, id: l.id, title: l.title, topic: t };
      const p = inOrder(
        problems.filter(
          (x) =>
            x.topicId === t.id &&
            !x.attemptsCount &&
            (ph === null ? true : x.phase === ph),
        ),
      )[0];
      return p
        ? { kind: 'problem' as const, id: p.id, title: p.title, topic: t }
        : null;
    };
    const current = input.currentTopicId
      ? topicById.get(input.currentTopicId)
      : undefined;
    for (const t of [...(current ? [current] : []), ...topics]) {
      const found = left(t);
      if (found) return found;
    }
    return null;
  };
  let next = nextIn(phased ? phase : null);
  if (!next && phased && view === 'all')
    next = PHASES.map((p) => nextIn(p)).find(Boolean) ?? null;

  // Due today, across every phase: it never depends on the open view or a filter.
  const confRank = { RED: 0, YELLOW: 1, GREEN: 2 };
  const due = {
    problems: problems
      .filter((p) => problemDue(p, day))
      .sort(
        (a, b) =>
          confRank[a.confidence] - confRank[b.confidence] ||
          +a.nextRevisionAt! - +b.nextRevisionAt! ||
          a.id.localeCompare(b.id),
      ),
    lessons: lessons
      .filter((l) => lessonDue(l, day))
      .sort(
        (a, b) =>
          +a.nextRevisionAt! - +b.nextRevisionAt! || a.id.localeCompare(b.id),
      ),
  };

  const needs = inOrder(unclassified.filter(matches));
  return {
    phased,
    view,
    phase,
    whole,
    filtering,
    phases,
    totals,
    groups,
    /** Unclassified problems, listed only in the whole-bank view. */
    needsClassification: needs,
    next,
    due,
    shown: groups.reduce((n, g) => n + g.rows.length, 0) + needs.length,
    listed: problems.filter(listed).length,
  };
}
