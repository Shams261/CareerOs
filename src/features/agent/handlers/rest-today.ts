import 'server-only';
/** Today as a rest day: evening check-ins stop for today (WI-102). Undo clears it. */
import { weekdayDate } from '@/lib/time';
import { setRestDayIn } from '@/features/nudges/service';
import { WRITE_UNDO } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const restToday: WriteHandler = {
  async run({ tx, user, now, today }) {
    const plan = await tx.dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: new Date(today) } },
      select: { restAt: true },
    });
    if (plan?.restAt) return refused('Today is already a rest day.');
    await setRestDayIn(tx, user, today, true, now);
    return {
      result: { done: true, restDay: today },
      action: action(
        'rest_today',
        'Rest day',
        `${weekdayDate(today)} · evening check-ins stop for today`,
        { kind: WRITE_UNDO.rest_today, payload: { day: today } },
      ),
    };
  },
};
