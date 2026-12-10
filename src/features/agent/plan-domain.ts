/**
 * Rumi plans (WI-041, ADR-024): the pure rules behind a proposal. Which days Rumi may plan,
 * how a proposed block is read and checked against the day, what is stored with the answer
 * for the owner to apply or dismiss, and the owner's patterns (best hours, recorded share of
 * planned time). Covered by tests/agent-plans.test.ts.
 */
import { z } from 'zod';
import { hhmm, localInstant, weekdayDate } from '@/lib/time';
import { shiftDay, weekDays } from '@/lib/day';
import { categoryGroup } from '@/lib/categories';
import { readActions, type WriteAction } from './write-domain';
import { cardViews, type CardView } from './request-domain';

/** At most this many blocks in one proposal, and proposals in one answer. */
export const PROPOSAL_BLOCKS = 6;
export const PROPOSALS_PER_ANSWER = 2;
/** Patterns read this many days back and need this much recorded time to say anything. */
export const PATTERN_DAYS = 28;
const PATTERN_MIN_MINUTES = 120;
const RATIO_MIN_PLANNED = 60;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const proposeArgs = z
  .object({
    day: z.iso.date(),
    blocks: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(80),
            kind: z.string().trim().min(1).max(40),
            start: HHMM,
            end: HHMM,
            reason: z.string().trim().min(1).max(160),
          })
          .strict(),
      )
      .min(1)
      .max(PROPOSAL_BLOCKS),
  })
  .strict();
export type ProposeArgs = z.infer<typeof proposeArgs>;

/**
 * What Rumi changes itself or by a move card stays in today to this week's Sunday, the days
 * already planned; a day after it is only ever in a plan card (`planAhead`).
 */
export function planWindow(today: string) {
  return { first: today, last: weekDays(today)[6] };
}
/** Days a plan card may cover (WI-116, ADR-031): today and the six days after it. */
const PLAN_AHEAD_DAYS = 7;
export function planAhead(today: string) {
  return { first: today, last: shiftDay(today, PLAN_AHEAD_DAYS - 1) };
}
/**
 * The Monday of the week a plan card prepares when its day is after this Sunday and that week
 * is not planned yet; the owner's press prepares it from the routines first (ADR-031).
 */
export function preparesWeek(today: string, day: string, planned: boolean) {
  return day > weekDays(today)[6] && !planned ? weekDays(day)[0] : undefined;
}

