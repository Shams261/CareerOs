import { inPractice } from '@/lib/item-href';
import {
  ALL_AREAS,
  hiddenNotificationTypes,
  type Areas,
} from '@/features/areas/domain';
/**
 * Pure view models for Today (WI-020): the day summary, the launcher state, agenda entries
 * with their linked-interview identity, and the "needs attention" queue. No I/O, no
 * component code; everything here is covered by tests/today-domain.test.ts.
 */
import { dayKey, hhmm, minutes, weekdayDate } from '@/lib/time';
import type { Attention } from '@/features/jobs/domain';
import {
  interviewPrepRows,
  jobAttentionRows,
  practiceRevisionRows,
  roadmapRevisionRows,
  foldRevisionRows,
  sortAttention,
  type AttentionItem,
  revisionDeckRow,
} from '@/features/attention/domain';
import {
  blockResolution,
  blockTitle,
  formatDuration,
  recordedMinutes,
  resolutionText,
  type BlockLike,
  type SessionLike,
} from '@/features/schedule/row';

// The block row's pieces live in schedule/row.ts since WI-021 (Plan shares them).
export {
  hhmm,
  blockResolution,
  blockTitle,
  formatDuration,
  resolutionText,
  type BlockLike,
  type SessionLike,
};
export type RoundLike = {
  id: string;
  title: string;
  type: string;
  applicationId: string;
  company: string;
  scheduledStart: Date;
  scheduledEnd: Date | null;
  openPrep: number;
  meetingUrl: string | null;
};
export type RunningLike = {
  id: string;
  startedAt: Date;
  category: string;
  taskId: string | null;
  title: string | null;
  /** The session's notes, for the intention line on the launcher (WI-060). */
  notes?: string | null;
};

const ELIGIBLE = ['PLANNED', 'IN_PROGRESS'];
/** Minutes of [start, end) that fall inside [from, to). */
const clip = (start: Date, end: Date, from: Date, to: Date) =>
  minutes(new Date(Math.max(+start, +from)), new Date(Math.min(+end, +to)));

/**
 * The selected day's facts. Planned covers every non-cancelled block, recorded every unique
 * session (a running one up to `now`), both clipped to the day. All categories count; the
 * focus-only numbers of the weekly review are a different measure and stay in `dayProgress`.
 */
export function daySummary(
  blocks: BlockLike[],
  sessions: SessionLike[],
  bounds: { start: Date; end: Date },
  now: Date,
) {
  const active = blocks.filter((b) => b.status !== 'CANCELLED');
  const unique = new Map<string, SessionLike>();
  for (const s of [...sessions, ...blocks.flatMap((b) => b.sessions)])
    unique.set(s.id, s);
  const recordedMinutes = [...unique.values()].reduce(
    (n, s) => n + clip(s.startedAt, s.endedAt ?? now, bounds.start, bounds.end),
    0,
  );
  return {
    completed: active.filter((b) => b.status === 'COMPLETED').length,
    planned: active.length,
    plannedMinutes: active.reduce(
      (n, b) =>
        n + clip(b.plannedStart, b.plannedEnd, bounds.start, bounds.end),
      0,
    ),
    recordedMinutes,
  };
}
/**
 * "59 min recorded · 2h 15m planned". A fact line, never a score. It no longer counts goals
 * (2026-12-05): it counted only goals with a time, beside lists that count every goal.
 */
export function summaryLine(s: ReturnType<typeof daySummary>) {
  return [
    `${formatDuration(s.recordedMinutes)} recorded`,
    `${formatDuration(s.plannedMinutes)} planned`,
  ].join(' · ');
}

export type LauncherState =
  | { kind: 'running'; session: RunningLike; block: BlockLike | null }
  | { kind: 'current'; block: BlockLike; next: BlockLike | null }
  | { kind: 'next'; block: BlockLike }
  | { kind: 'reconcile'; blocks: BlockLike[] }
  | { kind: 'done' };

const byStart = (a: BlockLike, b: BlockLike) =>
  +a.plannedStart - +b.plannedStart || a.id.localeCompare(b.id);
/** Past blocks still waiting for a decision: not completed, skipped or cancelled. */
const unresolved = (blocks: BlockLike[], now: Date) =>
  blocks
    .filter((b) => ELIGIBLE.includes(b.status) && b.plannedEnd <= now)
    .sort(byStart);

