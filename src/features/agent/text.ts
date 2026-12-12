/**
 * Rumi's words on screen (WI-123: split from `domain.ts` so client code never bundles the
 * tool schemas). Pure; covered by tests/agent-domain.test.ts.
 */
import { AGENT_NAME } from './constants';
import { weekdayDate } from '@/lib/time';

/**
 * A piece of a line: plain, bold, inline code, or a link (`href` is always `https:`). The
 * renderer draws each as a React text node or element, never as HTML.
 */
export type Span = {
  text: string;
  bold: boolean;
  code?: true;
  href?: string;
};
export type TextBlock =
  | { type: 'p'; spans: Span[] }
  | { type: 'ul' | 'ol'; items: Span[][] }
  /** A fenced block, its lines as written (indentation kept). */
  | { type: 'code'; text: string };

/** A Markdown link to an `https:` address, or a bare `https:` address. */
const LINK =
  /\[([^\]\n]{1,200})\]\((https:\/\/[^\s()<>]{1,2000})\)|(https:\/\/[^\s<>()]*[^\s<>().,;:!?'"*])/g;
/** An ISO day in prose ("2026-11-17"), which the screen writes as "Tue 17 Nov" (WI-162). */
const ISO_DAY = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const validDay = (y: string, m: string, d: string) => {
  const t = new Date(Date.UTC(+y, +m - 1, +d));
  return (
    t.getUTCFullYear() === +y &&
    t.getUTCMonth() === +m - 1 &&
    t.getUTCDate() === +d
  );
};
/** Prose as the screen writes it: an ISO day becomes its weekday date. */
export const shownDates = (text: string) =>
  text.replace(ISO_DAY, (day, y: string, m: string, d: string) =>
    validDay(y, m, d) ? weekdayDate(day) : day,
  );

/** Plain or bold prose, its links found and its ISO days shown as the screen writes them. */
function prose(text: string, bold: boolean, out: Span[]) {
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > at)
      out.push({ text: shownDates(text.slice(at, m.index)), bold });
    out.push(
      m[2]
        ? { text: shownDates(m[1]), bold, href: m[2] }
        : { text: m[3], bold, href: m[3] },
    );
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: shownDates(text.slice(at)), bold });
}

/** `**bold**`, `inline code` and `https:` links; stray markers become plain text. */
function spans(line: string): Span[] {
  const out: Span[] = [];
  line.split(/`([^`\n]+)`/g).forEach((part, i) => {
    // Inside backticks the text stays as written: a code sample may hold a date.
    if (i % 2 === 1)
      return void out.push({ text: part, bold: false, code: true });
    part
      .replace(/`/g, '')
      .split(/\*\*(.+?)\*\*/g)
      .forEach((text, j) => {
        const clean = text.replace(/\*\*/g, '');
        if (clean) prose(clean, j % 2 === 1, out);
      });
  });
  return out.filter((s) => s.text);
}
/**
 * The model's text as paragraphs, lists and fenced code, nothing more. It never produces
 * HTML: React renders every span as text, so markup in a reply shows as characters, never as
 * elements. A fence that is still open (an answer on its way) runs to the end.
 */
