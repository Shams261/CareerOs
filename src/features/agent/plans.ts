import 'server-only';
/**
 * Rumi plans (WI-041, ADR-024). A proposal is only a card: it is checked against the day when
 * Rumi makes it and stored with the answer. Add to plan re-checks every block under the owner
 * lock and writes them all or none, as manual blocks ("Added for this day"); Undo cancels
 * them. "Rumi knows" suggestions work the same way. Covered by tests/agent-plans.test.ts.
 */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import type { Prisma } from '@/generated/prisma/client';
import { dayBounds, dayKey } from '@/lib/time';
import { isTestNamed } from '@/lib/test-data';
import {
  generateInTransaction,
  generateThroughSunday,
} from '@/features/schedule/service';
import { locked, type ScheduleUser } from '@/server/lock';
import { saveBlockIn } from '@/features/schedule/editing';
import { routineOccurrence } from '@/features/schedule/domain';
import { weekDays } from '@/lib/day';
import { goalVisible, titleVisible } from './domain';
import { AGENT_NAME } from '@/features/agent/constants';
import { keepLineIn } from './memory-service';
import {
  checkBlocks,
  planAhead,
  preparesWeek,
  readMetadata,
  takenLabel,
  type ProposeArgs,
  type Proposal,
} from './plan-domain';
import { addable } from '@/features/agent/card-rules';
import { patchAnswer } from './metadata';
import { studyKinds } from './tools';
import { addGoalsLabel } from './words';

type Tx = Prisma.TransactionClient;

/** The day's blocks as conflicts, named only as far as Rumi may see them. */
export async function takenOn(
  client: Pick<Tx, 'timeBlock'>,
  userId: string,
  day: string,
  zone: string,
  study: string[],
) {
  const bounds = dayBounds(day, zone);
  const rows = await client.timeBlock.findMany({
    where: {
      dailyPlan: { userId },
      status: { not: 'CANCELLED' },
      plannedStart: { lt: bounds.end },
      plannedEnd: { gt: bounds.start },
    },
    select: {
      title: true,
      category: true,
      weekGoalId: true,
      plannedStart: true,
      plannedEnd: true,
    },
  });
  return rows.map((r) => ({
    start: r.plannedStart,
    end: r.plannedEnd,
    label: takenLabel(r, goalVisible(r, study) && !isTestNamed(r.title), zone),
  }));
}

/**
 * The routines' blocks a day would get once its week is prepared (WI-116), as conflicts: a
 * card for next week is checked against them before the press prepares the week.
 */
async function routinesOn(
  userId: string,
  day: string,
  zone: string,
  study: string[],
) {
  const routines = await db().routineBlock.findMany({
    where: { userId, enabled: true },
    select: {
      title: true,
      category: true,
      weekdays: true,
      startLocal: true,
      endLocal: true,
      enabled: true,
    },
  });
  return routines.flatMap((r) => {
    const at = routineOccurrence(r, day, zone);
    if (!at) return [];
    return [
      {
        start: at.plannedStart,
        end: at.plannedEnd,
        label: takenLabel(
          {
            title: r.title,
            plannedStart: at.plannedStart,
            plannedEnd: at.plannedEnd,
          },
          titleVisible(r.category, study) && !isTestNamed(r.title),
          zone,
        ),
      },
    ];
  });
}

/** The kinds the owner already uses, so a proposal keeps their spelling. */
export async function knownKinds(userId: string, study: string[]) {
  const rows = await db().routineBlock.findMany({
    where: { userId },
    select: { category: true },
    distinct: ['category'],
  });
  return [...new Set([...rows.map((r) => r.category), ...study])];
}

/**
 * `propose_blocks`: checks a day's proposed blocks and returns what the model is told and
 * the proposal to store. Days outside today to Sunday are refused; the week is generated
 * first so routine blocks count as taken.
 */
export async function proposeBlocks(
  user: ScheduleUser,
  args: ProposeArgs,
  now: Date,
  /** The week draft (WI-107) plans next week, already prepared from the routines. */
  opts: { window?: { first: string; last: string } } = {},
): Promise<{ result: unknown; proposal?: Proposal }> {
  const today = dayKey(now, user.timezone);
  const window = opts.window ?? planAhead(today);
  if (args.day < window.first || args.day > window.last)
    return {
      result: {
        error: `${AGENT_NAME} plans only ${window.first} to ${window.last}.`,
      },
    };
  await generateThroughSunday(user, today);
  const study = await studyKinds(user.id);
  // A day in next week that is not planned yet: its routines count, and the card says the
  // press prepares the week first (ADR-031).
  const planned = !!(await db().dailyPlan.findFirst({
    where: {
      userId: user.id,
      date: new Date(args.day),
      generatedAt: { not: null },
    },
    select: { id: true },
  }));
  const prepares = preparesWeek(today, args.day, planned);
  const [taken, known, routines] = await Promise.all([
    takenOn(db(), user.id, args.day, user.timezone, study),
    knownKinds(user.id, study),
    prepares
      ? routinesOn(user.id, args.day, user.timezone, study)
      : Promise.resolve([]),
  ]);
  taken.push(...routines);
  const blocks = checkBlocks(
    args.day,
    args.blocks,
    taken,
    now,
    user.timezone,
    known,
  );
  const proposal: Proposal = {
    id: randomUUID(),
    day: args.day,
    blocks,
    status: 'shown',
    ...(prepares ? { prepares } : {}),
  };
  // WI-162 (audit I): the button's own words, so Rumi names the one the owner sees.
  const button = addGoalsLabel(
    blocks.filter((b) => !b.conflict).length,
    !!prepares,
  );
  return {
    proposal,
    result: {
      shown: true,
      day: args.day,
      ...(prepares
        ? {
            preparesWeek: `${prepares}: ${button} prepares this week from the routines first`,
          }
        : {}),
      goals: blocks.map((b) => ({
        title: b.title,
        time: `${b.start}–${b.end}`,
        ...(b.conflict ? { wontBeAdded: b.conflict } : { ok: true }),
      })),
      note: `Shown to the owner as a card. Nothing is added until they press ${button}.`,
    },
  };
}