/**
 * What the launcher shows, in priority order: a running session (from the session record),
 * the eligible block covering now (earliest start, then id), the next eligible block,
 * earlier blocks that need an update, else nothing left.
 */
export function launcherState(
  blocks: BlockLike[],
  running: RunningLike | null,
  now: Date,
): LauncherState {
  if (running)
    return {
      kind: 'running',
      session: running,
      block: blocks.find((b) => b.id === running.taskId) ?? null,
    };
  const eligible = blocks.filter((b) => ELIGIBLE.includes(b.status));
  const current = eligible
    .filter((b) => b.plannedStart <= now && b.plannedEnd > now)
    .sort(byStart)[0];
  const upcoming = eligible.filter((b) => b.plannedStart > now).sort(byStart);
  if (current)
    return { kind: 'current', block: current, next: upcoming[0] ?? null };
  if (upcoming[0]) return { kind: 'next', block: upcoming[0] };
  const pending = unresolved(blocks, now);
  if (pending.length) return { kind: 'reconcile', blocks: pending };
  return { kind: 'done' };
}

export type AgendaEntry =
  | {
      kind: 'block';
      key: string;
      at: Date;
      end: Date;
      block: BlockLike;
      round: RoundLike | null;
    }
  | {
      kind: 'round';
      key: string;
      at: Date;
      /** The real end when known; a standalone interview without one shows its start only. */
      end: Date | null;
      round: RoundLike;
    };
const ROUND_FALLBACK_MINUTES = 60;
/** Where an entry ends for grouping; an interview without an end time counts as an hour. */
export const entryEnd = (e: AgendaEntry) =>
  e.kind === 'block'
    ? e.end
    : (e.end ?? new Date(+e.at + ROUND_FALLBACK_MINUTES * 60000));

/**
 * One agenda item per block, carrying its interview when `interviewRoundId` links one; the
 * rounds without a linked block stand on their own. Never deduplicated by title or time.
 */
export function agendaEntries(
  blocks: BlockLike[],
  rounds: RoundLike[],
): AgendaEntry[] {
  const byId = new Map(rounds.map((r) => [r.id, r]));
  const linked = new Set<string>();
  const entries: AgendaEntry[] = blocks.map((block) => {
    const round = block.interviewRoundId
      ? (byId.get(block.interviewRoundId) ?? null)
      : null;
    if (round) linked.add(round.id);
    return {
      kind: 'block',
      key: `block-${block.id}`,
      at: block.plannedStart,
      end: block.plannedEnd,
      block,
      round,
    };
  });
  for (const round of rounds)
    if (!linked.has(round.id))
      entries.push({
        kind: 'round',
        key: `round-${round.id}`,
        at: round.scheduledStart,
        end: round.scheduledEnd,
        round,
      });
  return entries.sort((a, b) => +a.at - +b.at || a.key.localeCompare(b.key));
}

/** Earlier / Now / Later by time only; cancelled blocks sit apart. Other days get one list. */
export function groupAgenda(
  entries: AgendaEntry[],
  now: Date,
  isToday: boolean,
) {
  const cancelled = entries.filter(
    (e) => e.kind === 'block' && e.block.status === 'CANCELLED',
  );
  const live = entries.filter((e) => !cancelled.includes(e));
  if (!isToday) return { earlier: [], now: [], later: live, cancelled };
  // A finished block is Earlier and a running one is Now, whatever their planned time
  // (WI-066: a block done before its slot no longer reads as Later).
  const settled = (e: AgendaEntry) =>
    e.kind === 'block' && ['COMPLETED', 'SKIPPED'].includes(e.block.status);
  // Running, or paused with its slot still open (WI-067): both are Now.
  const running = (e: AgendaEntry) =>
    e.kind === 'block' &&
    (e.block.status === 'IN_PROGRESS' ||
      (e.block.status === 'PLANNED' &&
        e.block.sessions.length > 0 &&
        e.block.plannedEnd > now));
  return {
    earlier: live.filter(
      (e) => settled(e) || (!running(e) && entryEnd(e) <= now),
    ),
    now: live.filter(
      (e) => running(e) || (!settled(e) && e.at <= now && entryEnd(e) > now),
    ),
    later: live.filter((e) => !settled(e) && !running(e) && e.at > now),
    cancelled,
  };
}

/* ---------- Needs attention ---------- */

// The row types and builders are shared with Jobs and the Roadmap since WI-022.
export { type AttentionItem };