/** The owner's own spelling of a kind ("system design" → "System design" when they use it). */
export function kindFor(kind: string, known: string[]) {
  const key = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ' ');
  const found =
    known.find((k) => key(k) === key(kind)) ??
    known.find((k) => key(categoryGroup(k)) === key(kind));
  if (found) return found;
  const t = kind.trim().replace(/[_]+/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type Interval = { start: Date; end: Date };
export type ProposalBlock = {
  title: string;
  kind: string;
  start: string;
  end: string;
  reason: string;
  /** Why this block cannot be added; such a block is shown but never written. */
  conflict?: string;
};
export type Proposal = {
  id: string;
  day: string;
  blocks: ProposalBlock[];
  status: 'shown' | 'applied' | 'dismissed';
  blockIds?: string[];
  /** WI-116: the Monday of next week, when Add to plan prepares that week first. */
  prepares?: string;
  /** WI-162: applied once, then undone (the card is open again). */
  undone?: boolean;
};
export type Suggestion = {
  id: string;
  text: string;
  reason: string;
  status: 'shown' | 'kept' | 'dismissed';
};

/**
 * Checks proposed blocks against the day: each must end after it starts on the same day,
 * start in the future, and keep clear of the day's blocks and of the blocks before it.
 * A block that fails keeps its reason as `conflict`; the others can be added.
 */
export function checkBlocks(
  day: string,
  blocks: ProposeArgs['blocks'],
  taken: (Interval & { label: string })[],
  now: Date,
  zone: string,
  known: string[],
): ProposalBlock[] {
  const placed: (Interval & { label: string })[] = [];
  return blocks.map((b) => {
    const out: ProposalBlock = {
      title: b.title,
      kind: kindFor(b.kind, known),
      start: b.start,
      end: b.end,
      reason: b.reason,
    };
    let start: Date, end: Date;
    try {
      start = localInstant(day, b.start, zone);
      end = localInstant(day, b.end, zone);
    } catch {
      return { ...out, conflict: 'That time does not exist on this day' };
    }
    if (end <= start) return { ...out, conflict: 'It ends before it starts' };
    if (start <= now) return { ...out, conflict: 'That time has passed' };
    const clash = [...taken, ...placed].find(
      (t) => t.start < end && t.end > start,
    );
    if (clash) return { ...out, conflict: `Overlaps ${clash.label}` };
    placed.push({ start, end, label: `${b.start}–${b.end} ${b.title}` });
    return out;
  });
}
/** An existing block as a conflict names it: its time, and its title only when it may be sent. */
export const takenLabel = (
  b: { plannedStart: Date; plannedEnd: Date; title: string },
  visible: boolean,
  zone: string,
) =>
  `${hhmm(b.plannedStart, zone)}–${hhmm(b.plannedEnd, zone)} ${visible ? b.title : 'busy'}`;

const proposalSchema = z.object({
  id: z.string(),
  day: z.string(),
  blocks: z.array(
    z.object({
      title: z.string(),
      kind: z.string(),
      start: z.string(),
      end: z.string(),
      reason: z.string(),
      conflict: z.string().optional(),
    }),
  ),
  status: z.enum(['shown', 'applied', 'dismissed']),
  blockIds: z.array(z.string()).optional(),
  prepares: z.string().optional(),
  /** WI-162: applied once, then undone (the card is open again). */
  undone: z.boolean().optional(),
});
const suggestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  reason: z.string(),
  status: z.enum(['shown', 'kept', 'dismissed']),
});
/** What an answer carries besides its text; anything unreadable reads as nothing. */
/** A line Rumi kept after this answer (WI-100), shown under it with Undo. */
const keptSchema = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1).max(200),
    kind: z.enum(['GOAL', 'HABIT', 'PREFERENCE', 'SITUATION']),
  })
  .strict();
export type Kept = z.infer<typeof keptSchema>;

export function readMetadata(raw: unknown): {
  proposals: Proposal[];
  suggestions: Suggestion[];
  kept: Kept[];
  /** The changes Rumi made in this answer (WI-102), each with its Undo. */
  actions: WriteAction[];
  /** The cards Rumi made (WI-103), without their stored undo. */
  requests: CardView[];
} {
  const o =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = <T>(v: unknown, s: z.ZodType<T>) =>
    (Array.isArray(v) ? v : []).flatMap((x) => {
      const r = s.safeParse(x);
      return r.success ? [r.data] : [];
    });
  return {
    proposals: list(o.proposals, proposalSchema),
    suggestions: list(o.suggestions, suggestionSchema),
    kept: list(o.kept, keptSchema),
    actions: readActions(o),
    requests: cardViews(o),
  };
}
/**
 * WI-162 (audit C): what became of an answer's cards and changes, as one line of data for the
 * history sent to the model, or null when the answer made none. A state that changes later
 * changes the line (one cache miss on the next turn).
 */