/** Loads one of the owner's answers and its cards, for a change under the lock. */
async function answerOf(tx: Tx, user: ScheduleUser, messageId: string) {
  const message = await tx.agentMessage.findFirst({
    where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    select: { id: true, metadata: true },
  });
  if (!message) throw new Error('This answer no longer exists.');
  const base =
    message.metadata && typeof message.metadata === 'object'
      ? (message.metadata as Record<string, unknown>)
      : {};
  const meta = readMetadata(base);
  // Only the plans and suggestions are written back (WI-162, `patchAnswer`).
  const save = () =>
    patchAnswer(tx, user, message.id, {
      proposals: meta.proposals,
      suggestions: meta.suggestions,
    });
  return { meta, save };
}

/**
 * Add to plan: every block of the proposal is checked again against the day as it is now,
 * and written only if all of them still fit. Anything that changed stops the whole plan.
 */
export async function applyProposal(
  user: ScheduleUser,
  messageId: string,
  proposalId: string,
  now = new Date(),
  /** Positions in the card the owner removed before adding (WI-058). */
  skip: readonly number[] = [],
  /** Times the owner changed on the card, and blocks they added to it (WI-107). */
  changes: {
    edits?: { i: number; start: string; end: string }[];
    extra?: { title: string; kind: string; start: string; end: string }[];
  } = {},
) {
  const study = await studyKinds(user.id);
  return locked(user.id, async (tx) => {
    const { meta, save } = await answerOf(tx, user, messageId);
    const p = meta.proposals.find((x) => x.id === proposalId);
    if (!p) throw new Error('This plan no longer exists.');
    if (p.status === 'applied') throw new Error('This plan is already added.');
    if (p.status === 'dismissed') throw new Error('This plan was dismissed.');
    const edited = p.blocks.map((b, i) => {
      const e = changes.edits?.find((x) => x.i === i);
      return e ? { ...b, start: e.start, end: e.end } : b;
    });
    const blocks = [
      ...addable({ ...p, blocks: edited }, skip),
      ...(changes.extra ?? []).map((x) => ({ ...x, reason: 'Added by you' })),
    ];
    if (!blocks.length) throw new Error('Nothing in this plan can be added.');
    if (p.day < dayKey(now, user.timezone))
      throw new Error('This plan is for a day that has passed.');
    // A card for next week prepares that whole week from the routines first, as Prepare next
    // week would (ADR-031); every day of it is idempotent, so a prepared week is untouched.
    if (p.prepares)
      for (const day of weekDays(p.day))
        await generateInTransaction(tx, user, day);
    else await generateInTransaction(tx, user, p.day);
    const taken = await takenOn(tx, user.id, p.day, user.timezone, study);
    const again = checkBlocks(p.day, blocks, taken, now, user.timezone, []);
    const changed = again.find((b) => b.conflict);
    if (changed)
      throw new Error(
        `Your day changed since ${AGENT_NAME} proposed this (${changed.start}–${changed.end}: ${changed.conflict}). Nothing was added. Ask ${AGENT_NAME} again.`,
      );
    const ids: string[] = [];
    for (const b of blocks) {
      const saved = await saveBlockIn(
        tx,
        user,
        {
          title: b.title,
          category: b.kind,
          description: '',
          priority: 2,
          day: p.day,
          endDay: p.day,
          startLocal: b.start,
          endLocal: b.end,
        },
        false,
      );
      ids.push(saved.id);
    }
    p.status = 'applied';
    delete p.undone;
    p.blockIds = ids;
    await save();
    return { day: p.day, ids };
  });
}

export async function dismissProposal(
  user: ScheduleUser,
  messageId: string,
  proposalId: string,
) {
  return locked(user.id, async (tx) => {
    const { meta, save } = await answerOf(tx, user, messageId);
    const p = meta.proposals.find((x) => x.id === proposalId);
    if (!p || p.status !== 'shown') throw new Error('This plan is not open.');
    p.status = 'dismissed';
    await save();
  });
}

/** After Undo cancelled the added goals, the card offers its Add again. */
export async function reopenProposal(
  user: ScheduleUser,
  messageId: string,
  proposalId: string,
) {
  await locked(user.id, async (tx) => {
    const { meta, save } = await answerOf(tx, user, messageId);
    const p = meta.proposals.find((x) => x.id === proposalId);
    if (!p || p.status !== 'applied') return;
    p.status = 'shown';
    p.undone = true;
    delete p.blockIds;
    await save();
  });
}

/** Keep or dismiss a "Rumi knows" suggestion; keeping writes the owner's line. */
export async function answerSuggestion(
  user: ScheduleUser,
  messageId: string,
  suggestionId: string,
  keep: boolean,
) {
  return locked(user.id, async (tx) => {
    const { meta, save } = await answerOf(tx, user, messageId);
    const s = meta.suggestions.find((x) => x.id === suggestionId);
    if (!s || s.status !== 'shown')
      throw new Error('This suggestion is not open.');
    // A kept suggestion is a Rumi line like any other since WI-100 (dedupe, caps).
    if (keep)
      await keepLineIn(
        tx,
        user,
        {
          text: s.text,
          kind: 'PREFERENCE',
          source: 'RUMI',
          expiresAt: null,
          messageId,
        },
        new Date(),
      );
    s.status = keep ? 'kept' : 'dismissed';
    await save();
  });
}
