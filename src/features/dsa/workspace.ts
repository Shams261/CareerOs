import { PHASES, patternLabel, patternMeta, type Phase } from './manifest';
import type { StatusFilter } from './words';
import { ladderState, revisionIsDue } from './domain';
import { revisable } from '@/features/roadmap/domain';

/**
 * The Practice workspace as one view model (WI-147). Pure: the page's loader gives it the
 * owner's problems and the DSA curriculum's lessons, and it answers with the phases' counts,
 * the pattern groups of the chosen view and what is due today. A filter narrows the rows it
 * lists and never a count: progress is always counted over every active, classified problem of
 * a phase. A problem is solved once it has any attempt (ADR-038, WI-155).
 */
export type View = 'essentials' | 'variations' | 'advanced' | 'all';
const VIEW_PHASE: Record<Exclude<View, 'all'>, Phase> = {
  essentials: 'ESSENTIALS',
  variations: 'VARIATIONS',
  advanced: 'ADVANCED',
};
const viewOf = (phase: Phase): View =>
  phase.toLowerCase() as Exclude<View, 'all'>;

/**
 * Reference readings and the orientation guide are read once (WI-152, ADR-038): marking one
 * done never brings it back for revision, and one is never Next. Explanations, concepts,
 * exercises and drills do come back. The roadmap reads the same rule.
 */
export const recalls = revisable;

export const LEVELS = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Level = (typeof LEVELS)[number];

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
  /** The ladder's first day (WI-094): the first solve's. */
  revisionStartedOn?: Date | null;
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
// One rule for due (ADR-038): a ladder step whose day is today or gone and that the owner has
// not completed. An older revision date without a ladder stays due until it is done.
const problemDue = (p: WorkProblem, day: string) => revisionIsDue(p, day);
/** Solved (ADR-038, WI-155): any attempt, whatever its answer. */
const isSolved = (p: { attemptsCount: number }) => p.attemptsCount > 0;
const lessonDue = (l: WorkLesson, day: string) =>
  recalls(l.role) &&
  l.status === 'DONE' &&
  !!l.nextRevisionAt &&
  label(l.nextRevisionAt) <= day;

/** The phase a pattern's own lessons are shown in. */
const lessonPhase = (topicName: string): Phase =>
  patternMeta(topicName)?.lessons ?? 'ESSENTIALS';
const LEVEL_ORDER: Record<string, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };
/** Problems in curriculum order: the manifest's order, then Easy → Hard, then title. */
const inCurriculumOrder = <P extends WorkProblem>(rows: P[]) =>
  [...rows].sort(
    (a, b) =>
      (a.curriculumOrder ?? 1e9) - (b.curriculumOrder ?? 1e9) ||
      (LEVEL_ORDER[a.difficulty] ?? 3) - (LEVEL_ORDER[b.difficulty] ?? 3) ||
      a.title.localeCompare(b.title),
  );
/** Topics in the taxonomy's order, then the owner's own in theirs. */
const inPatternOrder = <T extends WorkTopic>(topics: T[]) => {
  const rank = (t: WorkTopic) => patternMeta(t.name)?.order ?? 1000;
  return topics
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({ t }) => t);
};

/**
 * The owner's Mark done names a pattern in a phase (WI-168): one key per pattern and phase. A
 * workspace without phases keeps its marks under Essentials. A bare topic id in the set is a
 * mark in every phase (how a caller says "the whole pattern").
 */
export const markKey = (topicId: string, phase: Phase | null) =>
  `${topicId}:${phase ?? 'ESSENTIALS'}`;
/** Whether the owner marked the pattern done in that phase (WI-168). */
export const isMarked = (
  completed: ReadonlySet<string>,
  topicId: string,
  phase: Phase | null,
) => completed.has(topicId) || completed.has(markKey(topicId, phase));

/** What the current study names next, with its pattern and one line of why. */
export type NextStep = {
  kind: 'problem' | 'lesson';
  id: string;
  title: string;
  topic: WorkTopic;
  /** "Next untried in Arrays & Hashing", "Next lesson in Foundations". */
  reason: string;
};

