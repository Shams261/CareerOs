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
import { db } from '@/server/db';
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
  return CARDS[kind].prepare({ user, now, zone, today, card }, raw);
}

/** Loads the owner's answer and its cards under the lock, with a save that keeps the rest. */
async function cardsOf(tx: Tx, user: ScheduleUser, messageId: string) {
  const message = await tx.agentMessage.findFirst({
    where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    select: { id: true, metadata: true },
  });
  if (!message) throw new Error('This answer no longer exists.');
  const base =
    message.metadata && typeof message.metadata === 'object'
      ? (message.metadata as Record<string, unknown>)
      : {};
  const cards = readRequests(base);
  const save = () =>
    tx.agentMessage.update({
      where: { id: message.id },
      data: { metadata: { ...base, requests: cards } as Prisma.InputJsonValue },
    });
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
    const undo = await applyIn(tx, user, c, now, review);
    c.status = 'applied';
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
    { tx, user, now, zone, today: dayKey(now, zone), review },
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
 * open again, as a plan card is after its Undo.
 */
export async function undoRequest(
  user: ScheduleUser,
  messageId: string,
  requestId: string,
  run: (kind: string, payload: unknown) => Promise<string>,
) {
  const message = await db().agentMessage.findFirst({
    where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    select: { metadata: true },
  });
  const c = message
    ? readRequests(message.metadata).find((x) => x.id === requestId)
    : null;
  if (!c || c.status !== 'applied' || !c.undo)
    throw new Error('Nothing to undo on this card.');
  const words = await run(c.undo.kind, c.undo.payload);
  await locked(user.id, async (tx) => {
    const { cards, save } = await cardsOf(tx, user, messageId);
    const again = cards.find((x) => x.id === requestId);
    if (!again || again.status !== 'applied') return;
    again.status = 'shown';
    delete again.undo;
    // The reopened card applies against the records as they are after the Undo.
    await CARDS[again.kind].reopen?.(tx, user, again);
    await save();
  });
  return words;
}

/** The words after a press. */
export const appliedWords = (kind: RequestKind) => REQUEST_WORDS[kind].done;
