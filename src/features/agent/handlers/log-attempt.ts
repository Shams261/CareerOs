import 'server-only';
/** The attempt card (WI-103): a practice attempt the owner describes. Append-only: no Undo. */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { isTestNamed } from '@/lib/test-data';
import { recordAttemptIn } from '@/features/dsa/service';
import {
  attemptFits,
  confidenceOf,
  requestArgs,
  solvedOf,
} from '../request-domain';
import { refused, type CardHandler } from './card';

export const logAttempt: CardHandler = {
  async prepare({ user, card }, raw) {
    const a = raw as {
      problemId: string;
      confidence: 'shaky' | 'okay' | 'solid';
      solved: 'yes' | 'partial' | 'no';
      minutes?: number;
    };
    if (!attemptFits(a.confidence, a.solved))
      return refused(
        'Solved on their own needs okay or solid; with hints or the solution, shaky or okay. Ask the owner.',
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
    const solved = {
      yes: 'Solved on my own',
      partial: 'With hints',
      no: 'Needed the solution',
    }[a.solved];
    return card(
      [
        `${p.title} · ${p.difficulty.toLowerCase()} · ${p.topic.name}`,
        [
          solved,
          a.confidence[0].toUpperCase() + a.confidence.slice(1),
          a.minutes ? `${a.minutes} min` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        'Attempts stay as recorded: there is no Undo.',
      ],
      { requestId: randomUUID() },
    );
  },
  async apply({ tx, user, now }, c) {
    const a = requestArgs.log_attempt.parse(c.args);
    await recordAttemptIn(
      tx,
      user,
      {
        problemId: a.problemId,
        requestId: c.snapshot.requestId ?? c.id,
        confidenceAfter: confidenceOf(a.confidence),
        solvedIndependently: solvedOf(a.solved),
        durationMinutes: a.minutes,
        notes: '',
        mistake: '',
      },
      now,
    );
    return null;
  },
};
