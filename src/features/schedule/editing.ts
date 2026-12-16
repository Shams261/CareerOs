import { isExtraWork } from './row';
import { db } from '@/server/db';
import 'server-only';
import { clockOf } from '@/lib/time-input';
import { createHash, randomUUID } from 'node:crypto';
import { formatInTimeZone } from 'date-fns-tz';
import type { Prisma } from '@/generated/prisma/client';
import {
  blockInput,
  routineInput,
  routineOccurrence,
  type RoutineInput,
  interval,
  routineOverlaps,
} from './domain';
import { validateGoal, ownedBlock, clearBlockReminders } from './service';
import { locked, type ScheduleUser } from '@/server/lock';
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { UserError } from '@/lib/action-error';
import { countMoveIn, followGoalDayIn } from '@/features/week/service';
export class PreviewRequired extends Error {
  constructor(
    public token: string,
    public lines: string[],
  ) {
    super('Review the changes below, then confirm.');
  }
}
const fingerprint = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function conflicts(
  tx: Prisma.TransactionClient,
  userId: string,
  start: Date,
  end: Date,
  exclude?: string,
) {
  return tx.timeBlock.findMany({
    where: {
      id: exclude ? { not: exclude } : undefined,
      dailyPlan: { userId },
      status: { not: 'CANCELLED' },
      plannedStart: { lt: end },
      plannedEnd: { gt: start },
    },
    orderBy: { plannedStart: 'asc' },
  });
}
/**
 * What a goal's time now lies over, said after it was saved (WI-182 walk-through: a time added
 * from Goal's box, or a length adjusted over the next goal, overlapped it without a word). The
 * owner chose the time, so it is kept; the answer names what it covers. '' when nothing.
 */
export async function overlapNote(
  userId: string,
  blockId: string | null | undefined,
  zone: string,
) {
  if (!blockId) return '';
  const b = await db().timeBlock.findFirst({
    where: { id: blockId, dailyPlan: { userId } },
    select: { plannedStart: true, plannedEnd: true },
  });
  if (!b) return '';
  const others = await conflicts(
    db(),
    userId,
    b.plannedStart,
    b.plannedEnd,
    blockId,
  );
  // Only what is still to do: a goal done, let go or logged afterwards is no clash.
  const open = others.filter(
    (o) => ['PLANNED', 'IN_PROGRESS'].includes(o.status) && !isExtraWork(o),
  );
  if (!open.length) return '';
  const named = open
    .slice(0, 2)
    .map((o) => `${o.title} (${clockTime(o.plannedStart, zone)})`)
    .join(' and ');
  return ` It overlaps ${named}${open.length > 2 ? ` and ${open.length - 2} more` : ''}.`;
}
export async function saveBlock(
  user: ScheduleUser,
  raw: unknown,
  allowOverlap: boolean,
  version?: string,
) {
  return locked(user.id, (tx) =>
    saveBlockIn(tx, user, raw, allowOverlap, version),
  );
}
/**
 * `saveBlock` inside a transaction that already holds the owner lock, so a caller can move
 * several blocks and write other records all or nothing (Close the Day, WI-029).
 */
