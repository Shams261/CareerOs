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
 * An item that is one of this week's goals (WI-159, the owner's decision 4): "This week · Tue"
 * when the goal has a day (its own, or the day of its first time), else "This week". No tick
 * (WI-167, T1-13): the row shows it only while the item is not done, and a tick there read as
 * done.
 */
export function weekLabel(day: string | null) {
  if (!day) return 'This week';
  const weekday = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return `This week · ${weekday}`;
}
