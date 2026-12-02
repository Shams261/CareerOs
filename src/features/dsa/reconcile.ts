// Relative imports only: scripts run this outside Next.js. Pure: no database, no clock.
import {
  LESSONS,
  PATTERNS,
  PROBLEMS,
  leetcodeSlug,
  manifestProblem,
  type Phase,
  type Role,
} from './manifest';

/**
 * Reconciling a workspace (or a bundle) with the Practice manifest (WI-147). Identity is the
 * normalized LeetCode slug, checked against the problem number where the notes carry one. A
 * title that merely looks like a baseline problem is flagged and never applied; two rows with
 * one identity are flagged and never merged. Anything unresolved is a blocker for the cutover.
 */
export type ProblemIn = {
  id: string;
  title: string;
  problemUrl: string;
  notes?: string | null;
  topic: string;
  phase: Phase | null;
  hidden?: boolean;
};
type ProblemMatch =
  /** Slug (and number, when known) match the manifest. */
  | 'verified'
  /** Not a baseline problem: the owner's own, left for the owner to classify. */
  | 'custom'
  /**
   * No verified identity, but the title reads like a baseline problem and the owner has not
   * placed it in a phase yet. Choosing its phase on the problem (the owner's own decision)
   * resolves it; nothing is ever classified from the title.
   */
  | 'title-only'
  /** The slug matches and the stored LeetCode number does not. */
  | 'ambiguous'
  /** Another row of this workspace has the same identity. */
  | 'duplicate';
type ProblemRow = {
  id: string;
  title: string;
  slug: string | null;
  match: ProblemMatch;
  currentPattern: string;
  currentPhase: Phase | null;
  proposedPattern: string | null;
  proposedPhase: Phase | null;
  techniques: readonly string[];
  order: number | null;
  /** What applying the manifest would do to this row. */
  action: 'classify' | 'keep' | 'none';
};

const titleKey = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const noteNumber = (notes: string | null | undefined) => {
  const m = /LeetCode (\d+)/.exec(notes ?? '');
  return m ? Number(m[1]) : null;
};

export function reconcileProblems(problems: ProblemIn[]) {
  const bySlug = new Map<string, ProblemIn[]>();
  for (const p of problems) {
    const slug = leetcodeSlug(p.problemUrl);
    if (slug && manifestProblem(slug))
      bySlug.set(slug, [...(bySlug.get(slug) ?? []), p]);
  }
  const rows: ProblemRow[] = problems.map((p) => {
    const slug = leetcodeSlug(p.problemUrl);
    const entry = manifestProblem(slug);
    const base = {
      id: p.id,
      title: p.title,
      slug,
      currentPattern: p.topic,
      currentPhase: p.phase,
    };
    if (!entry) {
      // A look-alike the owner has placed in a phase is resolved: it is their own problem.
      const looksLike = p.phase
        ? undefined
        : manifestProblem(titleKey(p.title));
      return {
        ...base,
        match: looksLike ? 'title-only' : 'custom',
        proposedPattern: looksLike ? looksLike.p[3] : null,
        proposedPhase: looksLike ? looksLike.p[2] : null,
        techniques: [],
        order: null,
        action: 'none',
      };
    }
    const [, number, phase, pattern, techniques] = entry.p;
    const stored = noteNumber(p.notes);
    const match: ProblemMatch =
      (bySlug.get(slug!)?.length ?? 0) > 1
        ? 'duplicate'
        : stored !== null && stored !== number
          ? 'ambiguous'
          : 'verified';
    return {
      ...base,
      match,
      proposedPattern: pattern,
      proposedPhase: phase,
      techniques,
      order: entry.order,
      // An owner's own choice of phase is kept; only an unclassified, verified row is written.
      action: match !== 'verified' ? 'none' : p.phase ? 'keep' : 'classify',
    };
  });
  const verified = rows.filter((r) => r.match === 'verified');
  const present = new Set(verified.map((r) => r.slug));
  const count = (phase: Phase) =>
    verified.filter((r) => r.proposedPhase === phase).length;
  return {
    rows,
    baseline: {
      expected: PROBLEMS.length,
      matched: verified.length,
      ESSENTIALS: count('ESSENTIALS'),
      VARIATIONS: count('VARIATIONS'),
      ADVANCED: count('ADVANCED'),
      /** Baseline problems this workspace does not hold (deleted, or never imported). */
      missing: PROBLEMS.filter((p) => !present.has(p[0])).map((p) => p[0]),
    },
    custom: rows.filter((r) => r.match === 'custom').length,
    flagged: rows.filter((r) =>
      ['title-only', 'ambiguous', 'duplicate'].includes(r.match),
    ),
    patternChanges: verified.filter(
      (r) => r.proposedPattern !== r.currentPattern,
    ).length,
  };
}

export type ItemIn = {
  id: string;
  slug: string | null;
  title: string;
  section: string;
  kind: 'CONCEPT' | 'QUESTION';
  /** The linked problem's id (a workspace) or its URL (a bundle). */
  problem: string | null;
  topic: string | null;
  role: Role | null;
};
type ItemRow = {
  id: string;
  slug: string | null;
  title: string;
  section: string;
  role: Role | null;
  /** "problem:<id or url>", "pattern:<DsaTopic name>", or null when unknown. */
  destination: string | null;
  source: 'manifest' | 'question' | 'owner-added' | 'unknown';
};

/** A legacy section's pattern, for items the owner added (which have no import slug). */
const SECTION_TOPIC = new Map<string, string>([
  ...PATTERNS.map((p) => [p.topic, p.topic] as const),
  ['How to use this roadmap', 'Foundations'],
  ['JavaScript toolkit', 'Foundations'],
  ['Practical coding for product companies', 'Practical Coding'],
  ['Code review and bug squash drills', 'Code Review & Bug Squash'],
]);

/** Every item of the DSA roadmap with its role and destination; `unknown` ones block the cutover. */
export function reconcileItems(items: ItemIn[]) {
  const rows: ItemRow[] = items.map((i) => {
    const base = { id: i.id, slug: i.slug, title: i.title, section: i.section };
    if (i.problem)
      return {
        ...base,
        role: 'QUESTION',
        destination: `problem:${i.problem}`,
        source: 'question',
      };
    const known = i.slug ? LESSONS.get(i.slug) : undefined;
    if (known)
      return {
        ...base,
        role: known.role,
        destination: `pattern:${known.topic}`,
        source: 'manifest',
      };
    // The owner's own item: its pattern link if it has one, else its section's pattern.
    const topic = i.topic ?? SECTION_TOPIC.get(i.section) ?? null;
    if (!i.slug && topic)
      return {
        ...base,
        role: i.kind === 'QUESTION' ? 'EXERCISE' : 'CONCEPT',
        destination: `pattern:${topic}`,
        source: 'owner-added',
      };
    return { ...base, role: null, destination: null, source: 'unknown' };
  });
  const roles: Record<string, number> = {};
  for (const r of rows) if (r.role) roles[r.role] = (roles[r.role] ?? 0) + 1;
  return { rows, roles, unknown: rows.filter((r) => r.source === 'unknown') };
}

/** What stops the cutover; empty when the workspace is ready. */
export function blockers(
  problems: ReturnType<typeof reconcileProblems>,
  items: ReturnType<typeof reconcileItems> | null,
) {
  const out: string[] = [];
  for (const r of problems.flagged)
    out.push(`Problem "${r.title}" (${r.id}) is ${r.match}: resolve by hand.`);
  if (items)
    for (const r of items.unknown)
      out.push(
        `Roadmap item "${r.title}" (${r.id}, section "${r.section}") has no destination.`,
      );
  return out;
}
