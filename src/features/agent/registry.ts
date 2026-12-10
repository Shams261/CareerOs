/**
 * Rumi's tools in one list (WI-162, ADR-042). Each tool is declared once: its class, its area,
 * its arguments (Zod; the model's JSON schema is derived from them), the arguments that name a
 * record, what the model is told, the undo it leaves and the pages its change refreshes.
 * `TOOL_ARGS`, `TOOLS`, the per-area lists and the "read it first" check are derived from here.
 * The handlers that run a tool are server code in `handlers/` and `tools.ts`; the words on
 * screen stay in the client-safe `text.ts`. Pure; covered by tests/agent-registry.test.ts.
 */
import { z } from 'zod';
import { ALL_AREAS, type Areas } from '@/features/areas/domain';
import { PROPOSAL_BLOCKS, proposeArgs } from './plan-domain';
import { REQUEST_UNDO, requestArgs } from './request-domain';
import {
  BLOCK_MAX_MINUTES,
  FIND_LIMIT,
  WRITE_UNDO,
  blockArgs,
  findArgs,
  noteArgs,
  restArgs,
} from './write-domain';

/** How far tools look: the schedule up to 14 days at a time, activity up to 28 days back. */
export const SCHEDULE_SPAN = 14;
export const ACTIVITY_DAYS = 28;

/**
 * read: runs at once and changes nothing. write: a change made at once inside the answer, with
 * Undo under it. card: a change the owner applies with one press. plan: the plan card, which
 * adds several goals to one day on the owner's press.
 */
export type ToolClass = 'read' | 'write' | 'card' | 'plan';
/** The undo a change leaves, or why it has none. */
type Undo = { kind: string } | { none: string };

type ToolDef<N extends string = string, C extends ToolClass = ToolClass> = {
  name: N;
  cls: C;
  /** The area the tool belongs to (WI-153): while it is off the model is not told of it. */
  area: keyof Areas | null;
  args: z.ZodObject;
  /** The arguments that name a record; each must come from a read in the conversation. */
  idArgs: readonly string[];
  /** What the model is told the tool does. */
  describe: string;
  /** A description per argument, by path (`blocks[].title` for an array's items). */
  hints?: Record<string, string>;
  /** Arguments kept only to read what was stored before; the model is not told of them. */
  hidden?: readonly string[];
  /** For a change: its undo, or why it has none. */
  undo?: Undo;
  /** For a change: the pages to refresh once it is made. */
  refresh?: readonly string[];
  /** For a change: what it does in a few words, for the prompt's list of changes (WI-162). */
  brief?: string;
};
const tool = <const N extends string, const C extends ToolClass>(
  d: ToolDef<N, C>,
) => d;

const noArgs = z.object({}).strict();
const DAY = z.iso.date();
const HHMM_HINT = 'HH:MM, 24-hour, local';
const END_HINT = 'HH:MM, 24-hour, same day';
/** What a card's press refreshes (WI-103). */
const CARD_PAGES = [
  '/rumi',
  '/today',
  '/calendar',
  '/jobs',
  '/dsa',
  '/review',
] as const;
/** What a change made inside an answer refreshes (WI-102). */
const WRITE_PAGES = ['/today', '/calendar'] as const;

