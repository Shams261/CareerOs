/**
 * Rumi's small writes (WI-102, ADR-030 class A): pure rules. A write runs at once inside the
 * answer, through the existing owner-scoped services, and leaves an action on the answer
 * with a persistent Undo. Covered by tests/agent-writes-domain.test.ts.
 */
import { z } from 'zod';
import { reminderArgs } from '@/features/notifications/own-reminder-domain';
import {
  STORED_WRITE_TOOLS,
  type StoredWriteTool,
  type WriteTool,
} from './text';

/** At most this many writes in one answer, and in the owner's day across answers. */
export const WRITES_PER_ANSWER = 2;
/** WI-162 (Part 7): 60 a day now that the day's verbs are changes (was 20). */
export const WRITES_PER_DAY = 60;
/** No write in the last rounds of an answer, so a change is always followed by its words. */
export const WRITE_FREE_ROUNDS = 2;
/** How many ids an answer keeps as "seen" for the answers after it. */
export const SEEN_MAX = 300;
/** `find_problems` returns at most this many problems. */
export const FIND_LIMIT = 8;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const noteArgs = z
  .object({ body: z.string().trim().min(1).max(500) })
  .strict();
export const restArgs = z.object({}).strict();
// WI-162 (Part 7): the daily verbs. A kind only when the owner said one (never a guess).
const ID = z.string().min(1).max(60);
const KIND = z.string().trim().min(1).max(40);
export const addGoalArgs = z
  .object({
    title: z.string().trim().min(1).max(160),
    day: z.iso.date().optional(),
    start: HHMM.optional(),
    minutes: z.number().int().min(5).max(600).optional(),
    kind: KIND.optional(),
  })
  .strict();
export const startGoalArgs = z
  .object({
    goalId: ID.optional(),
    blockId: ID.optional(),
    problemId: ID.optional(),
    itemId: ID.optional(),
    title: z.string().trim().min(1).max(160).optional(),
    minutes: z.number().int().min(5).max(180).optional(),
    kind: KIND.optional(),
  })
  .strict();
export const finishGoalArgs = z
  .object({ goalId: ID, minutes: z.number().int().min(5).max(600).optional() })
  .strict();
export const logWorkArgs = z
  .object({
    title: z.string().trim().min(1).max(160),
    minutes: z.number().int().min(5).max(600),
    kind: KIND.optional(),
    endedAt: HHMM.optional(),
  })
  .strict();
export const moveGoalArgs = z
  .object({ goalId: ID, day: z.iso.date() })
  .strict();
export const rememberArgs = z
  .object({ text: z.string().trim().min(1).max(200) })
  .strict();
/** WI-162 (Part 8): the owner's reminder, set and removed. */
export const cancelReminderArgs = z
  .object({ reminderId: z.string().min(1).max(60) })
  .strict();
/** An application, at once since WI-162 (the card of WI-118 keeps the same arguments). */
export const applicationArgs = z
  .object({
    company: z.string().trim().min(1).max(120),
    role: z.string().trim().min(1).max(160),
    stage: z.enum(['SAVED', 'APPLIED']).optional(),
    appliedOn: z.iso.date().optional(),
  })
  .strict();
/** Each change's arguments: the registry tells the model of them, a held card parses them. */
export const WRITE_ARGS = {
  add_note: noteArgs,
  rest_today: restArgs,
  add_goal: addGoalArgs,
  start_goal: startGoalArgs,
  finish_goal: finishGoalArgs,
  log_work: logWorkArgs,
  move_goal: moveGoalArgs,
  add_application: applicationArgs,
  remember: rememberArgs,
  set_reminder: reminderArgs,
  cancel_reminder: cancelReminderArgs,
} as const;
const _writeArgs: Record<WriteTool, z.ZodType> = WRITE_ARGS;
void _writeArgs;
export const findArgs = z
  .object({ text: z.string().trim().min(2).max(60) })
  .strict();

