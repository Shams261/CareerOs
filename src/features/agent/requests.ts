import 'server-only';
/**
 * Rumi's bigger changes as one-press cards (WI-103, ADR-030 class B). `prepareRequest` reads
 * the target for the owner, refuses what cannot apply and builds the card's lines and the
 * snapshot it was made from; nothing changes. `applyRequest` loads the owner's answer, checks
 * the target again against the snapshot and applies it through the pages' own writers, all
 * in one owner lock, so a double press or a change in between applies nothing twice.
 * Covered by tests/agent-cards.test.ts and tests/rumi-security.test.ts.
 */
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { dayKey } from '@/lib/time';
import { locked, type ScheduleUser } from '@/server/lock';
import {
  readRequests,
  type ActionCard,
  type RequestKind,
} from './request-domain';
import { REQUEST_WORDS } from '@/features/agent/text';
import { CARDS } from './handlers';
import type { Prepared } from './handlers/card';
import { patchAnswer } from './metadata';
import { toolDef } from './registry';
import { AREAS, areasOf } from '@/features/areas/domain';
import { UserError } from '@/lib/action-error';

type Tx = Prisma.TransactionClient;

/**
 * Builds one card for the owner, or says why not. The model is told a card was shown and
 * that nothing changes until the owner presses it.
 */
export async function prepareRequest(
  user: ScheduleUser,
  kind: RequestKind,
  raw: Record<string, unknown>,
  now: Date,
  /** The cards this answer already made. */
  shown: readonly ActionCard[] = [],
): Promise<Prepared> {
  const zone = user.timezone,
    today = dayKey(now, zone);
  const card = (
    summary: string[],
    snapshot: Record<string, string | null>,
    args = raw,
  ) => ({
    result: {
      shown: true,
      note: 'Shown to the owner as a card. Nothing changes until they press it.',
    },
    card: {
      id: randomUUID(),
      kind,
      args,
      summary,
      snapshot,
      status: 'shown' as const,
    },
  });
  return CARDS[kind].prepare({ user, now, zone, today, card, shown }, raw);
}

/** Loads the owner's answer and its cards under the lock, with a save that keeps the rest. */
async function cardsOf(tx: Tx, user: ScheduleUser, messageId: string) {
  const message = await tx.agentMessage.findFirst({
    where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    select: { id: true, metadata: true },
  });
  if (!message) throw new Error('This answer no longer exists.');
  const cards = readRequests(message.metadata);
  // Only the cards are written back (WI-162, `patchAnswer`).
  const save = () => patchAnswer(tx, user, message.id, { requests: cards });
  return { cards, save };
}

/**
 * The owner's press on a card: checked again against its snapshot and applied through the
 * pages' writers in one owner lock. Returns what to say and whether Undo is offered.
 */
export async function applyRequest(
  user: ScheduleUser,
  messageId: string,
  requestId: string,
  now = new Date(),
  review?: unknown,
) {
  return locked(user.id, async (tx) => {
    const { cards, save } = await cardsOf(tx, user, messageId);
    const c = cards.find((x) => x.id === requestId);
    if (!c) throw new Error('This card no longer exists.');
    if (c.status === 'applied')
      throw new Error('This card is already applied.');
    if (c.status === 'dismissed') throw new Error('This card was dismissed.');
    // WI-162 (audit K): a card of an area switched off since it was made never applies.
    // A held change belongs to the area of the change it holds (WI-162, 7.3).
    const area = toolDef(
      c.kind === 'ask_first' ? String(c.args.tool) : c.kind,
    )?.area;
    if (area) {
      const flags = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { practiceOn: true, jobsOn: true },
      });
      if (!areasOf(flags)[area])
        throw new UserError(
          `${AREAS[area].label} is off. Turn it on in Settings → Areas.`,
        );
    }
    const undo = await applyIn(tx, user, c, now, review);
    c.status = 'applied';
    delete c.undone;
    if (undo) c.undo = undo;
    else delete c.undo;
    await save();
    return { kind: c.kind, undo: !!undo };
  });
}

async function applyIn(
  tx: Tx,
  user: ScheduleUser,
  c: ActionCard,
  now: Date,
  review: unknown,
): Promise<ActionCard['undo'] | null> {
  const zone = user.timezone;
  return CARDS[c.kind].apply(
    { tx, user, now, zone, today: dayKey(now, zone), input: review },
    c,
  );
}

export async function dismissRequest(
  user: ScheduleUser,
  messageId: string,
  requestId: string,
) {
  return locked(user.id, async (tx) => {
    const { cards, save } = await cardsOf(tx, user, messageId);
    const c = cards.find((x) => x.id === requestId);
    if (!c || c.status !== 'shown') throw new Error('This card is not open.');
    c.status = 'dismissed';
    await save();
  });
}

/**
 * Undo on an applied card: its stored undo runs (never one from the page), then the card is
 * open again, as a plan card is after its Undo. WI-162 (audit J): the undo is taken off the
 * card under the owner lock before it runs, so two presses run it once; a failed undo puts it
 * back.
 */
export async function undoRequest(
  user: ScheduleUser,
  messageId: string,
  requestId: string,
  run: (kind: string, payload: unknown) => Promise<string>,
) {
  const undo = await locked(user.id, async (tx) => {
    // Another owner's answer, or one that is gone, has nothing to undo.
    const own = await tx.agentMessage.count({
      where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    });
    if (!own) throw new Error('Nothing to undo on this card.');
    const { cards, save } = await cardsOf(tx, user, messageId);
    const c = cards.find((x) => x.id === requestId);
    if (!c || c.status !== 'applied' || !c.undo)
      throw new Error('Nothing to undo on this card.');
    const taken = c.undo;
    delete c.undo;
    await save();
    return taken;
  });
  let words: string;
  try {
    words = await run(undo.kind, undo.payload);
  } catch (error) {
    await locked(user.id, async (tx) => {
      const { cards, save } = await cardsOf(tx, user, messageId);
      const c = cards.find((x) => x.id === requestId);
      if (!c || c.status !== 'applied' || c.undo) return;
      c.undo = undo;
      await save();
    }).catch(() => undefined);
    throw error;
  }
  await locked(user.id, async (tx) => {
    const { cards, save } = await cardsOf(tx, user, messageId);
    const again = cards.find((x) => x.id === requestId);
    if (!again || again.status !== 'applied') return;
    again.status = 'shown';
    again.undone = true;
    // The reopened card applies against the records as they are after the Undo.
    await CARDS[again.kind].reopen?.(tx, user, again);
    await save();
  });
  return words;
}

/** The words after a press. */
export const appliedWords = (kind: RequestKind) => REQUEST_WORDS[kind].done;