export function stateLine(raw: unknown): string | null {
  const m = readMetadata(raw);
  const quote = (t: string) => `"${t.replace(/\s+/g, ' ').slice(0, 60)}"`;
  const was = (status: string, undone?: boolean) =>
    status === 'applied'
      ? 'applied'
      : status === 'dismissed'
        ? 'dismissed'
        : undone
          ? 'applied, then undone'
          : 'not pressed';
  const parts = [
    ...m.proposals.map(
      (p) => `plan card for ${weekdayDate(p.day)}: ${was(p.status, p.undone)}`,
    ),
    ...m.requests.map(
      (c) =>
        `${c.kind.replace(/_/g, ' ')} card ${quote(c.summary[0] ?? '')}: ${was(c.status, c.undone)}`,
    ),
    ...m.actions.map(
      (a) =>
        `${a.label.toLowerCase()} ${quote(a.detail)}: ${a.status === 'undone' ? 'done, then undone' : 'done'}`,
    ),
    ...m.suggestions.map((s) => `suggestion ${quote(s.text)}: ${s.status}`),
  ];
  return parts.length ? `[what became of this: ${parts.join('; ')}]` : null;
}
/** WI-162: whether an answer was cut before it finished (`metadata.cut`). */
/** WI-162: an answer whose card still waits for the owner's press (neither applied nor dismissed). */
export const hasOpenCard = (raw: unknown) => {
  const m = readMetadata(raw);
  return [...m.proposals, ...m.requests].some((c) => c.status === 'shown');
};
export const readCut = (raw: unknown) =>
  !!raw &&
  typeof raw === 'object' &&
  (raw as Record<string, unknown>).cut === true;
/**
 * One stored message as the chat draws it (WI-162: one shape for the page and the drawer):
 * its text, its cards and changes, its reads, and whether it was cut or stopped.
 */
export const messageView = (m: {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  metadata: unknown;
}) => ({
  id: m.id,
  role: m.role,
  content: m.content,
  ...readMetadata(m.metadata),
  tools: readTools(m.metadata),
  cut: readCut(m.metadata),
  stopped: readStopped(m.metadata),
  saved: readSaved(m.metadata),
  notGrounded: readNotGrounded(m.metadata),
});
/**
 * WI-162 (Part 9.3): the numbers still not in the records after `enforce` asked once more, for
 * the line under the answer. Measured ones (`ungrounded` alone) are never shown.
 */
export function readNotGrounded(raw: unknown): string[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  return m.notGrounded === true && Array.isArray(m.ungrounded)
    ? m.ungrounded.filter((t): t is string => typeof t === 'string').slice(0, 8)
    : null;
}
/** WI-162 (Part 9.2): the day an answer was saved, when this one is its reuse. */
export function readSaved(raw: unknown): string | null {
  const from =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).savedFrom
      : null;
  const day =
    from && typeof from === 'object'
      ? (from as Record<string, unknown>).day
      : null;
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
    ? day
    : null;
}
/** WI-162 (audit U): the owner pressed Stop on this answer. */
export const readStopped = (raw: unknown) =>
  !!raw &&
  typeof raw === 'object' &&
  (raw as Record<string, unknown>).stopped === true;
/** The ids an answer's reads returned (WI-102), for the answers after it. */
export function readSeen(raw: unknown): string[] {
  const seen =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).seen
      : undefined;
  return (Array.isArray(seen) ? seen : []).filter(
    (t): t is string => typeof t === 'string' && t.length <= 60,
  );
}

/**
 * WI-162 (audit M): an answer that was given the streak facts and read the day or the plan
 * carried them; the conversation is not given them again.
 */
export const carriedStreak = (tools: readonly string[]) =>
  tools.some((t) =>
    ['get_today', 'get_schedule', 'propose_blocks'].includes(t),
  );

/** The tool names an answer used, from its stored metadata, for its "Read:" line (WI-055). */
export function readTools(raw: unknown): string[] {
  const tools =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).tools
      : undefined;
  return (Array.isArray(tools) ? tools : []).filter(
    (t): t is string => typeof t === 'string' && t.length <= 40,
  );
}