/** What the owner is studying now (WI-155, ADR-038): Practice's banner and its Next. */
export type CurrentStudy = {
  topic: WorkTopic;
  label: string;
  /** The phase its next item is in (null for problems not in a phase). */
  phase: Phase | null;
  /** `lessons`: a pattern of lessons alone (Foundations), counted as lessons done. */
  kind: 'problems' | 'lessons';
  /** Problems solved of the pattern's problems in that phase, or lessons done of its lessons. */
  done: number;
  total: number;
  /** The owner pressed Start on it (`User.currentDsaTopicId`, `currentDsaPhase`). */
  chosen: boolean;
  /** The first problem with no attempt, or the first lesson not done that is not a reading. */
  next: NextStep | null;
  /**
   * When nothing is left in it (or it is marked done): the pattern to offer next, in the phase
   * the walk finds it in (WI-168).
   */
  then: { topic: WorkTopic; label: string; phase: Phase | null } | null;
  /**
   * The owner marked the pattern done in this phase (WI-167, WI-168): the banner says so
   * instead of "Nothing left", which would be false while the phase still has problems.
   */
  marked: boolean;
};

/**
 * The current study (WI-155, ADR-038). Pure; the one rule for Practice's banner, Home's and
 * Rumi's next item and the Goal page's suggestion.
 *
 * - The current pattern is the one the owner pressed Start on (`currentTopicId`), in the phase
 *   they pressed it in (`currentPhase`, WI-168). Without a phase, or in a phase where the
 *   pattern has nothing, it is the phase where the pattern is worked: its first phase not
 *   marked done with something left.
 * - Else the first pattern in curriculum order that is not marked done in a phase and has
 *   something left there, walking the phases in order (every pattern's Essentials before
 *   Variations). A new person gets Foundations.
 * - Next in it is the first problem of the phase in curriculum order with no attempt; for a
 *   pattern of lessons alone, the first lesson not done that is not a reading.
 * - A chosen pattern with nothing left, or marked done, in its phase offers the next pattern
 *   and phase by the same walk (`then`).
 * - `skip` leaves a pattern out, as if it were complete (Rumi's "a different pattern").
 */
export function currentStudy<
  P extends WorkProblem,
  L extends WorkLesson,