export type AttentionInput = {
  now: Date;
  zone: string;
  interviews: RoundLike[];
  jobs: {
    app: {
      id: string;
      company: string;
      nextAction: string | null;
      nextActionDate: Date | null;
    };
    reasons: Attention[];
  }[];
  roadmap: {
    id: string;
    title: string;
    section: string;
    nextRevisionAt: Date | null;
    dsaProblemId?: string | null;
    practiceRole?: string | null;
    roadmap: {
      id: string;
      title: string;
      key?: string | null;
      surface?: string | null;
    };
    /** Kept Grill Me cards on the item (WI-032). */
    cards?: number;
  }[];
  practice: {
    id: string;
    title: string;
    confidence: string;
    nextRevisionAt: Date | null;
  }[];
  notifications: {
    id: string;
    type: string;
    title: string;
    scheduledFor: Date;
    dedupeKey: string;
  }[];
  weeklyDue: boolean;
  /** WI-153: the areas that are on; an area that is off has no row (both on by default). */
  areas?: Areas;
  /** Today's blocks, so a reminder keyed on one reads as that block, not as a sentence. */
  blocks?: {
    id: string;
    title: string;
    plannedStart: Date;
    plannedEnd: Date;
    interviewRoundId?: string | null;
  }[];
};

/** The entity id a reminder was keyed on (`user:type:entity:occurrence`). */
export const notificationEntity = (dedupeKey: string) =>
  dedupeKey.split(':')[2] ?? '';

/**
 * The deduplicated attention queue in urgency order. Notes and goals are not attention.
 * A reminder merges into the row of the entity it was keyed on; unmatched reminders stay.
 */
export function attentionItems(given: AttentionInput): AttentionItem[] {
  const { now, zone } = given;
  const today = dayKey(now, zone);
  // An area that is off (WI-153) gives no row and takes no reminder into a row of its own.
  const areas = given.areas ?? ALL_AREAS;
  const hidden: string[] = hiddenNotificationTypes(areas);
  const input: AttentionInput = {
    ...given,
    interviews: areas.jobs ? given.interviews : [],
    jobs: areas.jobs ? given.jobs : [],
    practice: areas.practice ? given.practice : [],
    roadmap: areas.practice
      ? given.roadmap
      : given.roadmap.filter((i) => !inPractice(i)),
    notifications: given.notifications.filter((n) => !hidden.includes(n.type)),
  };
  const prep = interviewPrepRows(input.interviews, now, zone);
  const items: AttentionItem[] = [
    ...prep,
    ...jobAttentionRows(
      input.jobs,
      now,
      zone,
      new Set(prep.map((i) => i.id.slice('prep:'.length))),
    ),
    ...foldRevisionRows(
      practiceRevisionRows(input.practice, now, zone),
      {
        many: 'problems',
        label: 'Practice',
        href: '/dsa#revision-queue',
      },
      today,
    ),
    // Lessons shown in Practice fold into their own row, due there (WI-147).
    ...foldRevisionRows(
      roadmapRevisionRows(input.roadmap.filter(inPractice), now, zone),
      {
        many: 'lessons',
        label: 'Practice',
        href: '/dsa#due-today-heading',
      },
      today,
    ),
    ...foldRevisionRows(
      roadmapRevisionRows(
        input.roadmap.filter((i) => !inPractice(i)),
        now,
        zone,
      ),
      {
        many: 'roadmap items',
        label: 'Roadmap',
        href: '/roadmap#revision',
      },
      today,
    ),
    ...[revisionDeckRow(input.roadmap)].filter((r): r is AttentionItem => !!r),
  ];
  // Interview rows by round id (prep, result, upcoming) and follow-up rows by application
  // id: a reminder merges only into the row that is about the same action.
  const byRound = new Map<string, AttentionItem>();
  const followUpByApp = new Map<string, AttentionItem>();
  for (const item of items) {
    const [kind, id] = item.id.split(':');
    if (kind === 'prep' || kind === 'result' || kind === 'interview')
      byRound.set(id, item);
    if (kind === 'job') followUpByApp.set(id, item);
  }
  for (const n of input.notifications) {
    const entity = notificationEntity(n.dedupeKey);
    const host =
      n.type === 'INTERVIEW'
        ? byRound.get(entity)
        : n.type === 'JOB_FOLLOW_UP'
          ? followUpByApp.get(entity)
          : undefined;
    if (host) {
      host.notificationIds.push(n.id);
      continue;
    }
    const block =
      n.type === 'UPCOMING_BLOCK' || n.type === 'OVERDUE_TASK'
        ? input.blocks?.find((b) => b.id === entity)
        : undefined;
    if (block) {
      const round = block.interviewRoundId
        ? input.interviews.find((r) => r.id === block.interviewRoundId)
        : null;
      items.push({
        id: `notification:${n.id}`,
        source: 'notification',
        label: 'Reminder',
        title: blockTitle(block, round),
        context:
          n.type === 'OVERDUE_TASK'
            ? `Not recorded · ${hhmm(block.plannedStart, zone)}–${hhmm(block.plannedEnd, zone)}`
            : `Starts at ${hhmm(block.plannedStart, zone)}`,
        href: `#block-${block.id}`,
        tier: 3,
        due: +n.scheduledFor,
        notificationIds: [n.id],
      });
      continue;
    }
    items.push({
      id: `notification:${n.id}`,
      source: 'notification',
      label: 'Reminder',
      title: n.title,
      context:
        dayKey(n.scheduledFor, zone) === today
          ? 'Today'
          : weekdayDate(dayKey(n.scheduledFor, zone)),
      href: null,
      tier: 3,
      due: +n.scheduledFor,
      notificationIds: [n.id],
    });
  }
  if (input.weeklyDue)
    items.push({
      id: 'weekly',
      source: 'weekly',
      // WI-157: the week closes on Progress, from Sunday 17:00.
      label: 'Weekly review',
      title: 'Close the week',
      context: 'On Progress',
      href: '/progress',
      tier: 3,
      due: +now,
      notificationIds: [],
    });
  return sortAttention(items);
}
const ATTENTION_PAGE = 20;
export function attentionPage<T>(
  items: T[],
  page: number,
  size = ATTENTION_PAGE,
) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return {
    page: current,
    pages,
    items: items.slice((current - 1) * size, current * size),
  };
}