/** Every tool, in the fixed order the model is told of them (the cached prefix, WI-143). */
export const TOOL_DEFS = [
  tool({
    name: 'get_today',
    cls: 'read',
    area: null,
    args: noArgs,
    idArgs: [],
    describe:
      'Today: the local time, each timed goal with its time, kind, title (study and job goals and the goals the owner added; the rest of the routine only as busy) and state, recorded minutes, a running session, and whether today is a rest day or closed. For the week’s goals, goals without a time and goal ids, read get_goals.',
  }),
  tool({
    name: 'get_goals',
    cls: 'read',
    area: null,
    args: noArgs,
    idArgs: [],
    describe:
      'The owner’s week as Home and Goal show it, Monday to Sunday: each goal with its goalId, kind, day, times (with blockId), done or not, progress for a counted goal, and why it cannot change when it cannot; today’s goals in Home’s order, with or without a time; what is on now or next; the week’s line exactly as Progress says it; and, while Jobs is on, the application steps due this week. Read it before naming, starting, finishing or moving a goal, and for “how am I doing this week?”.',
  }),
  tool({
    name: 'get_schedule',
    cls: 'read',
    area: null,
    args: z.object({ from: DAY, to: DAY }).strict(),
    idArgs: [],
    describe: `Planned goals per day between two dates (YYYY-MM-DD, at most ${SCHEDULE_SPAN} days, from 28 days back to 14 ahead), with their state.`,
    hints: { from: 'First day, YYYY-MM-DD', to: 'Last day, YYYY-MM-DD' },
  }),
  tool({
    name: 'get_activity',
    cls: 'read',
    area: null,
    args: z
      .object({
        days: z.number().int().min(1).max(ACTIVITY_DAYS).optional(),
        thisWeek: z.boolean().optional(),
      })
      .strict(),
    idArgs: [],
    describe: `Recorded study per kind and day for the last N days (1–${ACTIVITY_DAYS}), or with thisWeek true for the owner's week from Monday to today (use that for "this week"): the owner's study kinds, total minutes per kind (0 when none), the last day each kind was recorded, minutes per day, study goal titles with their state, and roadmap items marked done per roadmap.`,
    hints: {
      days: 'How many days back, today included',
      thisWeek: 'True for Monday to today instead of days',
    },
  }),
  tool({
    name: 'get_roadmaps',
    cls: 'read',
    area: null,
    args: noArgs,
    idArgs: [],
    describe:
      'Each roadmap shared with the assistant: items done and left, in progress, the next item, whether its revision is on, and items due for revision. With revision off nothing on it is ever due and Done starts no revision; with it on, Done starts revisions 3, 7 and 14 days later, which the owner marks.',
  }),
  tool({
    name: 'get_practice',
    cls: 'read',
    area: 'practice',
    args: noArgs,
    idArgs: [],
    describe:
      'Practice problems: counts by confidence (Shaky, Okay, Solid), due for revision, and the last 10 attempts.',
  }),
  tool({
    name: 'get_jobs',
    cls: 'read',
    area: 'jobs',
    args: noArgs,
    idArgs: [],
    describe:
      'Active job applications (company, role, stage as the screen shows it, next action date, the interview formats of the loop) and upcoming interview rounds with their type, whether AI is allowed, and their prep items. Practise the formats of the next interviews first.',
  }),
  tool({
    name: 'get_patterns',
    cls: 'read',
    area: null,
    args: noArgs,
    idArgs: [],
    describe:
      'The owner’s patterns over the last 28 days: the three-hour window with the most recorded study, and recorded minutes as a share of planned per kind. Use them to plan realistic times and lengths.',
  }),
  tool({
    name: 'get_prep_docs',
    cls: 'read',
    area: 'jobs',
    args: noArgs,
    idArgs: [],
    describe:
      'The latest interview prep doc per application (up to three): company, role, the day it was written, its topics and its seven-day plan, each with the owner’s matching roadmap items and problems.',
  }),
  tool({
    name: 'find_problems',
    cls: 'read',
    area: 'practice',
    args: findArgs,
    idArgs: [],
    describe: `Up to ${FIND_LIMIT} of the owner's practice problems whose title contains the words, with their topic, difficulty and confidence.`,
    hints: { text: 'Words from the title, such as "two sum"' },
  }),
  tool({
    name: 'find_items',
    cls: 'read',
    area: null,
    args: findArgs,
    idArgs: [],
    describe: `Up to ${FIND_LIMIT} items of the owner's roadmaps whose title contains the words, with their roadmap, section and status. An item that follows Practice is marked by recording an attempt on its problem instead.`,
    hints: { text: 'Words from the item title, such as "two pointers"' },
  }),
  tool({
    name: 'propose_blocks',
    cls: 'plan',
    area: null,
    args: proposeArgs,
    idArgs: [],
    describe: `Propose up to ${PROPOSAL_BLOCKS} study goals for one day from today to six days ahead (a day in next week included). Nothing is added: the owner sees a card and only their press adds the goals; for next week not prepared yet, the press prepares it from the routines first. Read the day first (get_schedule). Each goal needs a reason from the records, such as "Technical: 0 min in 5 days". Never for this week's goals (the list on Goal): those you cannot set.`,
    hints: {
      day: 'YYYY-MM-DD, today to six days ahead',
      'blocks[].title': 'Short, such as "Graphs: BFS practice"',
      'blocks[].kind': 'A study kind the owner uses, such as DSA or Technical',
      'blocks[].start': HHMM_HINT,
      'blocks[].end': END_HINT,
      'blocks[].reason': 'One short line from the records',
    },
    undo: { kind: 'cancel-blocks' },
    refresh: ['/rumi', '/today', '/calendar'],
    brief: 'several goals for one day, as a card',
  }),
  // WI-102 (ADR-030 class A): small changes at once; the owner has Undo under the answer.
  tool({
    name: 'add_note',
    cls: 'write',
    area: null,
    args: noteArgs,
    idArgs: [],
    describe:
      'Add a note to the owner’s notes on Home, in their own words. Use only when the owner asks to note or remember something for themselves.',
    hints: {
      body: 'The note, as the owner said it (500 characters at most)',
    },
    undo: { kind: WRITE_UNDO.add_note },
    refresh: WRITE_PAGES,
    brief: 'their words as a note on Home',
  }),
  tool({
    name: 'add_block',
    cls: 'write',
    area: null,
    args: blockArgs,
    idArgs: [],
    describe: `Add one goal to a day, in free time from today to this Sunday, ${BLOCK_MAX_MINUTES / 60} hours at most, starting later than now. Use only when the owner asks for that one goal; read the day first. A clash or a passed time is refused and nothing is added: then offer times with propose_blocks.`,
    hints: {
      day: 'YYYY-MM-DD, today to this Sunday',
      title: 'Short, such as "Graphs: BFS practice"',
      kind: 'A kind the owner uses, such as DSA or Technical',
      start: HHMM_HINT,
      end: END_HINT,
    },
    undo: { kind: WRITE_UNDO.add_block },
    refresh: WRITE_PAGES,
    brief: 'one goal in free time, today to this Sunday',
  }),
  tool({
    name: 'rest_today',
    cls: 'write',
    area: null,
    args: restArgs,
    idArgs: [],
    describe:
      'Mark today as a rest day: evening check-ins stop for today. Use only when the owner says they are resting today.',
    undo: { kind: WRITE_UNDO.rest_today },
    refresh: WRITE_PAGES,
    brief: 'today as a rest day',
  }),
  // WI-103 (ADR-030 class B): a card each; only the owner's press applies it.
  tool({
    name: 'move_block',
    cls: 'card',
    area: null,
    args: requestArgs.move_block,
    idArgs: ['blockId'],
    describe:
      'Card: move one study or job goal (by the id from get_today or get_schedule) to a free time from today to this Sunday. The owner presses Move goal.',
    hints: {
      blockId: 'The goal id from a read',
      day: 'YYYY-MM-DD, today to this Sunday',
      start: HHMM_HINT,
      end: END_HINT,
    },
    undo: { kind: REQUEST_UNDO.move_block },
    refresh: CARD_PAGES,
    brief: 'moving a goal, today to this Sunday',
  }),
  tool({
    name: 'delete_block',
    cls: 'card',
    area: null,
    args: requestArgs.delete_block,
    idArgs: ['blockId'],
    describe:
      'Card: remove one study or job goal (by the id from a read), with any recorded time on it. The owner presses Remove goal; Undo brings it back.',
    hints: { blockId: 'The goal id from a read' },
    undo: { kind: REQUEST_UNDO.delete_block },
    refresh: CARD_PAGES,
    brief: 'removing a goal',
  }),
  tool({
    name: 'change_stage',
    cls: 'card',
    area: 'jobs',
    args: requestArgs.change_stage,
    idArgs: ['applicationId'],
    describe:
      'Card: change one application’s stage (by the applicationId from get_jobs). The owner presses Change stage.',
    hints: { applicationId: 'The applicationId from get_jobs' },
    undo: { kind: REQUEST_UNDO.change_stage },
    refresh: CARD_PAGES,
    brief: "an application's stage",
  }),
  tool({
    name: 'log_attempt',
    cls: 'card',
    area: 'practice',
    args: requestArgs.log_attempt,
    idArgs: ['problemId'],
    describe:
      "Card: a practice attempt the owner describes (problemId from find_problems or get_practice). The card asks how it went (on my own, with hints, needed the solution) and the owner's press records it; never say how it went for them. One card per problem. Attempts cannot be undone.",
    hints: {
      problemId: 'The problemId from a read',
      minutes: 'Only if the owner said how long it took',
    },
    hidden: ['confidence', 'solved'],
    undo: { none: 'Attempts are append-only (ADR-034).' },
    refresh: CARD_PAGES,
    brief: 'a practice attempt the owner describes',
  }),
  tool({
    name: 'write_review',
    cls: 'card',
    area: null,
    args: requestArgs.write_review,
    idArgs: [],
    describe:
      'Card: a draft of a day’s review (today or earlier, without a review yet) from what the owner told you; they edit it on the card and press Save review.',
    hints: {
      day: 'YYYY-MM-DD, today or earlier',
      notes: 'What happened, in the owner’s words, two or three sentences',
      blocker: 'What got in the way, if they said',
      carryForward: 'What carries to tomorrow, if they said',
    },
    undo: { kind: REQUEST_UNDO.write_review },
    refresh: CARD_PAGES,
    brief: "a draft of a day's review",
  }),
  // WI-118: four more cards, each applied only by the owner's press, each with Undo.
  tool({
    name: 'mark_item',
    cls: 'card',
    area: null,
    args: requestArgs.mark_item,
    idArgs: ['itemId'],
    describe:
      'Card: mark one roadmap item started or done (itemId from find_items). Not for an item that follows Practice. The owner presses Mark item.',
    undo: { kind: REQUEST_UNDO.mark_item },
    refresh: CARD_PAGES,
    brief: 'a roadmap item started or done; find it with find_items',
  }),
  tool({
    name: 'add_application',
    cls: 'card',
    area: 'jobs',
    args: requestArgs.add_application,
    idArgs: [],
    describe:
      'Card: add a job application the owner tells you about: company and role, saved or applied, and the day applied if they said. The owner presses Add application.',
    hints: { appliedOn: 'YYYY-MM-DD, if they said' },
    undo: { kind: REQUEST_UNDO.add_application },
    refresh: CARD_PAGES,
    brief: 'a new job application',
  }),
  tool({
    name: 'add_round',
    cls: 'card',
    area: 'jobs',
    args: requestArgs.add_round,
    idArgs: ['applicationId'],
    describe:
      'Card: add an interview round to an application (applicationId from get_jobs or the page), with its type, day and local start time, and the end if they said. The owner presses Add interview.',
    hints: {
      day: 'YYYY-MM-DD',
      start: HHMM_HINT,
      end: 'HH:MM, if they said',
      title: 'A short name, if they gave one',
    },
    undo: { kind: REQUEST_UNDO.add_round },
    refresh: CARD_PAGES,
    brief: 'an interview on an application',
  }),
  tool({
    name: 'set_goal',
    cls: 'card',
    area: null,
    args: requestArgs.set_goal,
    idArgs: [],
    describe:
      'Card: the Target the owner states (their big dated aim), with its date and role if they said. The owner presses Set target.',
    hints: {
      targetDate: 'YYYY-MM-DD, if they said',
      targetRole: 'The role, if they said',
    },
    undo: { kind: REQUEST_UNDO.set_goal },
    refresh: CARD_PAGES,
    brief: 'the owner’s Target',
  }),
] as const;

