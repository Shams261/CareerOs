import { z } from 'zod';
import { dateInput } from '@/features/schedule/domain';
import { shiftDay } from '@/lib/day';
import { weekdayDate } from '@/lib/time';
import { revises, type RevisingRoadmap } from './ladder';
import { itemHref } from '@/lib/item-href';
import { isWebUrl } from './web-link';
export { practiceStatus } from './follow';
export {
  DEFAULT_PROMPT_TEMPLATE,
  DEFAULT_SCENARIOS,
  referenceLines,
  renderPrompt,
  type Reference,
  type Scenario,
} from './prompt';
import type { Reference, Scenario } from './prompt';

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const goalInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  description: text(1000),
  targetDate: z
    .union([z.literal(''), dateInput])
    .optional()
    .transform((v) => v || null),
  /** The role this goal aims at (WI-060); empty means none. */
  targetRole: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  status: z
    .enum(['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'])
    .default('ACTIVE'),
  priority: z.coerce.number().int().min(1).max(3).default(2),
});

const scenarioSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  intro: z.string().min(1).max(4000),
});
const referenceSchema = z.object({
  label: z.string().min(1).max(200),
  // The item form's rule everywhere (WI-167, SEC-6): an http or https address only.
  url: z
    .string()
    .min(1)
    .max(2000)
    .refine(isWebUrl, 'Use an http or https address'),
  kind: z.string().max(80).optional(),
});
/**
 * An item's link and references as a stored payload carries them (WI-167, SEC-6): for a
 * restore (an Undo) to hold them to the form's rule, an http or https address.
 */
export const itemUrlInput = z
  .string()
  .max(2000)
  .refine(isWebUrl, 'Use an http or https address');
export const itemReferencesInput = z.array(referenceSchema).max(200);

/** Scenarios as the roadmap form edits them: `id | Name | intro`, one per line. */
export function parseScenarioLines(text: string): Scenario[] {
  const out: Scenario[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [id, name, ...rest] = line.split('|').map((p) => p.trim());
    if (!id || !name || !rest.length)
      throw new Error(
        `Scenario line needs "id | Name | instruction": ${line.slice(0, 60)}`,
      );
    out.push(
      scenarioSchema.parse({
        id: id.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name,
        intro: rest.join(' | '),
      }),
    );
  }
  return out;
}
export const scenarioLines = (scenarios: Scenario[] | null | undefined) =>
  (scenarios ?? []).map((s) => `${s.id} | ${s.name} | ${s.intro}`).join('\n');

/** References as the item form edits them: `Label | https://url`, one per line. */
export function parseReferenceLines(text: string): Reference[] {
  const out: Reference[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [label, url, kind] = line.split('|').map((p) => p.trim());
    const target = url || label;
    if (!/^https?:\/\//.test(target) || !isWebUrl(target))
      throw new Error(
        `Reference line needs "Label | https://url": ${line.slice(0, 60)}`,
      );
    out.push(
      referenceSchema.parse({
        label: url ? label : target,
        url: target,
        kind: kind || undefined,
      }),
    );
  }
  return out;
}

export const roadmapInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(160),
  description: text(1000),
  goalId: z
    .string()
    .optional()
    .transform((v) => v || null),
  archived: z.boolean().default(false),
  /** Grill Me may send this roadmap's items (WI-031); absent on create, so owner-made ones start off. */
  studyAi: z.boolean().optional(),
  /** "Revise items after Done" (WI-159, ADR-040); absent leaves it as it is. */
  revisionOn: z.boolean().optional(),
  promptTemplate: text(20000),
  scenarios: z
    .string()
    .max(20000)
    .optional()
    .transform((v) => (v?.trim() ? parseScenarioLines(v) : null)),
});

const itemKinds = ['CONCEPT', 'QUESTION'] as const;
export type ItemStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';

export const bulkItemsInput = z.object({
  roadmapId: z.string().min(1),
  section: z.string().trim().min(1).max(120),
  lines: z.string().min(1).max(20000),
});