/** The keys under which a read sends a record's id. */
const ID_KEYS = new Set([
  'id',
  'problemId',
  'applicationId',
  'roundId',
  // WI-118: roadmap items from find_items.
  'itemId',
  // WI-162 (Part 6): a goal and its timed occurrence from get_goals.
  'goalId',
  'blockId',
  // WI-162 (Part 8): a waiting reminder from get_goals.
  'reminderId',
]);
/** Every id a read returned, wherever it sits in the result. */
export function collectIds(value: unknown, into = new Set<string>()) {
  if (Array.isArray(value)) for (const v of value) collectIds(v, into);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (ID_KEYS.has(k) && typeof v === 'string' && v.length <= 60)
        into.add(v);
      else collectIds(v, into);
    }
  return into;
}
/** A copy of a read without its ids, for prompts that never need them (Rumi's line). */
export function withoutIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutIds);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !ID_KEYS.has(k))
        .map(([k, v]) => [k, withoutIds(v)]),
    );
  return value;
}
/** Why a write cannot run now, or null: the round, the answer's cap and the day's cap. */
export function writeRefusal({
  round,
  maxRounds,
  inAnswer,
  today,
}: {
  round: number;
  maxRounds: number;
  inAnswer: number;
  today: number;
}) {
  if (round > maxRounds - WRITE_FREE_ROUNDS)
    return 'No more changes in this answer. Say what is done so far.';
  if (inAnswer >= WRITES_PER_ANSWER)
    return `At most ${WRITES_PER_ANSWER} changes in one answer. Say what is done; the owner can ask again.`;
  if (today >= WRITES_PER_DAY)
    return `${WRITES_PER_DAY} changes today already. Tell the owner where to make this one in Silsila.`;
  return null;
}

/** Minutes between two clock times on one day. */
export const spanMinutes = (start: string, end: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return m(end) - m(start);
};

const undoSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('remove-note'),
    payload: z.object({ id: z.string().min(1) }).strict(),
  }),
  // Answers stored before WI-162 undo a goal Rumi added by cancelling it.
  z.object({
    kind: z.literal('cancel-block'),
    payload: z.object({ id: z.string().min(1) }).strict(),
  }),
  // WI-162 (audit J): Undo removes the goal Rumi added, while nobody has touched it.
  z.object({
    kind: z.literal('remove-added-block'),
    payload: z
      .object({ id: z.string().min(1), version: z.string().min(1) })
      .strict(),
  }),
  z.object({
    kind: z.literal('clear-rest-day'),
    payload: z.object({ day: z.iso.date() }).strict(),
  }),
  // WI-162 (Part 7): the daily verbs' undos; `restore` checks each payload strictly again.
  ...(
    [
      'remove-added-goals',
      'cancel-start',
      'reopen-goal',
      'remove-logged-work',
      'move-goal-back',
      'remove-application',
      'remove-memory',
      'remove-reminder',
      'restore-reminder',
    ] as const
  ).map((kind) =>
    z.object({
      kind: z.literal(kind),
      payload: z.record(z.string(), z.unknown()),
    }),
  ),
]);
/** One change Rumi made in an answer, kept on the answer with its Undo. */
const actionSchema = z
  .object({
    id: z.string().min(1),
    tool: z.enum(STORED_WRITE_TOOLS),
    label: z.string().min(1).max(60),
    detail: z.string().max(600),
    undo: undoSchema,
    status: z.enum(['done', 'undone']),
    /** WI-162 (D18): Undo is "Cancel" and runs only until this instant (a Start's minute). */
    until: z.iso.datetime().optional(),
  })
  .strict();
export type WriteAction = z.infer<typeof actionSchema>;
/** The undo kind each write leaves; anything else in stored metadata is never run. */
export const WRITE_UNDO = {
  add_note: 'remove-note',
  add_block: 'remove-added-block',
  rest_today: 'clear-rest-day',
  add_goal: 'remove-added-goals',
  start_goal: 'cancel-start',
  finish_goal: 'reopen-goal',
  log_work: 'remove-logged-work',
  move_goal: 'move-goal-back',
  add_application: 'remove-application',
  remember: 'remove-memory',
  set_reminder: 'remove-reminder',
  cancel_reminder: 'restore-reminder',
} as const satisfies Record<StoredWriteTool, WriteAction['undo']['kind']>;
/** Undo kinds an answer stored before WI-162 may still carry, for the same tool. */
const EARLIER_UNDO: Partial<
  Record<StoredWriteTool, WriteAction['undo']['kind'][]>
> = {
  add_block: ['cancel-block'],
};
/** A stored action may be undone only with the undo its own tool leaves. */
export const undoMatches = (a: WriteAction) =>
  WRITE_UNDO[a.tool] === a.undo.kind ||
  !!EARLIER_UNDO[a.tool]?.includes(a.undo.kind);
/** The actions stored on an answer; anything malformed or mismatched reads as nothing. */
export function readActions(raw: unknown): WriteAction[] {
  const list =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).actions
      : undefined;
  return (Array.isArray(list) ? list : []).flatMap((x) => {
    const r = actionSchema.safeParse(x);
    return r.success && undoMatches(r.data) ? [r.data] : [];
  });
}

/**
 * The answer kept when the model stops after a change was made (WI-145): the change already
 * happened, so the answer still records it and carries its Undo, in plain words.
 */
export const cutShortReply = (actions: WriteAction[]) =>
  `Done so far: ${actions.map((a) => a.label).join('; ')}. The rest of the answer did not come through, so ask again for it. Undo is on the card below.`;