export function renderText(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let para: string[] = [];
  let code: string[] | null = null;
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', spans: spans(para.join(' ')) });
    para = [];
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (code) {
      if (/^```\s*$/.test(line)) {
        blocks.push({ type: 'code', text: code.join('\n') });
        code = null;
      } else code.push(raw.replace(/\s+$/, ''));
      continue;
    }
    if (/^```/.test(line)) {
      flush();
      // "```x = 1```" on one line is a block of one line.
      const one = /^```(.*[^`].*)```$/.exec(line);
      if (one) blocks.push({ type: 'code', text: one[1].trim() });
      else code = [];
      continue;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (!line) {
      flush();
      continue;
    }
    if (bullet || numbered) {
      flush();
      const type = bullet ? 'ul' : 'ol';
      const item = spans((bullet ?? numbered)![1]);
      const last = blocks.at(-1);
      if (last && last.type === type) last.items.push(item);
      else blocks.push({ type, items: [item] });
      continue;
    }
    // A heading or a table row reads as a plain line.
    para.push(line.replace(/^#+\s*/, '').replace(/^\|(.*)\|$/, '$1'));
  }
  flush();
  if (code) blocks.push({ type: 'code', text: code.join('\n') });
  // A fence's common indentation is the answer's, not the code's.
  for (const b of blocks)
    if (b.type === 'code') {
      const lines = b.text.split('\n');
      const cut = Math.min(
        ...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length),
      );
      if (Number.isFinite(cut) && cut > 0)
        b.text = lines.map((l) => l.slice(cut)).join('\n');
      b.text = b.text.replace(/^\n+|\n+$/g, '');
    }
  return blocks.filter((b) => b.type !== 'code' || b.text);
}

/** What each read tool is called under an answer (WI-055); cards are not reads. */
export const READ_WORDS: Record<string, string> = {
  get_today: 'today',
  get_goals: 'your goals',
  get_schedule: 'your schedule',
  get_activity: 'recorded activity',
  get_roadmaps: 'roadmaps',
  get_practice: 'practice',
  get_jobs: 'jobs',
  get_patterns: 'your patterns',
  get_prep_docs: 'prep docs',
  find_problems: 'practice',
  find_items: 'roadmaps',
};

/**
 * "Read: today, roadmaps" under an answer, from the tools it used, in the order first used.
 * Null when the answer read nothing, so a reply from the conversation alone shows no line.
 */
export function readLine(tools: readonly string[]) {
  const words = [...new Set(tools.map((t) => READ_WORDS[t]).filter(Boolean))];
  return words.length ? `Read: ${words.join(', ')}` : null;
}

/** The progress line while an answer is on its way: the reads so far, or the first wait. */
export function readingLine(tools: readonly string[]) {
  const words = [...new Set(tools.map((t) => READ_WORDS[t]).filter(Boolean))];
  return words.length
    ? `${AGENT_NAME} is reading ${words.join(', ')}…`
    : `${AGENT_NAME} is reading your records…`;
}

/**
 * Rumi's changes made at once (ADR-030 class A; WI-162 Part 7 adds the daily verbs, decision
 * D2). `add_block` is retired (WI-162): answers stored before keep its receipt and Undo, so the
 * stored list keeps its name.
 */
export const WRITE_TOOLS = [
  'add_note',
  'rest_today',
  'add_goal',
  'start_goal',
  'finish_goal',
  'log_work',
  'move_goal',
  'add_application',
  'remember',
  // WI-162 (Part 8): the owner's one-off reminder.
  'set_reminder',
  'cancel_reminder',
] as const;
export const STORED_WRITE_TOOLS = [...WRITE_TOOLS, 'add_block'] as const;
export type WriteTool = (typeof WRITE_TOOLS)[number];
export type StoredWriteTool = (typeof STORED_WRITE_TOOLS)[number];
export const isWrite = (name: string): name is WriteTool =>
  (WRITE_TOOLS as readonly string[]).includes(name);
/** The words while a write runs (the progress line), and on the row under the answer. */
export const WRITE_WORDS: Record<StoredWriteTool, string> = {
  add_note: 'adding a note',
  add_block: 'adding a goal',
  rest_today: 'marking a rest day',
  add_goal: 'adding a goal',
  start_goal: 'starting',
  finish_goal: 'marking it done',
  log_work: 'logging the time',
  move_goal: 'moving the goal',
  add_application: 'adding the application',
  remember: 'keeping that in mind',
  set_reminder: 'setting the reminder',
  cancel_reminder: 'removing the reminder',
};
/** Where a change's receipt links to (WI-162, 3.2): the page that shows what changed. */
export const WRITE_LINKS: Record<
  StoredWriteTool,
  { href: string; label: string }
> = {
  add_note: { href: '/today', label: 'Open Home' },
  add_block: { href: '/calendar', label: 'Open Goal' },
  rest_today: { href: '/today', label: 'Open Home' },
  add_goal: { href: '/calendar', label: 'Open Goal' },
  start_goal: { href: '/focus', label: 'Open Focus' },
  finish_goal: { href: '/today', label: 'Open Home' },
  log_work: { href: '/today', label: 'Open Home' },
  move_goal: { href: '/calendar', label: 'Open Goal' },
  add_application: { href: '/jobs', label: 'Open Jobs' },
  remember: { href: '/settings#rumi-memory', label: 'Settings' },
  set_reminder: { href: '/today', label: 'Open Home' },
  cancel_reminder: { href: '/today', label: 'Open Home' },
};
/**
 * A change made at once, shown as a card instead (WI-162, 7.3 "Ask before changing anything",
 * and "What now?"'s Start): its eyebrow, its button and the receipt's word.
 */
export const WRITE_CARD_WORDS: Record<
  WriteTool,
  { eyebrow: string; apply: string; done: string }
> = {
  add_note: { eyebrow: 'Note', apply: 'Add note', done: 'Note added.' },
  rest_today: { eyebrow: 'Rest', apply: 'Rest today', done: 'Rest day.' },
  add_goal: { eyebrow: 'Goal', apply: 'Add goal', done: 'Goal added.' },
  start_goal: { eyebrow: 'Now', apply: 'Start', done: 'Started.' },
  finish_goal: { eyebrow: 'Goal', apply: 'Done', done: 'Done.' },
  log_work: { eyebrow: 'Log', apply: 'Log it', done: 'Logged.' },
  move_goal: { eyebrow: 'Move', apply: 'Move goal', done: 'Moved.' },
  add_application: {
    eyebrow: 'Jobs',
    apply: 'Add application',
    done: 'Added to Jobs.',
  },
  remember: {
    eyebrow: 'Rumi knows',
    apply: 'Keep it',
    done: 'Kept.',
  },
  set_reminder: {
    eyebrow: 'Reminder',
    apply: 'Set reminder',
    done: 'Reminder set.',
  },
  cancel_reminder: {
    eyebrow: 'Reminder',
    apply: 'Remove reminder',
    done: 'Reminder removed.',
  },
};

/**
 * What a card's receipt names (WI-167, T2-10): the card's first line; a held change's without
 * its verb, which the receipt's own word already says ("Started · Graphs", never "Started ·
 * Start: Graphs").
 */
export function receiptDetail(
  card: { kind: string; summary: readonly string[] },
  apply: string,
) {
  const first = card.summary[0];
  const held = card.kind === 'ask_first' || card.kind === 'offer_start';
  return held && first?.startsWith(`${apply}: `)
    ? first.slice(apply.length + 2)
    : first;
}

/** The words on a card. */
export const REQUEST_WORDS: Record<
  string,
  {
    eyebrow: string;
    apply: string;
    done: string;
    /** WI-162: said on the receipt of a change that cannot be undone. */
    final?: string;
  }
> = {
  move_block: { eyebrow: 'Move', apply: 'Move goal', done: 'Moved.' },
  // WI-162 (audit I): the app's one word for taking a goal away is Remove.
  delete_block: { eyebrow: 'Remove', apply: 'Remove goal', done: 'Removed.' },
  change_stage: {
    eyebrow: 'Stage',
    apply: 'Change stage',
    done: 'Stage changed.',
  },
  log_attempt: {
    eyebrow: 'Attempt',
    apply: 'Record attempt',
    done: 'Recorded.',
    final: 'This cannot be undone.',
  },
  write_review: {
    eyebrow: 'Review',
    apply: 'Save review',
    done: 'Review saved.',
  },
  mark_item: { eyebrow: 'Roadmap', apply: 'Mark item', done: 'Marked.' },
  add_application: {
    eyebrow: 'Jobs',
    apply: 'Add application',
    done: 'Added to Jobs.',
  },
  add_round: {
    eyebrow: 'Interview',
    apply: 'Add interview',
    done: 'Interview added.',
  },
  set_goal: { eyebrow: 'Target', apply: 'Set target', done: 'Target set.' },
  // WI-162 (Part 7): several goals for the week in one press, units of a counted goal, Start.
  add_goals: {
    eyebrow: 'This week',
    apply: 'Add to this week',
    done: 'Added to this week.',
  },
  add_units: {
    eyebrow: 'Goal',
    apply: 'Log it',
    done: 'Logged.',
    final: 'This cannot be undone.',
  },
  offer_start: { eyebrow: 'Now', apply: 'Start', done: 'Started.' },
  add_routine: {
    eyebrow: 'Routine',
    apply: 'Add routine',
    done: 'Routine added.',
  },
  // 7.3: a change Rumi would make at once, held for the owner's press; its words are the
  // change's own (`WRITE_CARD_WORDS`), these only name the kind.
  ask_first: { eyebrow: 'Change', apply: 'Do it', done: 'Done.' },
};

export type LinePart = 'morning' | 'midday' | 'evening';
