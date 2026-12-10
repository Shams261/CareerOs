import 'server-only';
/**
 * "Add a goal" by words (WI-162, Part 7): Home's own add (`addDayGoalIn`), for today or a later
 * day, with or without a time. A kind only when the owner named one. A time is checked first
 * against the day as Rumi may see it (`checkBlocks`, as the plan card does), so a clash is
 * named by its time and "busy", never by another goal's title. Undo removes the goal and its
 * time while nobody started or changed them.
 */
import { generateInTransaction } from '@/features/schedule/service';
import { addDayGoalIn } from '@/features/quicklog/goals';
import { checkBlocks } from '../plan-domain';
import { knownKinds, takenOn } from '../plans';
import { studyKinds } from '../tools';
import { WRITE_UNDO, addGoalArgs } from '../write-domain';
import { action, dayWords, refused, type WriteHandler } from './write';

/** The length the page gives a goal with a time when none is said. */
const DEFAULT_MINUTES = 30;
const plus = (hhmm: string, minutes: number) => {
  const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + minutes;
  return m >= 24 * 60
    ? null
    : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const addGoal: WriteHandler<{ study: string[]; known: string[] }> = {
  // Read before the lock: the study kinds decide which neighbours a clash may name.
  async before(user) {
    const study = await studyKinds(user.id);
    return { study, known: await knownKinds(user.id, study) };
  },
  async run({ tx, user, now, today, before: { study, known } }, args) {
    const a = addGoalArgs.parse(args);
    const day = a.day ?? today;
    if (day < today) return refused('That day has passed.');
    if (a.start) {
      const end = plus(a.start, a.minutes ?? DEFAULT_MINUTES);
      if (!end)
        return refused('That goal would run past midnight. Say a shorter one.');
      // Routine goals of that day count as taken, as on Home.
      await generateInTransaction(tx, user, day);
      const taken = await takenOn(tx, user.id, day, user.timezone, study);
      const [checked] = checkBlocks(
        day,
        [
          {
            title: a.title,
            kind: a.kind ?? 'Other',
            start: a.start,
            end,
            reason: 'Asked for',
          },
        ],
        taken,
        now,
        user.timezone,
        known,
      );
      if (checked.conflict)
        return refused(
          `${checked.conflict}. Nothing was added; offer two free times that day.`,
        );
    }
    const made = await addDayGoalIn(
      tx,
      user,
      {
        title: a.title,
        day,
        startLocal: a.start,
        durationMinutes: a.minutes,
        category: a.kind,
      },
      now,
    );
    const version = made.blockId
      ? (
          await tx.timeBlock.findUniqueOrThrow({
            where: { id: made.blockId },
            select: { updatedAt: true },
          })
        ).updatedAt.toISOString()
      : undefined;
    return {
      result: {
        done: true,
        added: 'goal',
        goalId: made.goalId,
        day,
        time: a.start ?? 'none',
      },
      action: action(
        'add_goal',
        'Goal added',
        [dayWords(day, today), a.start, made.title].filter(Boolean).join(' · '),
        {
          kind: WRITE_UNDO.add_goal,
          payload: {
            goals: [
              {
                goalId: made.goalId!,
                ...(made.blockId ? { blockId: made.blockId, version } : {}),
              },
            ],
          },
        },
      ),
    };
  },
};