>(input: {
  problems: P[];
  topics: WorkTopic[];
  lessons: L[];
  currentTopicId: string | null;
  /** The phase the owner pressed Start in (WI-168); null or absent: where it is worked. */
  currentPhase?: Phase | null;
  /** The patterns the owner marked done, by `markKey` (or a bare topic id: every phase). */
  completed?: ReadonlySet<string>;
  skip?: string | null;
}): CurrentStudy | null {
  const { problems, lessons } = input;
  const completed = input.completed ?? new Set<string>();
  const phased = problems.some((p) => p.phase) || lessons.length > 0;
  const phases: (Phase | null)[] = phased ? [...PHASES, null] : [null];
  const used = new Set([
    ...problems.map((p) => p.topicId),
    ...lessons.flatMap((l) => (l.topicId ? [l.topicId] : [])),
  ]);
  const order = inPatternOrder(input.topics).filter(
    (t) => used.has(t.id) && t.id !== input.skip,
  );
  const lessonsOnly = (t: WorkTopic) =>
    !problems.some((p) => p.topicId === t.id);
  const lessonsOf = (t: WorkTopic) =>
    lessons
      .filter((l) => l.topicId === t.id)
      .sort((a, b) => a.ordering - b.ordering);
  const inPhase = (t: WorkTopic, ph: Phase | null) =>
    problems.filter((p) => p.topicId === t.id && (p.phase ?? null) === ph);
  const marked = (t: WorkTopic, ph: Phase | null) =>
    isMarked(completed, t.id, ph);
  /** The pattern is shown in that phase: its problems there, or its lessons' phase. */
  const shownIn = (t: WorkTopic, ph: Phase | null) =>
    lessonsOnly(t)
      ? ph === (phased ? lessonPhase(t.name) : null)
      : inPhase(t, ph).length > 0;
  const left = (t: WorkTopic, ph: Phase | null): NextStep | null => {
    const name = patternLabel(t.name);
    if (lessonsOnly(t)) {
      if (ph !== (phased ? lessonPhase(t.name) : null)) return null;
      const l = lessonsOf(t).find(
        (x) => x.status !== 'DONE' && recalls(x.role),
      );
      return l
        ? {
            kind: 'lesson',
            id: l.id,
            title: l.title,
            topic: t,
            reason: `Next lesson in ${name}`,
          }
        : null;
    }
    const p = inCurriculumOrder(inPhase(t, ph)).find((x) => !isSolved(x));
    return p
      ? {
          kind: 'problem',
          id: p.id,
          title: p.title,
          topic: t,
          reason: `Next untried in ${name}`,
        }
      : null;
  };
  const study = (
    t: WorkTopic,
    ph: Phase | null,
    next: NextStep | null,
    chosen: boolean,
    then: CurrentStudy['then'] = null,
  ): CurrentStudy => {
    const only = lessonsOnly(t);
    const own = only ? lessonsOf(t) : inPhase(t, ph);
    const phase = only ? (phased ? lessonPhase(t.name) : null) : ph;
    return {
      topic: t,
      label: patternLabel(t.name),
      phase,
      kind: only ? 'lessons' : 'problems',
      done: only
        ? lessonsOf(t).filter((l) => l.status === 'DONE').length
        : (own as P[]).filter(isSolved).length,
      total: own.length,
      chosen,
      next,
      then,
      marked: marked(t, phase),
    };
  };
  // The default walk: phases in order, every pattern of a phase before the next phase; a
  // pattern marked done in a phase is passed over in that phase only (WI-168).
  const walk = (except: string | null) => {
    for (const ph of phases)
      for (const t of order) {
        if (t.id === except || marked(t, ph)) continue;
        const next = left(t, ph);
        if (next) return { t, ph, next };
      }
    return null;
  };
  const offer = (except: string | null): CurrentStudy['then'] => {
    const then = walk(except);
    return then
      ? { topic: then.t, label: patternLabel(then.t.name), phase: then.ph }
      : null;
  };
  const chosen = order.find((t) => t.id === input.currentTopicId);
  if (chosen) {
    // The phase the owner pressed Start in (WI-168), while the pattern is shown there.
    const asked = input.currentPhase ?? null;
    if (asked && phased && shownIn(chosen, asked)) {
      const next = marked(chosen, asked) ? null : left(chosen, asked);
      return study(chosen, asked, next, true, next ? null : offer(null));
    }
    for (const ph of phases) {
      if (marked(chosen, ph)) continue;
      const next = left(chosen, ph);
      if (next) return study(chosen, ph, next, true);
    }
    // Nothing left in it: its first phase with problems, and the next pattern on offer.
    const ph =
      phases.find((x) => inPhase(chosen, x).length) ?? phases[0] ?? null;
    return study(chosen, ph, null, true, offer(chosen.id));
  }
  const found = walk(null);
  return found ? study(found.t, found.ph, found.next, false) : null;
}

/**
 * The next lesson or problem (ADR-038): the current study's, or, when nothing is left in it,
 * the first of the pattern it offers next. The one rule for Home's, Rumi's and the Goal page's
 * next item.
 */
export function curriculumNext<P extends WorkProblem, L extends WorkLesson>(
  input: Parameters<typeof currentStudy<P, L>>[0],
): NextStep | null {
  const study = currentStudy(input);
  if (!study) return null;
  if (study.next || !study.then) return study.next;
  return (
    currentStudy({
      ...input,
      currentTopicId: study.then.topic.id,
      currentPhase: study.then.phase,
    })?.next ?? null
  );
}