/** `link` is `learning:<id>`, `dsa-topic:<id>`, `problem:<id>` or empty. */
export const itemInput = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  section: z.string().trim().min(1).max(120),
  kind: z.enum(itemKinds),
  scope: text(8000),
  checkpoint: text(4000),
  priority: z.coerce.number().int().min(1).max(3).default(2),
  estimateMinutes: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    z.coerce.number().int().min(1).max(6000).optional(),
  ),
  references: z
    .string()
    .max(20000)
    .optional()
    .transform((v) => (v?.trim() ? parseReferenceLines(v) : null)),
  notes: text(20000),
  url: z
    .union([z.literal(''), z.url({ protocol: /^https?$/ })])
    .optional()
    .transform((v) => v || null),
  askedNote: text(200),
  link: z
    .string()
    .regex(/^(|learning:[\w-]+|dsa-topic:[\w-]+|problem:[\w-]+)$/)
    .default(''),
});

export const itemOps = [
  'start',
  'unstart',
  'done',
  'reopen',
  'revised',
  'asked',
  'unasked',
  'remove',
] as const;
export type ItemOp = (typeof itemOps)[number];

/**
 * One item per non-empty line. A leading `?` (or a trailing `?`) marks a question.
 * Leading list markers (`- `, `* `, `1. `) are stripped so a pasted outline works as is.
 */
export function parseBulkLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const question = line.startsWith('?') || line.endsWith('?');
      return {
        title: line.replace(/^\?\s*/, '').slice(0, 200),
        kind: question ? ('QUESTION' as const) : ('CONCEPT' as const),
      };
    });
}

export function nextStatus(op: ItemOp, current: ItemStatus): ItemStatus {
  if (op === 'start') return current === 'DONE' ? 'DONE' : 'IN_PROGRESS';
  // Back to not started (WI-084): the status control's first choice; a done item loses its mark.
  if (op === 'unstart') return 'NOT_STARTED';
  if (op === 'done') return 'DONE';
  if (op === 'reopen') return 'IN_PROGRESS';
  return current;
}

/** The marks a problem-linked item still takes from the roadmap: the interview mark and removal. */
export const practiceItemOps: readonly ItemOp[] = [
  'asked',
  'unasked',
  'remove',
];

export type ProgressItem = { status: ItemStatus; askedInInterview: boolean };
/** Counts only; no percentage score is shown to the owner. */
export function roadmapProgress(items: ProgressItem[]) {
  return {
    total: items.length,
    done: items.filter((i) => i.status === 'DONE').length,
    inProgress: items.filter((i) => i.status === 'IN_PROGRESS').length,
    asked: items.filter((i) => i.askedInInterview).length,
  };
}

/** Days until a target date, in whole calendar days of the owner's zone. */
export function daysUntil(target: string, today: string) {
  return Math.round(
    (+new Date(`${target}T12:00:00Z`) - +new Date(`${today}T12:00:00Z`)) /
      86400000,
  );
}

export function targetLabel(target: string | null, today: string) {
  if (!target) return 'No target date';
  const days = daysUntil(target, today);
  if (days < 0)
    return `Target passed ${-days} day${days === -1 ? '' : 's'} ago`;
  if (days === 0) return 'Target is today';
  if (days < 14) return `${days} day${days === 1 ? '' : 's'} left`;
  return `${Math.round(days / 7)} weeks left`;
}

/** One part of one roadmap, as a key for the owner's marks (WI-184). */
export const partKey = (roadmapId: string, section: string) =>
  `${roadmapId}\n${section}`;
export type SummaryItem = {
  id: string;
  title: string;
  section: string;
  status: ItemStatus;
  priority: number;
  ordering: number;
  createdAt: Date;
};
/** Sections in the order their first item was added, with done / total counts. */
export function sectionSummary(items: SummaryItem[]) {
  const order = new Map<
    string,
    { name: string; total: number; done: number }
  >();
  for (const item of [...items].sort((a, b) => +a.createdAt - +b.createdAt)) {
    const s = order.get(item.section) ?? {
      name: item.section,
      total: 0,
      done: 0,
    };
    s.total += 1;
    if (item.status === 'DONE') s.done += 1;
    order.set(item.section, s);
  }
  return [...order.values()];
}
/**
 * A roadmap's own guide ("How to use this roadmap"): reading about the roadmap, not study.
 * Next and Continue pass over it while there is anything else to do (WI-058).
 */
