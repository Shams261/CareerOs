import 'server-only';
import { dayKey } from '@/lib/time';
import { shiftDay } from '@/lib/day';
import { UserError } from '@/lib/action-error';
import { locked, type ScheduleUser } from '@/server/lock';
import { executeIn } from '@/features/execution/service';
import { blockResolution } from '@/features/schedule/row';
import { RESTART_AFTER_DAYS } from './domain';
import { readStreak } from './service';

/** How far back a restart looks for blocks nobody decided. */
const LOOK_BACK_DAYS = 90;

/**
 * Restart after a long gap (WI-150): every past block with no record and no decision is let go
 * (the way Close the Day lets one go; interview blocks are left alone) and every reminder that
 * is already due is marked read, in one transaction under the owner lock. Nothing is deleted,
 * no attempt, session, revision date or roadmap mark changes, and the streak is not touched:
 * it starts again with the next day that counts. Offered only after seven days without work,
 * checked from the records under the lock (WI-156), never from a snapshot minutes old.
 */
export async function restart(user: ScheduleUser, now = new Date()) {
  const today = dayKey(now, user.timezone);
  return locked(user.id, async (tx) => {
    const state = await readStreak(user, now, tx);
    if (state.idleDays === null || state.idleDays < RESTART_AFTER_DAYS)
      throw new UserError('A restart is for a gap of a week or more.');
    const blocks = await tx.timeBlock.findMany({
      where: {
        dailyPlan: {
          userId: user.id,
          date: {
            gte: new Date(shiftDay(today, -LOOK_BACK_DAYS)),
            lt: new Date(today),
          },
        },
        status: 'PLANNED',
        interviewRoundId: null,
      },
      include: { sessions: true },
    });
    const open = blocks.filter(
      (b) => blockResolution(b, now) === 'not-recorded',
    );
    for (const b of open)
      await executeIn(tx, user, b.id, 'skip', 'Let go', now);
    const read = await tx.notificationLog.updateMany({
      where: { userId: user.id, readAt: null, scheduledFor: { lte: now } },
      data: { readAt: now },
    });
    return { blocks: open.length, reminders: read.count, day: today };
  });
}