type Defs = (typeof TOOL_DEFS)[number];
export type ToolName = Defs['name'];
/** The names of one class of tool. */
export type ToolsOf<C extends ToolClass> = Extract<Defs, { cls: C }>['name'];
export const TOOL_NAMES = TOOL_DEFS.map((d) => d.name) as ToolName[];
const BY_NAME = new Map<string, ToolDef>(TOOL_DEFS.map((d) => [d.name, d]));
/** The declaration of one tool, or undefined for a name the registry does not hold. */
export const toolDef = (name: string): ToolDef | undefined => BY_NAME.get(name);
export const isTool = (name: string): name is ToolName => BY_NAME.has(name);
/** The class of a tool the registry holds. */
export const toolClass = (name: ToolName): ToolClass => BY_NAME.get(name)!.cls;
/** Each tool's arguments; anything else the model sends is refused, never guessed at. */
export const TOOL_ARGS = Object.fromEntries(
  TOOL_DEFS.map((d) => [d.name, d.args]),
) as { [D in Defs as D['name']]: D['args'] };

/**
 * The changes of one class the model may make with these areas, as "name (what it does)", in
 * the registry's order: the prompt's list of changes is derived from here (WI-162).
 */
export const changesOf = (cls: 'write' | 'card', a: Areas = ALL_AREAS) =>
  TOOL_DEFS.filter((d) => d.cls === cls && toolOn(d.name, a)).map(
    (d) => `${d.name} (${(d as ToolDef).brief})`,
  );