export async function saveBlockIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  raw: unknown,
  allowOverlap: boolean,
  version?: string,
  /** Close the day's "Tomorrow" closes a day, it is no choice to put off (WI-180 review). */
  opts: { countMove?: boolean } = {},
) {
  const input = blockInput.parse(raw),
    range = interval(
      input.day,
      input.startLocal,
      input.endDay,
      input.endLocal,
      user.timezone,
    );
  await validateGoal(tx, user.id, input.goalId);
  const existing = input.id ? await ownedBlock(tx, user.id, input.id) : null;
  if (existing) {
    if (existing.updatedAt.toISOString() !== version)
      throw new Error(
        'This goal changed in another tab. Reload before editing.',
      );
    if (existing.sessions.some((s) => !s.endedAt))
      throw new Error('Pause the running session before editing its plan.');
  }
  const collisions = await conflicts(
    tx,
    user.id,
    range.plannedStart,
    range.plannedEnd,
    existing?.id,
  );
  if (collisions.length && !allowOverlap)
    throw new Error(
      `Overlap: ${collisions.map((b) => `${b.title} (${formatInTimeZone(b.plannedStart, user.timezone, 'd MMM, h:mm a')}–${clockTime(b.plannedEnd, user.timezone)})`).join('; ')}. Check “Allow this overlap” to proceed intentionally.`,
    );
  const plan = await tx.dailyPlan.upsert({
    where: { userId_date: { userId: user.id, date: new Date(input.day) } },
    create: { userId: user.id, date: new Date(input.day) },
    update: {},
  });
  const target = await blockTarget(tx, user.id, input.target, existing);
  const data = {
    dailyPlanId: plan.id,
    ...target,
    title: input.title,
    description: input.description,
    category: input.category,
    goalId: input.goalId || null,
    priority: input.priority,
    ...range,
    isOverride: true,
  };
  if (existing) {
    // A goal's time moved to a later day is its one move of the week (WI-180).
    if (existing.weekGoalId && opts.countMove !== false)
      await countMoveIn(
        tx,
        user.id,
        existing.weekGoalId,
        existing.dailyPlan.date.toISOString().slice(0, 10),
        input.day,
      );
    await tx.timeBlock.update({ where: { id: existing.id }, data });
    await clearBlockReminders(tx, user.id, existing.id);
    await followLinkedInterview(tx, user.id, existing, range);
    // A goal set for the day this time left goes with it (WI-167, T1-5).
    await followGoalDayIn(
      tx,
      user,
      existing,
      existing.dailyPlan.date.toISOString().slice(0, 10),
      input.day,
    );
    return { id: existing.id, created: false };
  }
  const made = await tx.timeBlock.create({ data, select: { id: true } });
  return { id: made.id, created: true };
}
/**
 * A block's target (WI-147): one problem or one lesson of the owner's, never both and never
 * on an interview's block (the database holds the same rule in `time_block_one_target`). The
 * record is looked up under the owner's id on every write, so another workspace's id is
 * refused as not found. Nothing is written to the problem or the lesson.
 */
async function blockTarget(
  tx: Prisma.TransactionClient,
  userId: string,
  target: string | undefined,
  existing: { interviewRoundId: string | null } | null,
) {
  if (target === undefined) return {};
  if (target === '') return { dsaProblemId: null, roadmapItemId: null };
  if (existing?.interviewRoundId)
    throw new Error('An interview cannot also be for a problem.');
  const [kind, id] = target.split(':');
  if (kind === 'problem') {
    const found = await tx.dsaProblem.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!found) throw new Error('Problem not found in your workspace.');
    return { dsaProblemId: found.id, roadmapItemId: null };
  }
  const found = await tx.roadmapItem.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!found) throw new Error('Lesson not found in your workspace.');
  return { dsaProblemId: null, roadmapItemId: found.id };
}
/** A block created from an interview round is that appointment: moving it moves the round. */
async function followLinkedInterview(
  tx: Prisma.TransactionClient,
  userId: string,
  block: { interviewRoundId: string | null; plannedStart: Date },
  range: { plannedStart: Date; plannedEnd: Date },
) {
  if (!block.interviewRoundId || +block.plannedStart === +range.plannedStart)
    return;
  const round = await tx.interviewRound.findFirst({
    where: { id: block.interviewRoundId, userId, status: 'SCHEDULED' },
  });
  if (!round) return;
  await tx.interviewRound.update({
    where: { id: round.id },
    data: {
      scheduledStart: range.plannedStart,
      scheduledEnd: range.plannedEnd,
    },
  });
  await tx.jobActivity.create({
    data: {
      userId,
      applicationId: round.applicationId,
      interviewRoundId: round.id,
      type: 'INTERVIEW_RESCHEDULED',
      occurredAt: new Date(),
      previousStart: round.scheduledStart,
      newStart: range.plannedStart,
      note: `${round.title} — moved on the schedule`,
    },
  });
}
type Proposal = {
  id?: string;
  planId: string;
  day: string;
  kind: 'create' | 'update' | 'cancel';
  title: string;
  start?: Date;
  end?: Date;
  version?: string;
};
async function proposals(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  input: RoutineInput,
  now: Date,
) {
  if (!input.id) return [];
  const plans = await tx.dailyPlan.findMany({
    where: {
      userId: user.id,
      generatedAt: { not: null },
      date: { gte: new Date(dayKey(now, user.timezone)) },
    },
    orderBy: { date: 'asc' },
  });
  const result: Proposal[] = [];
  for (const plan of plans) {
    const day = plan.date.toISOString().slice(0, 10);
    const prior = await tx.timeBlock.findUnique({
      where: {
        routineKey_occurrenceDate: {
          routineKey: input.id,
          occurrenceDate: plan.date,
        },
      },
      include: { sessions: true },
    });
    if (
      prior &&
      (prior.isOverride ||
        prior.sessions.length ||
        !['PLANNED', 'CANCELLED'].includes(prior.status) ||
        prior.plannedStart <= now)
    )
      continue;
    const occurrence = routineOccurrence(input, day, user.timezone);
    if (occurrence && occurrence.plannedStart > now)
      result.push({
        id: prior?.id,
        planId: plan.id,
        day,
        kind: prior ? 'update' : 'create',
        title: input.title,
        start: occurrence.plannedStart,
        end: occurrence.plannedEnd,
        version: prior?.updatedAt.toISOString(),
      });
    else if (prior && prior.status === 'PLANNED')
      result.push({
        id: prior.id,
        planId: plan.id,
        day,
        kind: 'cancel',
        title: prior.title,
        version: prior.updatedAt.toISOString(),
      });
  }
  return result;
}
/**
 * Delete a routine (2026-12-05, the owner's ask: plain create, read, update, delete). The
 * routine goes. Its planned goals from now on that nobody touched are cancelled with it; past
 * days, a goal changed for its day, one that was started and any recorded time stay.
 */