/**
 * The week so far as facts (WI-059): yesterday's blocks recorded against planned, and the
 * week's recorded time against planned time, Monday through today. A block counts as recorded
 * once it is completed or has a session. Counts only: never a streak, a score or a pace.
 */
export function recentFacts(input: {
  /** Live blocks from this Monday (or yesterday, if earlier) up to yesterday, with their day. */
  past: {
    day: string;
    status: string;
    plannedStart: Date;
    plannedEnd: Date;
    sessions: number;
    /** An interview's goal is never let go of. */
    interview?: boolean;
  }[];
  /** Today's blocks. */
  todayBlocks: { status: string; plannedStart: Date; plannedEnd: Date }[];
  /** Sessions that started this week, up to now. */
  sessions: { startedAt: Date; endedAt: Date | null }[];
  monday: string;
  yesterday: string;
  now: Date;
}) {
  const live = <T extends { status: string }>(b: T[]) =>
    b.filter((x) => x.status !== 'CANCELLED');
  const y = live(input.past).filter((b) => b.day === input.yesterday);
  const week = [
    ...live(input.past).filter((b) => b.day >= input.monday),
    ...live(input.todayBlocks),
  ];
  return {
    yesterday: y.length
      ? {
          planned: y.length,
          recorded: y.filter((b) => b.status === 'COMPLETED' || b.sessions > 0)
            .length,
        }
      : null,
    /** Yesterday's goals that "Let go" would still take: open, no time recorded, no interview. */
    canLetGo: y.filter(
      (b) => b.status === 'PLANNED' && b.sessions === 0 && !b.interview,
    ).length,
    week: {
      plannedMinutes: week.reduce(
        (n, b) => n + minutes(b.plannedStart, b.plannedEnd),
        0,
      ),
      recordedMinutes: input.sessions.reduce(
        (n, s) =>
          n +
          minutes(
            s.startedAt,
            s.endedAt && s.endedAt < input.now ? s.endedAt : input.now,
          ),
        0,
      ),
    },
  };
}
export type RecentFacts = ReturnType<typeof recentFacts>;
/**
 * Yesterday had goals, none was recorded and one is still open: Home offers to let them go.
 * Once they are let go (skipped) nothing is left to take, and the offer goes (2026-12-05).
 */
export const quietYesterday = (f: RecentFacts) =>
  !!f.yesterday && f.yesterday.recorded === 0 && f.canLetGo > 0;