const isGuideSection = (section: string) =>
  /^how to use\b/i.test(section.trim());
/**
 * "Continue": the first item in progress, else the first not started, walking sections in
 * their order and items in theirs, guide sections last. Null once everything is done.
 */
export function nextItem(items: SummaryItem[]) {
  const sections = sectionSummary(items).map((s) => s.name);
  const rank = (i: SummaryItem) => [
    sections.indexOf(i.section),
    i.ordering,
    +i.createdAt,
  ];
  const sorted = [...items].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  const study = sorted.filter((i) => !isGuideSection(i.section));
  const pick =
    study.find((i) => i.status === 'IN_PROGRESS') ??
    study.find((i) => i.status === 'NOT_STARTED') ??
    sorted.find((i) => i.status === 'IN_PROGRESS') ??
    sorted.find((i) => i.status === 'NOT_STARTED');
  return pick
    ? {
        id: pick.id,
        title: pick.title,
        section: pick.section,
        status: pick.status,
      }
    : null;
}

/**
 * Whether an item of this Practice role is ever revised (WI-152, ADR-038): a reading (a
 * reference, a book chapter, the orientation guide) is read once and never has a revision.
 * Explanations, concepts, exercises and drills come back; other roadmaps' items have no role.
 */
export const revisable = (role: string | null | undefined) =>
  role !== 'RESOURCE';
export type RevisionItem = {
  nextRevisionAt: Date | null;
  status: ItemStatus;
  /** A reading has no revision, even with a date stored before WI-155. */
  practiceRole?: string | null;
  /**
   * The item's roadmap, when the reader has it (WI-159, ADR-040): a roadmap whose revision is
   * off has nothing due, whatever its items store.
   */
  roadmap?: RevisingRoadmap | null;
};
export const revisionDay = (d: Date) => d.toISOString().slice(0, 10);
/**
 * 'due' or 'overdue' (the same to the owner: due) while the earliest open step's day is today
 * or gone; 'upcoming' before it; 'none' without one. The ladder keeps `nextRevisionAt` on that
 * step (ADR-040), so the stored date is the rule.
 */
export function revisionState(item: RevisionItem, today: string) {
  if (
    !item.nextRevisionAt ||
    item.status !== 'DONE' ||
    !revisable(item.practiceRole) ||
    (item.roadmap !== undefined && !revises(item.roadmap))
  )
    return 'none';
  const due = revisionDay(item.nextRevisionAt);
  return due < today ? 'overdue' : due === today ? 'due' : 'upcoming';
}
/** Items due or overdue for revision, most overdue first. */
export function revisionQueue<T extends RevisionItem & { id: string }>(
  items: T[],
  today: string,
) {
  return items
    .filter((i) => ['due', 'overdue'].includes(revisionState(i, today)))
    .sort(
      (a, b) =>
        +a.nextRevisionAt! - +b.nextRevisionAt! || a.id.localeCompare(b.id),
    );
}

/** When an item was last marked by the owner: done or revised. */
const markedAt = (i: {
  completedAt?: Date | null;
  lastRevisedAt?: Date | null;
}) => Math.max(+(i.completedAt ?? 0), +(i.lastRevisedAt ?? 0));

/**
 * The roadmap in use, opened on `/roadmap` (WI-158, PM-4): of the live roadmaps with something
 * to continue, the one with the most recent mark, an item done or revised, or (`activity`) a
 * week's goal, a session or an attempt on its items. With no mark anywhere, the first in the
 * list. Its Continue item opens through `itemHref`.
 */
export function continueTarget<
  T extends {
    id: string;
    archivedAt: Date | null;
    next: { id: string; title: string; section: string } | null;
    key?: string | null;
    surface?: string | null;
    items?: { completedAt?: Date | null; lastRevisedAt?: Date | null }[];
  },