export async function deleteRoutine(
  user: ScheduleUser,
  id: string,
  now = new Date(),
) {
  return locked(user.id, (tx) => deleteRoutineIn(tx, user, id, now));
}
/** `deleteRoutine`'s body, in the caller's owner lock (WI-162). */
async function deleteRoutineIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  id: string,
  now: Date,
) {
  {
    const routine = await tx.routineBlock.findFirst({
      where: { id, userId: user.id },
    });
    if (!routine) throw new UserError('That routine is already gone.');
    const open = await tx.timeBlock.findMany({
      where: {
        routineKey: routine.id,
        dailyPlan: { userId: user.id },
        status: 'PLANNED',
        isOverride: false,
        plannedStart: { gt: now },
        sessions: { none: {} },
      },
      select: { id: true },
    });
    if (open.length)
      await tx.timeBlock.updateMany({
        where: { id: { in: open.map((b) => b.id) } },
        data: { status: 'CANCELLED' },
      });
    await tx.routineBlock.delete({ where: { id: routine.id } });
    // Its week goals with no day left go with it (WI-182 walk-through: a deleted routine stayed
    // in the week's count and in Close the week); one with a day done or recorded stays.
    await tx.weekGoal.deleteMany({
      where: {
        userId: user.id,
        routineKey: routine.id,
        completedAt: null,
        blocks: { none: { status: { not: 'CANCELLED' } } },
      },
    });
    return { title: routine.title, cancelled: open.length };
  }
}
export async function saveRoutine(
  user: ScheduleUser,
  raw: unknown,
  options: {
    sync: boolean;
    token?: string;
    version?: string;
    remove?: boolean;
    allowOverlap?: boolean;
  },
  now = new Date(),
) {
  return locked(user.id, (tx) => saveRoutineIn(tx, user, raw, options, now));
}
/**
 * `saveRoutine` inside the caller's owner lock (WI-162: Rumi's routine card applies it, and its
 * preview runs it in a transaction that is rolled back, so the card says exactly what the
 * press will do). A new routine also says which planned days it joined and which it skipped
 * because the time was taken.
 */
