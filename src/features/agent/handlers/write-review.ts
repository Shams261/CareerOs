import 'server-only';
/** The review card (WI-103): a draft of a day's review the owner edits before Save. */
import { db } from '@/server/db';
import { recordReview } from '@/features/schedule/service';
import { REQUEST_UNDO, requestArgs, reviewFields } from '../request-domain';
import { changed, refused, when, type CardHandler } from './card';

export const writeReview: CardHandler = {
  async prepare({ user, today, card }, raw) {
    const a = raw as { day: string };
    if (a.day > today) return refused('A day is reviewed once it has started.');
    const plan = await db().dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: new Date(a.day) } },
      select: { checkIn: { select: { id: true } } },
    });
    if (plan?.checkIn)
      return refused(
        'That day already has a review; the owner edits it on Today.',
      );
    return card([when(a.day, today)], {});
  },
  async apply({ tx, user, now, today, input: review }, c) {
    const a = requestArgs.write_review.parse(c.args);
    if (a.day > today) throw new Error(changed);
    // The owner's own words from the card, never the draft unseen.
    const f = reviewFields.parse(review ?? {});
    const [plan, running] = await Promise.all([
      tx.dailyPlan.findUnique({
        where: { userId_date: { userId: user.id, date: new Date(a.day) } },
        select: { checkIn: { select: { id: true } } },
      }),
      tx.actualSession.findFirst({
        where: { userId: user.id, endedAt: null },
        select: { id: true },
      }),
    ]);
    if (plan?.checkIn) throw new Error(changed);
    if (running) throw new Error('Pause the running session first.');
    const saved = await recordReview(
      tx,
      user.id,
      a.day,
      {
        notes: f.notes,
        blocker: f.blocker,
        carryForward: f.carryForward,
        rating: f.rating === '' ? null : f.rating,
      },
      now,
    );
    const checkIn = await tx.dailyCheckIn.findUniqueOrThrow({
      where: { dailyPlanId: saved.id },
      select: { id: true },
    });
    return {
      kind: REQUEST_UNDO.write_review,
      payload: { day: a.day, checkInId: checkIn.id },
    };
  },
};