>(roadmaps: T[], activity: ReadonlyMap<string, Date> = new Map()) {
  const at = (r: T) =>
    Math.max(+(activity.get(r.id) ?? 0), ...(r.items ?? []).map(markedAt));
  let r: T | undefined;
  for (const x of roadmaps)
    if (!x.archivedAt && x.next && (!r || at(x) > at(r))) r = x;
  return r && r.next
    ? {
        roadmapId: r.id,
        title: r.next.title,
        href: itemHref({
          id: r.next.id,
          roadmapId: r.id,
          section: r.next.section,
          roadmap: { key: r.key, surface: r.surface },
        }),
      }
    : null;
}

/**
 * The part in study on one roadmap (WI-184), by the rule of `currentStudy`: the part the owner
 * pressed Start on while it has something left and is not marked done, else the part of the
 * next item, passing over a part marked done.
 */
export function studyPart(
  roadmapId: string,
  sections: { name: string; total: number; done: number }[],
  next: string | null,
  marks: {
    marked: ReadonlySet<string>;
    current: { roadmapId: string; part: string } | null;
  },
) {
  const marked = (name: string) => marks.marked.has(partKey(roadmapId, name));
  const open = (name: string) =>
    !marked(name) && sections.some((s) => s.name === name && s.done < s.total);
  if (marks.current?.roadmapId === roadmapId && open(marks.current.part))
    return marks.current.part;
  if (!next || !marked(next)) return next;
  return sections.find((s) => open(s.name))?.name ?? next;
}
/**
 * The Current study banner on /roadmap (WI-159, S): the roadmap in use (`continueTarget`, the
 * latest activity), the part holding its next item with that part's count, and the item. Null
 * when no live roadmap has anything left.
 */
export function currentStudy<
  T extends Parameters<typeof continueTarget>[0][number] & {
    title: string;
    sections: { name: string; total: number; done: number }[];
  },
>(
  roadmaps: T[],
  activity: ReadonlyMap<string, Date> = new Map(),
  /** The owner's marks (WI-184): the part Start was pressed on, and the parts marked done. */
  marks: {
    marked: ReadonlySet<string>;
    current: { roadmapId: string; part: string } | null;
  } = { marked: new Set(), current: null },
) {
  type Next = { id: string; title: string; section: string };
  const open = (r: T, section: string): Next | null =>
    marks.marked.has(partKey(r.id, section))
      ? null
      : nextItem(
          ((r.items ?? []) as Partial<SummaryItem>[]).filter(
            (i): i is SummaryItem => i.section === section,
          ),
        );
  // The part the owner chose, while it still has something to do; else the roadmap in use, at
  // its next item, passing over a part marked done.
  const chosen = roadmaps.find(
    (r) => r.id === marks.current?.roadmapId && !r.archivedAt,
  );
  let r = chosen;
  let next: Next | null = chosen ? open(chosen, marks.current!.part) : null;
  if (!next) {
    const c = continueTarget(roadmaps, activity);
    r = c ? roadmaps.find((x) => x.id === c.roadmapId) : undefined;
    if (!r?.next) return null;
    next = open(r, r.next.section);
    for (const s of r.sections) next ??= open(r, s.name);
    // Every part with something left is marked done: the next item stands.
    next ??= r.next;
  }
  if (!r || !next) return null;
  const at = r.sections.findIndex((s) => s.name === next.section);
  const part = r.sections[at];
  return {
    roadmapId: r.id,
    roadmap: r.title,
    part: part?.name ?? next.section,
    partIndex: Math.max(at, 0),
    done: part?.done ?? 0,
    total: part?.total ?? 0,
    next: { id: next.id, title: next.title },
    href: itemHref({
      id: next.id,
      roadmapId: r.id,
      section: next.section,
      roadmap: { key: r.key, surface: r.surface },
    }),
  };
}

/**
 * The answer to Done (WI-158, ARCH-9; WI-159): a reading, a problem's item or an item on a
 * roadmap whose revision is off is just done; when Done started the ladder, the first step's
 * day is said.
 */
export function doneMessage(ladderFrom: string | null) {
  return ladderFrom
    ? `Done. Revision 1 on ${weekdayDate(shiftDay(ladderFrom, 3))}.`
    : 'Done.';
}
