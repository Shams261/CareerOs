import 'server-only';
/**
 * The attempt card (WI-103; WI-162, audit E): a practice attempt the owner describes. The card
 * never carries a guessed result: it asks Practice's own "How did it go?" and the owner's press
 * is the attempt (`quickAttemptIn`, once per request id). One card per problem in an answer.
 * Append-only: no Undo.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/server/db';
import { isTestNamed } from '@/lib/test-data';
import { quickAttemptIn } from '@/features/quicklog/service';
import { requestArgs, solvedOf } from '../request-domain';
import { refused, type CardHandler } from './card';

const result = z.enum(['YES', 'PARTIAL', 'NO']);

export const logAttempt: CardHandler = {
  async prepare({ user, card, shown }, raw) {
    const a = raw as { problemId: string; minutes?: number };
    if (
      shown.some(
        (c) =>
          c.kind === 'log_attempt' &&
          (c.args as { problemId?: string }).problemId === a.problemId,
      )
    )
      return refused(
        'That problem already has a card in this answer: one card per problem.',
      );
    const p = await db().dsaProblem.findFirst({
      where: { id: a.problemId, userId: user.id, hiddenAt: null },
      select: {
        title: true,
        difficulty: true,
        topic: { select: { name: true } },
      },
    });
    if (!p || isTestNamed(p.title))
      return refused('That problem is not in Practice.');
    return card(
      [
        `${p.title} · ${p.difficulty.toLowerCase()} · ${p.topic.name}`,
        ...(a.minutes ? [`${a.minutes} min`] : []),
        'How did it go? Your press records the attempt.',
      ],
      { requestId: randomUUID() },
      // Only what the owner said goes on the card; a guessed result never does.
      {
        problemId: a.problemId,
        ...(a.minutes ? { minutes: a.minutes } : {}),
      },
    );
  },
  async apply({ tx, user, now, input }, c) {
    const a = requestArgs.log_attempt.parse(c.args);
    // The owner's press; a card stored before WI-162 still carries the result it was made with.
    const chosen = result.safeParse((input as { result?: unknown })?.result);
    const picked = chosen.success
      ? chosen.data
      : a.solved
        ? solvedOf(a.solved)
        : null;
    if (!picked) throw new Error('Choose how it went.');
    await quickAttemptIn(
      tx,
      user,
      {
        problemId: a.problemId,
        requestId: c.snapshot.requestId ?? c.id,
        result: picked,
        // The quick attempt logs its minutes as a session; under five it keeps none.
        minutes: a.minutes && a.minutes >= 5 ? a.minutes : undefined,
      },
      now,
    );
    return null;
  },
};
