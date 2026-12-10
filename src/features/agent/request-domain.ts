/**
 * Rumi's bigger changes as one-press cards (WI-103, ADR-030 class B): pure rules. Rumi asks;
 * the card is checked when it is made and stored on the answer; only the owner's press
 * applies it, after the target is checked again under the owner lock against the snapshot
 * the card was made from. Covered by tests/agent-cards.test.ts.
 */
import { z } from 'zod';
import { interviewTypes } from '@/features/jobs/domain';
import { REQUEST_WORDS, WRITE_TOOLS } from './text';
import {
  WRITE_ARGS,
  WRITE_UNDO,
  applicationArgs,
  startGoalArgs,
} from './write-domain';

/** A routine's days, Sunday first, as the schedule numbers them (`getUTCDay`). */
export const ROUTINE_DAYS = [
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
] as const;
/** At most this many cards in one answer. */
export const REQUESTS_PER_ANSWER = 2;
const ID = z.string().min(1).max(60);
const DAY = z.iso.date();
const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const CONFIDENCE_WORDS = ['shaky', 'okay', 'solid'] as const;
export const SOLVED_WORDS = ['yes', 'partial', 'no'] as const;
/** The stages Rumi may name, as the Jobs page names them. */
const STAGE_ARGS = [
  'SAVED',
  'APPLIED',
  'RECRUITER_SCREEN',
  'ASSESSMENT',
  'TECHNICAL',
  'SYSTEM_DESIGN',
  'BEHAVIORAL',
  'FINAL',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
] as const;

