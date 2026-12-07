import type { ItemStatus } from './domain';

/**
 * The roadmap as weeks (WI-088): a roadmap opens to its sections on the Roadmap page, a section
 * (a week) is its own page, and an item opens in place on that page. These are the pure rules:
 * which section a page shows, which item is open on arrival, and where the open row goes after
 * a mark or a removal.
 */
export type PaneRow = {
  id: string;
  section: string;
  status: ItemStatus;
  /** The page lists the row; a row filtered out by search or Show is still readable. */
  shown: boolean;
};

/**
 * The section a roadmap page shows: the one asked for (`?section=`) when it exists; under a
 * filter (Show or a search) the first section with a shown row; else the current section (the
 * one holding the Continue item); else the first section.
 */
export function weekSection(
  sections: string[],
  input: {
    asked: string | null;
    filtered: boolean;
    rows: PaneRow[];
    current: string | null;
  },
) {
  if (input.asked && sections.includes(input.asked)) return input.asked;
  if (input.filtered) {
    const first = input.rows.find((r) => r.shown);
    if (first) return first.section;
  }
  if (input.current && sections.includes(input.current)) return input.current;
  return sections[0] ?? null;
}

/**
 * Under a filter, the next section after `name` (wrapping round) that holds a shown row, so
 * "N more in other weeks" can take the owner there (WI-089); null when no other section has one.
 */
export function nextSectionWithMatch(
  sections: string[],
  rows: PaneRow[],
  name: string | null,
) {
  const i = name ? sections.indexOf(name) : -1;
  const order = [
    ...sections.slice(i + 1),
    ...sections.slice(0, Math.max(i, 0)),
  ];
  return (
    order.find(
      (s) => s !== name && rows.some((r) => r.section === s && r.shown),
    ) ?? null
  );
}

/** The sections before and after `name`, for ← Week 1 / Week 3 → on a week page. */
export function neighbourSections(sections: string[], name: string | null) {
  const i = name ? sections.indexOf(name) : -1;
  return {
    prev: i > 0 ? sections[i - 1] : null,
    next: i >= 0 && i < sections.length - 1 ? sections[i + 1] : null,
  };
}

/**
 * The item open on arrival: the one named in the hash, else the first shown item not done in
 * the section, else the Continue item when the page shows it, else the first shown row.
 */
export function initialItem(
  rows: PaneRow[],
  input: { hash: string | null; section: string | null; next: string | null },
) {
  const has = (id: string | null) => !!id && rows.some((r) => r.id === id);
  if (has(input.hash)) return input.hash;
  if (input.section) {
    const inSection = rows.filter(
      (r) => r.section === input.section && r.shown,
    );
    const open = inSection.find((r) => r.status !== 'DONE') ?? inSection[0];
    if (open) return open.id;
  }
  // Continue only when the page shows it; under a filter the first shown row wins.
  const next = rows.find((r) => r.id === input.next);
  if (next?.shown) return next.id;
  return rows.find((r) => r.shown)?.id ?? null;
}

/** Prev and Next walk the rows the page shows, in page order. */
export function adjacent(rows: PaneRow[], id: string | null) {
  const shown = rows.filter((r) => r.shown || r.id === id);
  const i = shown.findIndex((r) => r.id === id);
  return {
    prev: i > 0 ? shown[i - 1] : null,
    next: i >= 0 && i < shown.length - 1 ? shown[i + 1] : null,
  };
}

/**
 * Where the open row goes once its item is marked done (WI-088): the next shown row after it
 * that is not done, so the study loop reads open → study → done → next; the same row when
 * nothing is left after it.
 */
export function afterDone(rows: PaneRow[], id: string | null) {
  if (!id) return id;
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return id;
  const next = rows
    .slice(i + 1)
    .find((r) => r.shown && r.status !== 'DONE' && r.id !== id);
  return next?.id ?? id;
}

/**
 * Where the open row goes when its item leaves the rows (removed, or filtered out and gone):
 * the next shown row after it in the old order, else the one before, else nothing.
 */
export function afterRemoval(
  before: PaneRow[],
  after: PaneRow[],
  openId: string | null,
) {
  if (!openId || after.some((r) => r.id === openId)) return openId;
  const stays = new Set(after.filter((r) => r.shown).map((r) => r.id));
  const i = before.findIndex((r) => r.id === openId);
  const next = before.slice(i + 1).find((r) => stays.has(r.id));
  const prev = [...before.slice(0, Math.max(i, 0))]
    .reverse()
    .find((r) => stays.has(r.id));
  return next?.id ?? prev?.id ?? after.find((r) => r.shown)?.id ?? null;
}

