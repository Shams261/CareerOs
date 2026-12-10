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
import { FIND_LIMIT, WRITE_ARGS, WRITE_UNDO, findArgs } from './write-domain';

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
      'The owner’s week as Home and Goal show it, Monday to Sunday: each goal with its goalId, kind, day, times (with blockId), done or not, progress for a counted goal, and why it cannot change when it cannot; today’s goals in Home’s order, with or without a time; what is on now or next; the week’s line exactly as Progress says it; the owner’s reminders still to ring (with reminderId); and, while Jobs is on, the application steps due this week. Read it before naming, starting, finishing or moving a goal, and for “how am I doing this week?” or “what reminders do I have?”.',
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
    describe: `Propose up to ${PROPOSAL_BLOCKS} study goals for one day from today to six days ahead (a day in next week included). Nothing is added: the owner sees a card and only their press adds the goals; for next week not prepared yet, the press prepares it from the routines first. Read the day first (get_schedule). Each goal needs a reason from the records, such as "Technical: 0 min in 5 days". Never for this week's goals: those are add_goals.`,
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
    args: WRITE_ARGS.add_note,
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
    name: 'rest_today',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.rest_today,
    idArgs: [],
    describe:
      'Mark today as a rest day: evening check-ins stop for today. Use only when the owner says they are resting today.',
    undo: { kind: WRITE_UNDO.rest_today },
    refresh: WRITE_PAGES,
    brief: 'today as a rest day',
  }),
  // WI-162 (Part 7, decision D2): the day's verbs, at once with Undo, through the services
  // Home's buttons call. `add_block` is retired: `add_goal` adds a goal with or without a time.
  tool({
    name: 'add_goal',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.add_goal,
    idArgs: [],
    describe:
      'Add one goal the owner names, at once, for today or a later day, with a start time only when they said one (without one it waits on its day). Never make up its title or its kind: when the owner gave no title, ask for it first. A full week (seven goals), a clash or a passed day is refused in words: say so and offer a choice.',
    hints: {
      title: 'The owner’s words for the goal',
      day: 'YYYY-MM-DD, today or later; leave out for today',
      start: 'HH:MM, 24-hour, only if they said a time',
      minutes: 'Only if they said how long',
      kind: 'Only if they named a kind, such as DSA',
    },
    undo: { kind: WRITE_UNDO.add_goal },
    refresh: WRITE_PAGES,
    brief: 'one goal they name, for today or a later day',
  }),
  tool({
    name: 'start_goal',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.start_goal,
    idArgs: ['goalId', 'blockId', 'problemId', 'itemId'],
    describe:
      'Start a session now, at once: a goal (goalId from get_goals), a time on today’s list (blockId from get_goals, such as what is on or next), a problem or a lesson, or with only a title something new ("25 minutes of DSA"). The owner can cancel it for one minute. A running session is refused: say which and that Focus has it.',
    hints: {
      goalId: 'The goalId from get_goals',
      blockId: 'The blockId from get_goals',
      problemId: 'The problemId from find_problems',
      itemId: 'The itemId from find_items',
      title: 'Only for something new with no goal',
      minutes: 'How long, if they said (25 otherwise)',
      kind: 'Only if they named a kind',
    },
    undo: { kind: WRITE_UNDO.start_goal },
    refresh: WRITE_PAGES,
    brief: 'starting a session now',
  }),
  tool({
    name: 'finish_goal',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.finish_goal,
    idArgs: ['goalId'],
    describe:
      'Mark one of the owner’s own goals done, at once (goalId from get_goals), with the minutes only if they said them. A counted goal takes units on add_units; a problem’s or a roadmap item’s goal is recorded there (offer log_attempt or mark_item).',
    hints: {
      goalId: 'The goalId from get_goals',
      minutes: 'Only if they said how long it took',
    },
    undo: { kind: WRITE_UNDO.finish_goal },
    refresh: WRITE_PAGES,
    brief: 'a goal done',
  }),
  tool({
    name: 'log_work',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.log_work,
    idArgs: [],
    describe:
      'Log work the owner already did, at once: what, how many minutes (5 to 600), the kind only if they named one, and when it ended if they said (now otherwise). Time that overlaps recorded time is refused: say which.',
    hints: {
      title: 'What they worked on, in their words',
      minutes: 'How many minutes',
      kind: 'Only if they named a kind',
      endedAt: 'HH:MM today, only if they said when it ended',
    },
    undo: { kind: WRITE_UNDO.log_work },
    refresh: WRITE_PAGES,
    brief: 'work already done, with its minutes',
  }),
  tool({
    name: 'move_goal',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.move_goal,
    idArgs: ['goalId'],
    describe:
      'Move one goal (goalId from get_goals) to a later day of its week, at once; its time keeps its clock time and what was done today stays on today. Into next week, tell the owner to use Move on Goal. To change only the time within a day, use the move card.',
    hints: {
      goalId: 'The goalId from get_goals',
      day: 'YYYY-MM-DD, a later day of the same week',
    },
    undo: { kind: WRITE_UNDO.move_goal },
    refresh: WRITE_PAGES,
    brief: 'a goal to a later day of its week',
  }),
  tool({
    name: 'add_application',
    cls: 'write',
    area: 'jobs',
    args: WRITE_ARGS.add_application,
    idArgs: [],
    describe:
      'Add a job application the owner tells you about, at once: company and role, saved or applied, and the day applied if they said. The same company and role is refused (it is in Jobs); the same company with another role comes back as a card for the owner to press.',
    hints: { appliedOn: 'YYYY-MM-DD, if they said' },
    undo: { kind: WRITE_UNDO.add_application },
    refresh: CARD_PAGES,
    brief: 'a new job application',
  }),
  tool({
    name: 'remember',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.remember,
    idArgs: [],
    describe:
      'Keep a line in "Rumi knows" at once, when the owner asks you to remember something about themselves ("remember that I study best before 9", "yaad rakhna ki…"). Their words, short. Refused while "Rumi knows" is off in Settings.',
    hints: {
      text: 'What to remember, in their words (200 characters at most)',
    },
    undo: { kind: WRITE_UNDO.remember },
    refresh: ['/rumi', '/settings'],
    brief: 'a line in "Rumi knows"',
  }),
  // WI-162 (Part 8, D3, D10, D19): the owner's one-off reminder, in their words.
  tool({
    name: 'set_reminder',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.set_reminder,
    idArgs: [],
    describe:
      'Set a one-off reminder at once, in the owner’s words ("call the recruiter"), in a number of minutes from now or at a day and a local time; it rings on their devices and shows in the bell, even in quiet hours. A reminder that repeats ("every day at 9") is a routine: say so and offer add_routine. Refused in words: a passed time, more than 30 days ahead, 20 already waiting, or their reminders switched off.',
    hints: {
      words: 'What to remind them of, in their words',
      minutes: 'Minutes from now, if they said "in N minutes"',
      day: 'YYYY-MM-DD, with time, if they said a day or a clock time',
      time: 'HH:MM, 24-hour, local',
    },
    undo: { kind: WRITE_UNDO.set_reminder },
    refresh: WRITE_PAGES,
    brief: 'a one-off reminder in their words',
  }),
  tool({
    name: 'cancel_reminder',
    cls: 'write',
    area: null,
    args: WRITE_ARGS.cancel_reminder,
    idArgs: ['reminderId'],
    describe:
      'Remove one waiting reminder at once (reminderId from get_goals). One that already rang is refused.',
    hints: { reminderId: 'The reminderId from get_goals' },
    undo: { kind: WRITE_UNDO.cancel_reminder },
    refresh: WRITE_PAGES,
    brief: 'removing a waiting reminder',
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
  // WI-162 (Part 7): several goals for this week in one press, units of a counted goal, and
  // "What now?"'s Start, which waits for the owner's press.
  tool({
    name: 'add_goals',
    cls: 'card',
    area: null,
    args: requestArgs.add_goals,
    idArgs: [],
    describe:
      'Card: several goals for this week at once ("is hafte ke teen goal set karo: A, B, C"), each with a day only if they said one. The week lists seven at most. One press adds them all; one Undo removes them.',
    hints: {
      'goals[].title': 'The owner’s words for the goal',
      'goals[].day': 'YYYY-MM-DD this week, only if they said a day',
    },
    undo: { kind: REQUEST_UNDO.add_goals },
    refresh: CARD_PAGES,
    brief: 'this week’s goals, several in one press',
  }),
  tool({
    name: 'add_units',
    cls: 'card',
    area: null,
    args: requestArgs.add_units,
    idArgs: ['goalId'],
    describe:
      'Card: units done on a counted goal ("+1 on my reading goal", "2 problems ho gaye"), goalId from get_goals. Units cannot be undone; the card says so.',
    hints: {
      goalId: 'The goalId from get_goals',
      count: 'How many they did',
    },
    undo: {
      none: 'Units on a counted goal are append-only (ADR-036): the card says so.',
    },
    refresh: CARD_PAGES,
    brief: 'units done on a counted goal',
  }),
  tool({
    name: 'add_routine',
    cls: 'card',
    area: null,
    args: requestArgs.add_routine,
    idArgs: [],
    describe:
      'Card: a routine that repeats ("every morning at 7 for DSA", "roz subah 7 baje"): its title, the days of the week, the start time, how many minutes, and a kind only if they said one. The card says which planned days it joins and which it skips because the time is taken; one press adds it, Undo removes it and its untouched goals. Changing or deleting a routine is on Goal → Routines.',
    hints: {
      title: 'The owner’s words, such as "DSA"',
      days: 'Every day is all seven; weekdays are mon to fri',
      start: 'HH:MM, 24-hour, local',
      minutes: 'How long, if they said (60 otherwise)',
      kind: 'Only if they named a kind',
    },
    undo: { kind: REQUEST_UNDO.add_routine },
    refresh: CARD_PAGES,
    brief: 'a routine that repeats on chosen days',
  }),
  tool({
    name: 'offer_start',
    cls: 'card',
    area: null,
    args: requestArgs.offer_start,
    idArgs: ['goalId', 'blockId', 'problemId', 'itemId'],
    describe:
      'Card with one button, Start, for "what should I do now?": the one thing that is on or next (from get_goals), else the first open goal of the week, else the current study’s next problem. Nothing starts until the owner presses it.',
    hints: {
      goalId: 'The goalId from get_goals',
      blockId: 'The blockId from get_goals',
      problemId: 'The problemId from a read',
      itemId: 'The itemId from a read',
      title: 'Only for something new',
      minutes: 'How long, if they said',
      kind: 'Only if they named a kind',
    },
    undo: { kind: REQUEST_UNDO.offer_start },
    refresh: CARD_PAGES,
    brief: 'one thing to start, which they press',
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
  const def = BY_NAME.get(name);
  for (const key of def?.idArgs ?? []) {
    const v = args[key];
    // WI-162 (Part 7): an optional id left out names nothing (Start takes one of four).
    if (v === undefined && def!.args.shape[key]?.safeParse(undefined).success)
      continue;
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