export type PatternInput = {
  sessions: { category: string; startedAt: Date; endedAt: Date | null }[];
  /** Past study blocks: planned minutes per kind. */
  planned: { category: string; plannedStart: Date; plannedEnd: Date }[];
};
export type Patterns = {
  /** The three-hour window with the most recorded study, such as "06:00–09:00". */
  bestHours: string | null;
  /** Recorded minutes as a share of planned, per kind, rounded to 5%. */
  recordedShare: Record<string, number>;
  /** The same kinds in minutes, recorded and planned: what the review shows (WI-156). */
  minutes: Record<string, { recorded: number; planned: number }>;
};
const mins = (a: Date, b: Date) => Math.max(0, Math.round((+b - +a) / 60_000));
/**
 * The owner's patterns over the last 28 days, deterministic: where in the day recorded study
 * falls, and how much of the planned time per kind gets recorded. Too little data says
 * nothing rather than guessing.
 */
export function patterns(
  { sessions, planned }: PatternInput,
  now: Date,
  zone: string,
): Patterns {
  const byHour = Array<number>(24).fill(0);
  let total = 0;
  for (const s of sessions) {
    const end = +(s.endedAt ?? now);
    // Quarter-hour steps keep the zone conversions few over 28 days of sessions.
    for (let t = +s.startedAt; t < end; t += 15 * 60_000) {
      const m = Math.min(15, (end - t) / 60_000);
      byHour[Number(hhmm(new Date(t), zone).slice(0, 2))] += m;
      total += m;
    }
  }
  let bestHours: string | null = null;
  if (total >= PATTERN_MIN_MINUTES) {
    let best = -1,
      at = 0;
    for (let h = 0; h <= 21; h++) {
      const sum = byHour[h] + byHour[h + 1] + byHour[h + 2];
      // On a tie, the window that starts with recorded time ("06:00–09:00", not "05:00–08:00").
      if (sum > best || (sum === best && !byHour[at] && byHour[h] > 0))
        [best, at] = [sum, h];
    }
    const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
    bestHours = `${pad(at)}–${pad(at + 3)}`;
  }
  const plan: Record<string, number> = {},
    done: Record<string, number> = {};
  for (const b of planned) {
    const k = categoryGroup(b.category);
    plan[k] = (plan[k] ?? 0) + mins(b.plannedStart, b.plannedEnd);
  }
  for (const s of sessions) {
    const k = categoryGroup(s.category);
    done[k] = (done[k] ?? 0) + mins(s.startedAt, s.endedAt ?? now);
  }
  const recordedShare: Record<string, number> = {};
  const minutes: Patterns['minutes'] = {};
  for (const [k, p] of Object.entries(plan))
    if (p >= RATIO_MIN_PLANNED) {
      recordedShare[k] = Math.min(
        100,
        Math.round(((done[k] ?? 0) / p) * 20) * 5,
      );
      minutes[k] = { recorded: done[k] ?? 0, planned: p };
    }
  return { bestHours, recordedShare, minutes };
}
/** "3h 30m", "45m": a length in the review's own words. */
const hours = (n: number) => {
  const h = Math.floor(n / 60),
    m = n % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};
/**
 * One line for Weekly review: "Most recorded study 06:00–09:00 · Practice 3h 30m of 6h
 * planned". Time in hours, never a percentage, and DSA reads as Practice (WI-156, UX-11).
 */
export function patternLine(p: Patterns) {
  const shares = Object.entries(p.minutes)
    .sort(
      (a, b) =>
        (p.recordedShare[b[0]] ?? 0) - (p.recordedShare[a[0]] ?? 0) ||
        a[0].localeCompare(b[0]),
    )
    .slice(0, 3)
    .map(
      ([k, v]) =>
        `${k === 'DSA' ? 'Practice' : k} ${hours(v.recorded)} of ${hours(v.planned)} planned`,
    );
  const parts = [
    p.bestHours ? `Most recorded study ${p.bestHours}` : null,
    ...shares,
  ].filter(Boolean);
  return parts.length ? `Last 4 weeks: ${parts.join(' · ')}` : null;
}