export async function saveRoutineIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  raw: unknown,
  options: {
    sync: boolean;
    token?: string;
    version?: string;
    remove?: boolean;
    allowOverlap?: boolean;
  },
  now: Date,
) {
  const input = routineInput.parse(raw);
  {
    await validateGoal(tx, user.id, input.goalId);
    const previous = input.id
      ? await tx.routineBlock.findFirst({
          where: { id: input.id, userId: user.id },
        })
      : null;
    if (input.id && !previous)
      throw new Error('Routine no longer exists. Reload the page.');
    if (previous && previous.updatedAt.toISOString() !== options.version)
      throw new Error('Routine changed in another tab. Reload before editing.');
    const candidate = {
      ...input,
      id: previous?.id,
      enabled: options.remove ? false : input.enabled,
    };
    if (candidate.enabled && !options.allowOverlap) {
      const others = await tx.routineBlock.findMany({
        where: {
          userId: user.id,
          enabled: true,
          id: previous ? { not: previous.id } : undefined,
        },
      });
      const collisions = others.filter((r) => routineOverlaps(candidate, r));
      if (collisions.length)
        throw new Error(
          `Recurring overlap: ${collisions.map((r) => `${r.title} (${clockOf(r.startLocal)}–${clockOf(r.endLocal)})`).join(', ')}. To keep both, open More and tick “Allow overlap with other routines or goals”.`,
        );
    }
    const changes = options.sync
      ? await proposals(tx, user, candidate, now)
      : [];
    // In the app's words (WI-167, T1-12): "Sat 12 Dec: Night read moves to 21:00–21:30".
    const lines = changes.map((p) => {
      const slot = p.start
        ? `${clockTime(p.start, user.timezone)}–${clockTime(p.end!, user.timezone)}`
        : '';
      const what =
        p.kind === 'cancel'
          ? `${p.title} is removed`
          : p.kind === 'create'
            ? `${p.title} is added at ${slot}`
            : `${p.title} moves to ${slot}`;
      return `${weekdayDate(p.day)}: ${what}`;
    });
    const token = fingerprint({
      input: candidate,
      changes,
      remove: options.remove,
      version: options.version,
    });
    if ((options.sync || options.remove) && options.token !== token)
      throw new PreviewRequired(
        token,
        lines.length
          ? lines
          : [
              'No planned goals will change. Day-specific changes and recorded time are kept.',
            ],
      );
    if (!options.allowOverlap)
      for (const change of changes) {
        if (change.start && change.end) {
          const overlap = await conflicts(
            tx,
            user.id,
            change.start,
            change.end,
            change.id,
          );
          if (overlap.length)
            throw new Error(
              `${weekdayDate(change.day)}: overlaps ${overlap.map((b) => b.title).join(', ')}. Check “Allow this overlap” and preview again.`,
            );
        }
      }
    const { id: ignored, ...fields } = input;
    void ignored;
    let added = 0;
    let routineId = previous?.id ?? null;
    const addedDays: string[] = [];
    const skippedDays: string[] = [];
    if (options.remove) {
      if (!previous) throw new Error('Select an existing routine.');
      await tx.routineBlock.delete({ where: { id: previous.id } });
    } else if (previous)
      await tx.routineBlock.update({
        where: { id: previous.id },
        data: { ...fields, goalId: fields.goalId || null },
      });
    else {
      const created = await tx.routineBlock.create({
        data: {
          ...fields,
          id: randomUUID(),
          userId: user.id,
          goalId: fields.goalId || null,
        },
      });
      routineId = created.id;
      // A brand-new routine joins days that are already planned from today on, so the
      // first routine shows up on Today. Nothing existing is edited; a slot whose time has
      // passed, or that would overlap another block, is left alone (ADR-015).
      if (created.enabled)
        for (const p of await proposals(
          tx,
          user,
          { ...candidate, id: created.id },
          now,
        )) {
          if (p.kind !== 'create' || !p.start || !p.end) continue;
          if (
            !options.allowOverlap &&
            (await conflicts(tx, user.id, p.start, p.end)).length
          ) {
            skippedDays.push(p.day);
            continue;
          }
          addedDays.push(p.day);
          await tx.timeBlock.create({
            data: {
              dailyPlanId: p.planId,
              routineKey: created.id,
              occurrenceDate: new Date(p.day),
              title: fields.title,
              description: fields.description,
              priority: fields.priority,
              category: fields.category,
              goalId: fields.goalId || null,
              plannedStart: p.start,
              plannedEnd: p.end,
            },
          });
          added++;
        }
    }
    for (const p of changes) {
      if (p.kind === 'cancel') {
        await tx.timeBlock.update({
          where: { id: p.id },
          data: { status: 'CANCELLED' },
        });
      } else {
        const data = {
          title: input.title,
          description: input.description,
          priority: input.priority,
          category: input.category,
          goalId: input.goalId || null,
          plannedStart: p.start!,
          plannedEnd: p.end!,
          status: 'PLANNED' as const,
        };
        if (p.id) await tx.timeBlock.update({ where: { id: p.id }, data });
        else
          await tx.timeBlock.create({
            data: {
              ...data,
              dailyPlanId: p.planId,
              routineKey: input.id,
              occurrenceDate: new Date(p.day),
            },
          });
      }
      if (p.id) await clearBlockReminders(tx, user.id, p.id);
    }
    return {
      changed: changes.length,
      added,
      routineId,
      addedDays,
      skippedDays,
    };
  }
}