/** Whether a tool may be offered and run with these areas (WI-153). */
export const toolOn = (name: ToolName, a: Areas = ALL_AREAS) => {
  const area = BY_NAME.get(name)?.area;
  return !area || a[area];
};

/**
 * The first id argument the model names without having read it, or null. The model may only
 * name records it saw in this conversation's reads; anything else is refused unread.
 */
export function unseenId(
  name: string,
  args: Record<string, unknown>,
  seen: ReadonlySet<string>,
) {
  for (const key of BY_NAME.get(name)?.idArgs ?? []) {
    const v = args[key];
    if (typeof v !== 'string' || !seen.has(v)) return key;
  }
  return null;
}

/** The pages to refresh after these tools changed something, in their declared order. */
export const refreshFor = (names: readonly string[]) => [
  ...new Set(names.flatMap((n) => BY_NAME.get(n)?.refresh ?? [])),
];

type Json = Record<string, unknown>;
/**
 * The model's schema for one tool, derived from its Zod arguments. Only the keywords the
 * provider needs are kept (never `$schema`, `format`, `pattern` or lengths), in a fixed key
 * order, so the tools array is the same bytes from one release to the next unless a tool
 * changes (tests/agent-registry.test.ts holds its snapshot).
 */
function modelSchema(
  node: Json,
  hints: Record<string, string>,
  path = '',
  hidden: readonly string[] = [],
): Json {
  if (node.type === 'object') {
    const props = (node.properties ?? {}) as Record<string, Json>;
    const at = (k: string) => (path ? `${path}.${k}` : k);
    const shown = (k: string) => !hidden.includes(at(k));
    return {
      type: 'object',
      additionalProperties: false,
      required: ((node.required as string[] | undefined) ?? []).filter(shown),
      properties: Object.fromEntries(
        Object.entries(props)
          .filter(([k]) => shown(k))
          .map(([k, v]) => [k, modelSchema(v, hints, at(k), hidden)]),
      ),
    };
  }
  if (node.type === 'array')
    return {
      type: 'array',
      ...('minItems' in node ? { minItems: node.minItems } : {}),
      ...('maxItems' in node ? { maxItems: node.maxItems } : {}),
      items: modelSchema(node.items as Json, hints, `${path}[]`, hidden),
    };
  return {
    type: node.type,
    ...(hints[path] ? { description: hints[path] } : {}),
    ...('enum' in node ? { enum: node.enum } : {}),
    ...('minimum' in node ? { minimum: node.minimum } : {}),
    ...('maximum' in node ? { maximum: node.maximum } : {}),
  };
}

/** What the model is told it can call, in the registry's order. */
export const TOOLS = TOOL_DEFS.map((d) => ({
  type: 'function' as const,
  function: {
    name: d.name,
    description: d.describe,
    parameters: modelSchema(
      z.toJSONSchema(d.args, { io: 'input' }) as Json,
      (d as ToolDef).hints ?? {},
      '',
      (d as ToolDef).hidden,
    ),
  },
}));