/**
 * Scope text as bullet lines (WI-085): the curriculum separates with newlines, " · " or, in one
 * line, a long comma list. A short single line stays one line.
 */
export function scopeLines(scope: string | null | undefined): string[] {
  const text = (scope ?? '').trim();
  if (!text) return [];
  const lines = text
    .split(/\r?\n/)
    .flatMap((l) => l.split(/\s+·\s+/))
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 1 && lines[0].length > 60 && !/[.;:]\s/.test(lines[0]))
    return lines[0]
      .split(/,\s+/)
      .map((l) => l.trim())
      .filter(Boolean);
  return lines;
}

/** A scope line longer than this shows its first part and a quiet "more" (WI-159). */
export const COVERS_MAX = 160;
/**
 * An item's scope as the one line its row shows after "Covers:" (WI-159, the owner's polish):
 * the points joined with " · ", a point's closing full stop left out. A line longer than
 * `COVERS_MAX` also has a `short` form: the whole points that fit, else the first clauses or words,
 * then "…". No points, no line.
 */
export function coversLine(
  points: string[],
  max = COVERS_MAX,
): { text: string; short: string | null } | null {
  const clean = points
    .map((p) => p.trim().replace(/\.$/, '').trim())
    .filter(Boolean);
  if (!clean.length) return null;
  const text = clean.join(' · ');
  if (text.length <= max) return { text, short: null };
  let short = '';
  for (const p of clean) {
    const next = short ? `${short} · ${p}` : p;
    if (next.length > max) break;
    short = next;
  }
  if (!short) {
    // One long point: cut after its last clause that fits ("; " or ", "), else its last word.
    const cut = clean[0].slice(0, max);
    const clause = Math.max(cut.lastIndexOf('; '), cut.lastIndexOf(', '));
    const space = cut.lastIndexOf(' ');
    short = (
      clause > max / 2
        ? cut.slice(0, clause)
        : space > max / 2
          ? cut.slice(0, space)
          : cut
    ).replace(/[\s,;:·-]+$/, '');
  }
  // A no-break space: the "…" never starts a line of its own.
  return { text, short: `${short}\u00a0…` };
}

/**
 * The facts a problem item's scope carries, written by the import as
 * "Easy · pattern: Arrays & Hashing", "Lists: NeetCode 150, Blind 75", "Asked at (Prashad): Google, Amazon".
 */
export function problemFacts(scope: string | null | undefined) {
  const facts = {
    difficulty: null as string | null,
    pattern: null as string | null,
    lists: [] as string[],
    companies: [] as string[],
  };
  for (const raw of (scope ?? '').split(/\r?\n/)) {
    for (const part of raw.split(/\s+·\s+/)) {
      const p = part.trim();
      const m = /^(pattern|lists?|asked at(?:\s*\([^)]*\))?)\s*:\s*(.+)$/i.exec(
        p,
      );
      if (m) {
        const key = m[1].toLowerCase();
        const values = m[2]
          .split(/,\s*/)
          .map((v) => v.trim())
          .filter(Boolean);
        if (key === 'pattern') facts.pattern = m[2].trim();
        else if (key.startsWith('list')) facts.lists = values;
        else facts.companies = values;
      } else if (/^(easy|medium|hard)$/i.test(p)) facts.difficulty = p;
    }
  }
  return facts;
}

const KIND_BADGES: [RegExp, string][] = [
  [/video|youtube|lecture|playlist|channel/i, 'VIDEO'],
  [/rfc|spec|standard/i, 'SPEC'],
  [/doc|reference|manual|guide|guidance|cheat sheet|handbook/i, 'DOCS'],
  [/article|blog|post|essay/i, 'ARTICLE'],
  [/course|lesson|tutorial|class/i, 'COURSE'],
  [/book|chapter/i, 'BOOK'],
  [/repo|github|code/i, 'CODE'],
];
/** A short badge for a reference's kind: VIDEO, DOCS, SPEC, ARTICLE, COURSE, BOOK, CODE or LINK. */
export function kindBadge(kind?: string | null) {
  const k = (kind ?? '').trim();
  if (!k) return 'LINK';
  return KIND_BADGES.find(([re]) => re.test(k))?.[1] ?? 'LINK';
}