type DueProblem = Parameters<typeof revisionIsDue>[0] & {
  id: string;
  confidence: 'RED' | 'YELLOW' | 'GREEN';
};
const CONF_RANK = { RED: 0, YELLOW: 1, GREEN: 2 } as const;
/** The day the problem's first due step fell on (or its older revision date). */
const dueSince = (p: DueProblem, day: string) => {
  if (!p.revisionStartedOn) return label(p.nextRevisionAt!);
  const l = ladderState({ ...p, revisionStartedOn: p.revisionStartedOn }, day);
  return l.steps.find((s) => s.due)?.day ?? day;
};
/**
 * What is due for revision, in the order it is offered (ADR-038): the one rule Practice, the
 * bell and the reminder read. Problems: those whose day has gone before today's, each the
 * shakiest first, then the longest waiting. Lessons: oldest first; a reading never comes due.
 */
export function dueQueue<
  P extends DueProblem,
  L extends WorkLesson = WorkLesson,
>(input: { problems: P[]; lessons?: L[] }, day: string) {
  return {
    problems: input.problems
      .filter((p) => revisionIsDue(p, day))
      .map((p) => ({ p, since: dueSince(p, day) }))
      .sort(
        (a, b) =>
          Number(b.since < day) - Number(a.since < day) ||
          CONF_RANK[a.p.confidence] - CONF_RANK[b.p.confidence] ||
          a.since.localeCompare(b.since) ||
          a.p.id.localeCompare(b.p.id),
      )
      .map(({ p }) => p),
    lessons: (input.lessons ?? [])
      .filter((l) => lessonDue(l, day))
      .sort(
        (a, b) =>
          +a.nextRevisionAt! - +b.nextRevisionAt! || a.id.localeCompare(b.id),
      ),
  };
}

export type PhaseCount = {
  /** Active, classified problems of the phase: the denominator, whatever the filters. */
  total: number;
  /** Problems with at least one attempt (ADR-038, WI-155). */
  solved: number;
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
  day: string;
  view: View;
  q?: string;
  /** `all`: the search runs over the whole bank, whatever phase is open. */
  scope?: 'phase' | 'all';
  status?: StatusFilter;
  level?: Level | '';
}) {
  const { problems, lessons, day, view } = input;
  const q = (input.q ?? '').trim().toLowerCase();
  const status = input.status ?? '';
  const level = input.level ?? '';
  const filtering = !!(q || status || level);
  const whole = view === 'all' || (!!q && input.scope === 'all');
  const phase = view === 'all' ? null : VIEW_PHASE[view];
  const phased = problems.some((p) => p.phase) || lessons.length > 0;

  // Topics in the taxonomy's order, then the owner's own in theirs.
  const topics = inPatternOrder(input.topics);
  const topicByName = new Map(topics.map((t) => [t.name, t]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  const inOrder = (rows: P[]) => inCurriculumOrder(rows);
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
      solved: mine.filter(isSolved).length,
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
    solved: problems.filter(isSolved).length,
    unclassified: problems.filter((p) => !p.phase).length,
    lessons: lessons.length,
    lessonsDone: lessons.filter((l) => l.status === 'DONE').length,
  };

  const matches = (p: P) =>
    (!level || p.difficulty === level) &&
    (status === '' ||
      (status === 'unattempted' && !isSolved(p)) ||
      (status === 'solved' && isSolved(p)) ||
      (status === 'due' && problemDue(p, day))) &&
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
        solved: pool.filter(isSolved).length,
        due:
          pool.filter((p) => problemDue(p, day)).length +
          (here ? own.filter((l) => lessonDue(l, day)).length : 0),
      };
    })
    // Empty sections are hidden: nothing to learn and nothing to practise in this view.
    .filter((g) => g.rows.length > 0 || g.learn.length > 0);

  // What is due (ADR-038) never depends on the open view or a filter.
  const due = dueQueue({ problems, lessons }, day);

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
    due,
    shown: groups.reduce((n, g) => n + g.rows.length, 0) + needs.length,
    listed: problems.filter(listed).length,
  };
}