/** "Yesterday: 0 of 3 blocks recorded · This week: 2h 15m recorded of 11h 45m planned". */
export function factsLine(f: RecentFacts) {
  return [
    f.yesterday
      ? `Yesterday: ${f.yesterday.recorded} of ${f.yesterday.planned} goal${f.yesterday.planned === 1 ? '' : 's'} recorded`
      : null,
    f.week.plannedMinutes || f.week.recordedMinutes
      ? `This week: ${formatDuration(f.week.recordedMinutes)} recorded of ${formatDuration(f.week.plannedMinutes)} planned`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A new block's times (WI-066): on today the first quarter hour from now where 30 minutes fit
 * beside the day's live blocks, so the form never offers a time already gone or taken; on
 * another day 09:00–10:00. Late at night it stops at 23:59.
 */
/**
 * Earlier, folded (WI-077): the rows already settled (done or skipped) fold into one line,
 * "Earlier · 2 done · 1h 10m recorded", so the day's open rows stay in view; a row that
 * still needs a decision stays open above the fold.
 */
export function earlierFold(entries: AgendaEntry[], now: Date) {
  const folded = entries.filter(
    (e) =>
      e.kind === 'block' &&
      ['done', 'skipped'].includes(blockResolution(e.block, now)),
  );
  const open = entries.filter((e) => !folded.includes(e));
  const blocks = folded.flatMap((e) => (e.kind === 'block' ? [e.block] : []));
  const done = blocks.filter((b) => b.status === 'COMPLETED').length;
  const skipped = blocks.length - done;
  const recorded = blocks.reduce((n, b) => n + recordedMinutes(b, now), 0);
  const label = folded.length
    ? [
        'Earlier',
        done ? `${done} done` : '',
        skipped ? `${skipped} skipped` : '',
        recorded ? `${formatDuration(recorded)} recorded` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return { open, folded, label };
}

export function nextSlot(
  now: Date,
  zone: string,
  day: string,
  busy: { start: Date; end: Date }[] = [],
) {
  if (day !== dayKey(now, zone)) return { start: '09:00', end: '10:00' };
  const local = (d: Date) => {
    const [h, m] = hhmm(d, zone).split(':').map(Number);
    return h * 60 + m;
  };
  // Busy ranges in the day's local minutes; one ending after midnight runs to the day's end.
  const taken = busy.map((b) => ({
    from: dayKey(b.start, zone) < day ? 0 : local(b.start),
    to: dayKey(b.end, zone) > day ? 24 * 60 : local(b.end),
  }));
  const late = 23 * 60 + 30;
  let start = Math.min(Math.ceil((local(now) + 1) / 15) * 15, late);
  const clash = (at: number) =>
    taken.find((t) => at < t.to && at + 30 > t.from);
  // A busy late evening may still leave the last quarter hour, or the minutes after the last
  // block (WI-068), so the form never suggests a time Save turns down when one is free.
  while (start < late + 15 && clash(start)) start += 15;
  const last = clash(start);
  if (last && last.to < 23 * 60 + 59 && !clash(last.to)) start = last.to;
  const end = Math.min(start + 30, 23 * 60 + 59);
  const clock = (n: number) =>
    `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  return { start: clock(start), end: clock(end) };
}

/**
 * "3 goals · 2 still ahead" on today or a coming day; on a past day what is left is a
 * decision, so "2 goals · 1 to decide" or "2 goals · all decided" (WI-098; the word is goal
 * since WI-152).
 */
export function planCountLine(
  blocks: { status: string; plannedEnd: Date }[],
  now: Date,
  past: boolean,
) {
  const live = blocks.filter((b) => b.status !== 'CANCELLED');
  // Only cancelled ones: say so instead of "0 goals · none left ahead" (WI-066).
  if (!live.length) return `Nothing planned · ${blocks.length} cancelled`;
  const count = `${live.length} goal${live.length === 1 ? '' : 's'}`;
  if (past) {
    const undecided = live.filter(
      (b) => b.status === 'PLANNED' || b.status === 'IN_PROGRESS',
    ).length;
    return `${count} · ${undecided ? `${undecided} to decide` : 'all decided'}`;
  }
  const ahead = live.filter(
    (b) =>
      b.status !== 'COMPLETED' && b.status !== 'SKIPPED' && b.plannedEnd > now,
  ).length;
  return `${count} · ${ahead ? `${ahead} still ahead` : 'none left ahead'}`;
}
/** "5 min", "1h", "5h 12m": the launcher's wait in the app's own duration words (WI-098). */
export function startsInLabel(start: Date, now: Date) {
  const m = Math.max(1, Math.round((+start - +now) / 60000));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
}