/** "Open on LeetCode" for a LeetCode link, "Open on NeetCode", else "Open link". */
export function linkTitle(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host.endsWith('leetcode.com')) return 'Open on LeetCode';
    if (host.endsWith('neetcode.io')) return 'Open on NeetCode';
    if (host.endsWith('hackerrank.com')) return 'Open on HackerRank';
    return 'Open link';
  } catch {
    return 'Open link';
  }
}

export type BadgeInput = {
  status: ItemStatus;
  revision: 'none' | 'upcoming' | 'due' | 'overdue';
  /** "Revision due today", "Revision overdue by 2 days", "Revision due Oct 28". */
  revisionText: string | null;
  /** "Oct 28": the day the item was marked done. */
  doneLabel: string | null;
  /** "Nov 4": the next revision day. */
  revisionLabel: string | null;
};
/** The status badge: what the item is now, in a few words, and its tone. */
export function statusBadge(i: BadgeInput): {
  text: string;
  tone: 'quiet' | 'on' | 'due';
} {
  if (i.status === 'DONE') {
    if ((i.revision === 'due' || i.revision === 'overdue') && i.revisionText)
      return { text: i.revisionText, tone: 'due' };
    const done = i.doneLabel ? `Done ${i.doneLabel}` : 'Done';
    return {
      text: i.revisionLabel ? `${done} · revise ${i.revisionLabel}` : done,
      tone: 'on',
    };
  }
  if (i.status === 'IN_PROGRESS') return { text: 'Started', tone: 'on' };
  return { text: 'Not started', tone: 'quiet' };
}

/** The one primary action of the foot for the item's state. */
export function primaryAction(i: {
  status: ItemStatus;
  revision: BadgeInput['revision'];
  practice: boolean;
}): 'attempt' | 'revised' | 'done' | 'is-done' {
  if (i.practice) return 'attempt';
  if (i.status !== 'DONE') return 'done';
  return i.revision === 'due' || i.revision === 'overdue'
    ? 'revised'
    : 'is-done';
}

/** The lengths Start offers (WI-149); an item's estimate that is one of them is chosen (WI-159). */
const START_LENGTHS = [15, 25, 45, 60, 90] as const;
export const startLength = (estimate: number | null | undefined) =>
  estimate && (START_LENGTHS as readonly number[]).includes(estimate)
    ? estimate
    : 25;

/**
 * A part's own name (WI-159, U): a roadmap's groups are "Part" on screen, so a stored "Week 1 ·",
 * "Section 2:" or "03 ·" before the name is left out; the stored section keeps it.
 */
export const partName = (name: string) =>
  name.replace(/^\s*(?:week|section|part)?\s*\d+\s*[·:.\-–]\s*/i, '').trim() ||
  name;
/** "Part 01", by the part's place in its roadmap. */
export const partLabel = (index: number) =>
  `Part ${String(index + 1).padStart(2, '0')}`;

/** A part shows this many rows at first (WI-159): its 250-item part was about 1.4 MB. */
const PAGE_SIZE = 50;
/**
 * How many of a part's rows the page draws (WI-159): all of a part of about fifty (up to ten
 * over, so a part is never cut for a handful); otherwise the first fifty, fifty more for each
 * "Show more" (`?shown=100`), every one for `?shown=all`, and always far enough to hold the
 * row that must open (Continue, or the one a link names).
 */
export function shownRows(
  total: number,
  asked: string | null | undefined,
  mustShow = -1,
) {
  if (total <= PAGE_SIZE + 10 || asked === 'all') return total;
  const askedN = Number(asked);
  const want = Math.max(
    PAGE_SIZE,
    Number.isInteger(askedN) && askedN > 0 ? askedN : 0,
    mustShow >= 0 ? Math.ceil((mustShow + 1) / PAGE_SIZE) * PAGE_SIZE : 0,
  );
  return Math.min(total, want);
}

/**
 * An item that is one of this week's goals (WI-159, the owner's decision 4): "This week · Tue ✓"
 * when the goal has a day (its own, or the day of its first time), else "This week ✓".
 */
export function weekLabel(day: string | null) {
  if (!day) return 'This week ✓';
  const weekday = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return `This week · ${weekday} ✓`;
}