export const requestArgs = {
  move_block: z
    .object({ blockId: ID, day: DAY, start: HHMM, end: HHMM })
    .strict(),
  delete_block: z.object({ blockId: ID }).strict(),
  change_stage: z
    .object({ applicationId: ID, stage: z.enum(STAGE_ARGS) })
    .strict(),
  // WI-162 (audit E): the owner chooses how it went on the card; Rumi no longer guesses it.
  // `confidence` and `solved` stay readable on cards stored before; the model is not told of them.
  log_attempt: z
    .object({
      problemId: ID,
      minutes: z.number().int().min(1).max(600).optional(),
      confidence: z.enum(CONFIDENCE_WORDS).optional(),
      solved: z.enum(SOLVED_WORDS).optional(),
    })
    .strict(),
  write_review: z
    .object({
      day: DAY,
      notes: z.string().trim().min(1).max(1000),
      blocker: z.string().trim().max(500).optional(),
      carryForward: z.string().trim().max(500).optional(),
      rating: z.number().int().min(1).max(5).optional(),
    })
    .strict(),
  // WI-118: four more cards.
  mark_item: z.object({ itemId: ID, mark: z.enum(['start', 'done']) }).strict(),
  // At once since WI-162; the card stays for answers stored before and for a likely duplicate.
  add_application: applicationArgs,
  add_round: z
    .object({
      applicationId: ID,
      type: z.enum(interviewTypes),
      day: DAY,
      start: HHMM,
      end: HHMM.optional(),
      title: z.string().trim().min(1).max(120).optional(),
    })
    .strict(),
  set_goal: z
    .object({
      title: z.string().trim().min(1).max(160),
      targetDate: DAY.optional(),
      targetRole: z.string().trim().min(1).max(120).optional(),
    })
    .strict(),
  // WI-162 (Part 7): the week's goals in one press, units of a counted goal, and Start.
  add_goals: z
    .object({
      goals: z
        .array(
          z
            .object({
              title: z.string().trim().min(1).max(160),
              day: DAY.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(7),
    })
    .strict(),
  add_units: z
    .object({ goalId: ID, count: z.number().int().min(1).max(1000) })
    .strict(),
  offer_start: startGoalArgs,
  // WI-162 (Part 8.2): a routine, on a card since it touches many days.
  add_routine: z
    .object({
      title: z.string().trim().min(1).max(160),
      days: z.array(z.enum(ROUTINE_DAYS)).min(1).max(7),
      start: HHMM,
      minutes: z.number().int().min(5).max(720),
      kind: z.string().trim().min(1).max(40).optional(),
    })
    .strict(),
  // 7.3 (D18): a change Rumi would make at once, held as a card for the owner's press.
  ask_first: z
    .object({
      tool: z.enum(WRITE_TOOLS),
      args: z.record(z.string(), z.unknown()),
    })
    .strict(),
} as const;
export type RequestKind = keyof typeof requestArgs;
// The card words live in text.ts (client-safe); every kind must have them.
const _cardWords: Record<RequestKind, unknown> = REQUEST_WORDS;
void _cardWords;
const REQUEST_KINDS = Object.keys(requestArgs) as RequestKind[];
/** The undo each kind leaves once applied; an attempt has none (attempts are append-only). */
export const REQUEST_UNDO = {
  move_block: 'restore-block-slot',
  delete_block: 'restore-block',
  change_stage: 'restore-stage',
  log_attempt: null,
  write_review: 'unreview-day',
  mark_item: 'restore-roadmap-state',
  add_application: 'remove-application',
  add_round: 'remove-round',
  set_goal: 'remove-goal',
  add_goals: 'remove-added-goals',
  add_units: null,
  offer_start: 'cancel-start',
  add_routine: 'remove-routine',
  // The held change's own undo (`WRITE_UNDO`), checked by `undoOf`.
  ask_first: null,
} as const satisfies Record<RequestKind, string | null>;
/**
 * Kinds a stored answer may carry that no card tool makes (WI-162): a held change (7.3), and an
 * application, which is made at once now and shown as a card only for a likely duplicate.
 */
export const STORED_ONLY_KINDS = ['ask_first', 'add_application'] as const;
/** The undo a card of this kind leaves once applied. */
const undoOf = (c: { kind: RequestKind; args: Record<string, unknown> }) =>
  c.kind === 'ask_first'
    ? WRITE_UNDO[c.args.tool as keyof typeof WRITE_UNDO]
    : REQUEST_UNDO[c.kind];

/** Yes, partial, no as the stored outcome (a card stored before WI-162 carries one). */
export const solvedOf = (w: (typeof SOLVED_WORDS)[number]) =>
  w === 'yes' ? 'YES' : w === 'partial' ? 'PARTIAL' : 'NO';
/** The attempt rule Practice applies: on your own needs Okay or Solid, otherwise not Solid. */
export const attemptFits = (
  confidence: (typeof CONFIDENCE_WORDS)[number],
  solved: (typeof SOLVED_WORDS)[number],
) => (solved === 'yes' ? confidence !== 'shaky' : confidence !== 'solid');

const undoSchema = z
  .object({ kind: z.string().min(1).max(40), payload: z.unknown() })
  .strict();
const requestSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(REQUEST_KINDS as [RequestKind, ...RequestKind[]]),
    args: z.record(z.string(), z.unknown()),
    summary: z.array(z.string().max(300)).max(6),
    snapshot: z.record(z.string(), z.string().nullable()),
    status: z.enum(['shown', 'applied', 'dismissed']),
    undo: undoSchema.optional(),
    /** WI-162: applied once, then undone (the card is open again). */
    undone: z.boolean().optional(),
  })
  .strict();
export type ActionCard = z.infer<typeof requestSchema>;
/** A card as the page gets it: everything but the stored undo. */
export type CardView = Omit<ActionCard, 'undo'> & { canUndo: boolean };

/**
 * The cards stored on an answer, in full (for the server). Anything malformed, with arguments
 * its kind does not accept or an undo its kind does not leave, reads as nothing.
 */
export function readRequests(raw: unknown): ActionCard[] {
  const list =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).requests
      : undefined;
  return (Array.isArray(list) ? list : []).flatMap((x) => {
    const r = requestSchema.safeParse(x);
    if (!r.success) return [];
    if (!requestArgs[r.data.kind].safeParse(r.data.args).success) return [];
    // A held change carries the change's own arguments, parsed as the change parses them.
    if (
      r.data.kind === 'ask_first' &&
      !WRITE_ARGS[r.data.args.tool as keyof typeof WRITE_ARGS].safeParse(
        r.data.args.args,
      ).success
    )
      return [];
    if (r.data.undo && r.data.undo.kind !== undoOf(r.data)) return [];
    return [r.data];
  });
}
/** The cards for the page, without their undo payloads. */
export const cardViews = (raw: unknown): CardView[] =>
  readRequests(raw).map(({ undo, ...card }) => ({
    ...card,
    canUndo: card.status === 'applied' && !!undo,
  }));

/** The review fields as the owner edits them on the card (the draft is only a start). */
export const reviewFields = z.object({
  notes: z.string().trim().min(1, 'Write a line first.').max(2000),
  blocker: z.string().trim().max(500).default(''),
  carryForward: z.string().trim().max(500).default(''),
  rating: z
    .union([z.literal(''), z.coerce.number().int().min(1).max(5)])
    .default(''),
});
