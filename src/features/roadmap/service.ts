import 'server-only';
import { memo } from '@/server/memo';
import { db } from '@/server/db';
import { Prisma } from '@/generated/prisma/client';
import { dayKey } from '@/lib/time';
import { UserError } from '@/lib/action-error';
import { locked, type ScheduleUser } from '@/server/lock';
import {
  bulkItemsInput,
  goalInput,
  itemInput,
  itemOps,
  nextStatus,
  nextItem,
  parseBulkLines,
  partKey,
  practiceItemOps,
  revisable,
  revisionQueue,
  roadmapInput,
  roadmapProgress,
  sectionSummary,
  type ItemOp,
} from './domain';
import { z } from 'zod';
import { followPractice } from './follow';
import {
  CLEARED_LADDER,
  dueItemWhere,
  itemIsDue,
  itemLadder,
  itemLadderStart,
  itemStepData,
  revises,
} from './ladder';
import { fulfilFromItemIn } from '@/features/week/service';

const itemInclude = {
  learningTopic: {
    select: { id: true, title: true, subject: { select: { name: true } } },
  },
  dsaProblem: {
    select: {
      id: true,
      title: true,
      confidence: true,
      attemptsCount: true,
      nextRevisionAt: true,
    },
  },
  dsaTopic: { select: { id: true, name: true } },
} satisfies Prisma.RoadmapItemInclude;

export async function saveGoal(user: ScheduleUser, raw: unknown) {
  const input = goalInput.parse(raw);
  return locked(user.id, (tx) => saveGoalIn(tx, user, input));
}
/**
 * A long-term or short-term goal saved from Home or Goal (WI-178): the goal itself, and a new
 * one becomes that horizon's goal (`User.activeGoalId` or `shortGoalId`), so there are two at a
 * time, one of each.
 */
export async function saveHorizonGoal(
  user: ScheduleUser,
  raw: unknown,
  horizon: 'long' | 'short',
) {
  const input = goalInput.parse(raw);
  return locked(user.id, async (tx) => {
    const goal = await saveGoalIn(tx, user, input);
    if (!input.id)
      await tx.user.update({
        where: { id: user.id },
        data:
          horizon === 'short'
            ? { shortGoalId: goal.id }
            : { activeGoalId: goal.id },
      });
    return goal;
  });
}
/** A goal written inside the caller's owner lock (WI-118: Rumi's goal card). */
export async function saveGoalIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  input: z.infer<typeof goalInput>,
) {
  const data = {
    title: input.title,
    category: input.category,
    description: input.description,
    targetDate: input.targetDate ? new Date(input.targetDate) : null,
    targetRole: input.targetRole,
    status: input.status,
    priority: input.priority,
  };
  // A goal is aimed at a day still to come (WI-182 walk-through: a date years back saved as
  // "Target passed 2541 days ago"). A goal whose day has since passed keeps it when other
  // fields are edited.
  const past = (was: Date | null) =>
    !!input.targetDate &&
    input.targetDate < dayKey(new Date(), user.timezone) &&
    was?.toISOString().slice(0, 10) !== input.targetDate;
  const PAST = 'Choose a date from today on.';
  if (input.id) {
    const existing = await tx.goal.findFirst({
      where: { id: input.id, userId: user.id },
    });
    if (!existing) throw new Error('Goal no longer exists. Reload the page.');
    if (past(existing.targetDate)) throw new UserError(PAST);
    return tx.goal.update({ where: { id: existing.id }, data });
  }
  if (past(null)) throw new UserError(PAST);
  return tx.goal.create({ data: { ...data, userId: user.id } });
}

export async function saveRoadmap(user: ScheduleUser, raw: unknown) {
  const input = roadmapInput.parse(raw);
  return locked(user.id, async (tx) => {
    if (
      input.goalId &&
      !(await tx.goal.findFirst({
        where: { id: input.goalId, userId: user.id },
      }))
    )
      throw new Error('Choose a goal from your workspace.');
    const data = {
      title: input.title,
      description: input.description,
      goalId: input.goalId,
      archivedAt: input.archived ? new Date() : null,
      promptTemplate: input.promptTemplate,
      scenarios: input.scenarios ?? Prisma.DbNull,
      ...(input.studyAi === undefined ? {} : { studyAi: input.studyAi }),
    };
    if (input.id) {
      const existing = await tx.roadmap.findFirst({
        where: { id: input.id, userId: user.id },
      });
      if (!existing)
        throw new Error('Roadmap no longer exists. Reload the page.');
      // A default roadmap keeps its name (Restore finds it by name) and no goal (WI-064).
      const saved = await tx.roadmap.update({
        where: { id: existing.id },
        data: existing.curriculum
          ? { ...data, title: existing.title, goalId: null }
          : data,
      });
      if (input.revisionOn !== undefined)
        await setRevisionIn(tx, user, existing.id, input.revisionOn);
      return saved;
    }
    const count = await tx.roadmap.count({ where: { userId: user.id } });
    return tx.roadmap.create({
      data: {
        ...data,
        userId: user.id,
        ordering: count,
        revisionOn: input.revisionOn ?? false,
      },
    });
  });
}

/**
 * The owner's marks on Roadmap (WI-184): the parts marked done, and the part Start was pressed
 * on. As on Practice (ADR-038), a mark is the owner's word about a part and changes no item.
 */
export async function partMarks(user: ScheduleUser) {
  const [marks, own] = await Promise.all([
    db().roadmapPartCompletion.findMany({
      where: { userId: user.id },
      select: { roadmapId: true, section: true },
    }),
    db().user.findUniqueOrThrow({
      where: { id: user.id },
      select: { currentRoadmapId: true, currentRoadmapPart: true },
    }),
  ]);
  return {
    marked: new Set(marks.map((m) => partKey(m.roadmapId, m.section))),
    current:
      own.currentRoadmapId && own.currentRoadmapPart
        ? { roadmapId: own.currentRoadmapId, part: own.currentRoadmapPart }
        : null,
  };
}
const partInput = z.object({
  id: z.string().min(1),
  part: z.string().min(1).max(300),
});
/** The owner's roadmap, and proof that the part is one of its parts. */
async function ownPart(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  input: z.infer<typeof partInput>,
) {
  const roadmap = await tx.roadmap.findFirst({
    where: { id: input.id, userId: user.id },
    select: { id: true, title: true },
  });
  if (!roadmap) throw new Error('Roadmap no longer exists. Reload the page.');
  const item = await tx.roadmapItem.findFirst({
    where: { roadmapId: roadmap.id, section: input.part },
    select: { id: true },
  });
  if (!item) throw new Error('That part no longer exists. Reload the page.');
  return roadmap;
}
/** Start on a part (WI-184): it becomes the current study on Roadmap; no timer starts. */
export async function startPart(user: ScheduleUser, raw: unknown) {
  const input = partInput.parse(raw);
  return locked(user.id, async (tx) => {
    await ownPart(tx, user, input);
    await tx.user.update({
      where: { id: user.id },
      data: { currentRoadmapId: input.id, currentRoadmapPart: input.part },
    });
    return input.part;
  });
}
/** Mark a part done, or not done again (WI-184): the owner's mark only. */
export async function setPartComplete(user: ScheduleUser, raw: unknown) {
  const input = partInput.extend({ complete: z.boolean() }).parse(raw);
  return locked(user.id, async (tx) => {
    await ownPart(tx, user, input);
    const key = { userId: user.id, roadmapId: input.id, section: input.part };
    if (input.complete) {
      await tx.roadmapPartCompletion.upsert({
        where: { userId_roadmapId_section: key },
        create: key,
        update: {},
      });
      // A part marked done is no longer the one in study: the next one is.
      await tx.user.updateMany({
        where: {
          id: user.id,
          currentRoadmapId: input.id,
          currentRoadmapPart: input.part,
        },
        data: { currentRoadmapId: null, currentRoadmapPart: null },
      });
    } else await tx.roadmapPartCompletion.deleteMany({ where: key });
    return input.part;
  });
}
/**
 * "Revise items after Done" (WI-159, ADR-040), from the roadmap's Edit form or its ⋯. Turned
 * on, every done item without a ladder gets one from the day it was done; a step already past
 * is simply due. Turned off, nothing is written to the items: their ladders wait, and nothing
 * on the roadmap is due anywhere while it is off.
 */
export async function setRoadmapRevision(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z.object({ id: z.string().min(1), on: z.boolean() }).parse(raw);
  return locked(user.id, (tx) =>
    setRevisionIn(tx, user, input.id, input.on, now),
  );
}
async function setRevisionIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  id: string,
  on: boolean,
  now = new Date(),
) {
  const roadmap = await tx.roadmap.findFirst({
    where: { id, userId: user.id },
    select: { id: true, revisionOn: true },
  });
  if (!roadmap) throw new Error('Roadmap no longer exists. Reload the page.');
  if (roadmap.revisionOn !== on)
    await tx.roadmap.update({
      where: { id: roadmap.id },
      data: { revisionOn: on },
    });
  if (!on) return { on, started: 0 };
  const waiting = await tx.roadmapItem.findMany({
    where: {
      roadmapId: roadmap.id,
      userId: user.id,
      status: 'DONE',
      dsaProblemId: null,
      revisionStartedOn: null,
      OR: [{ practiceRole: null }, { practiceRole: { not: 'RESOURCE' } }],
    },
    select: { id: true, completedAt: true },
  });
  const today = dayKey(now, user.timezone);
  for (const item of waiting)
    await tx.roadmapItem.update({
      where: { id: item.id },
      data: itemLadderStart(
        item.completedAt ? dayKey(item.completedAt, user.timezone) : today,
      ),
    });
  return { on, started: waiting.length };
}

/**
 * One step of an item's ladder set Completed or Not completed by the owner (WI-159): any step,
 * in any order, and back. It records nothing else: no session, no attempt, no goal.
 */
export async function setItemRevisionStep(user: ScheduleUser, raw: unknown) {
  const input = z
    .object({
      id: z.string().min(1),
      step: z.coerce.number().int().min(1).max(3),
      status: z.enum(['done', 'open']),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const item = await tx.roadmapItem.findFirst({
      where: { id: input.id, userId: user.id },
      include: {
        roadmap: { select: { revisionOn: true, key: true, surface: true } },
      },
    });
    if (!item) throw new Error('This item no longer exists. Reload the page.');
    if (!revisable(item.practiceRole))
      throw new Error('A reading is read once; it has no revision.');
    if (item.dsaProblemId)
      throw new Error(
        'This item follows Practice. Its revisions are on the problem.',
      );
    if (!revises(item.roadmap))
      throw new Error(
        'Turn on "Revise items after Done" for this roadmap first.',
      );
    const data = itemStepData(
      item,
      input.step,
      input.status === 'done',
      user.timezone,
    );
    await tx.roadmapItem.update({ where: { id: item.id }, data });
    return { item, step: input.step, done: input.status === 'done' };
  });
}

/** Appends one item per line to a section, after the section's current items. */
export async function addItems(user: ScheduleUser, raw: unknown) {
  const input = bulkItemsInput.parse(raw);
  const parsed = parseBulkLines(input.lines);
  if (!parsed.length) throw new Error('Add at least one line.');
  return locked(user.id, async (tx) => {
    const roadmap = await tx.roadmap.findFirst({
      where: { id: input.roadmapId, userId: user.id },
    });
    if (!roadmap) throw new Error('Roadmap no longer exists. Reload the page.');
    const last = await tx.roadmapItem.aggregate({
      where: { roadmapId: roadmap.id, section: input.section },
      _max: { ordering: true },
    });
    const first = (last._max.ordering ?? -1) + 1;
    // One statement for the whole paste, inside the lock (WI-158, ARCH-14).
    await tx.roadmapItem.createMany({
      data: parsed.map((item, i) => ({
        userId: user.id,
        roadmapId: roadmap.id,
        section: input.section,
        title: item.title,
        kind: item.kind,
        ordering: first + i,
      })),
    });
    return parsed.length;
  });
}

async function ownedItem(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const item = await tx.roadmapItem.findFirst({ where: { id, userId } });
  if (!item) throw new Error('This item no longer exists. Reload the page.');
  return item;
}

export async function saveItem(user: ScheduleUser, raw: unknown) {
  const input = itemInput.parse(raw);
  const [kind, id] = input.link ? input.link.split(':') : ['', ''];
  return locked(user.id, async (tx) => {
    const item = await ownedItem(tx, user.id, input.id);
    const links = {
      learningTopicId: kind === 'learning' ? id : null,
      dsaTopicId: kind === 'dsa-topic' ? id : null,
      dsaProblemId: kind === 'problem' ? id : null,
    };
    if (
      (links.learningTopicId &&
        !(await tx.learningTopic.findFirst({
          where: { id: links.learningTopicId, userId: user.id },
        }))) ||
      (links.dsaProblemId &&
        !(await tx.dsaProblem.findFirst({
          where: { id: links.dsaProblemId, userId: user.id },
        }))) ||
      (links.dsaTopicId &&
        !(await tx.dsaTopic.findFirst({ where: { id: links.dsaTopicId } })))
    )
      throw new Error('Choose a topic or problem from your workspace.');
    const saved = await tx.roadmapItem.update({
      where: { id: item.id },
      data: {
        title: input.title,
        section: input.section,
        kind: input.kind,
        scope: input.scope,
        checkpoint: input.checkpoint,
        priority: input.priority,
        estimateMinutes: input.estimateMinutes ?? null,
        references: input.references ?? Prisma.DbNull,
        notes: input.notes,
        url: input.url,
        askedNote: input.askedNote,
        // The revision is the ladder's alone (WI-159, ADR-040): Edit never moves it. A problem
        // item's revision lives in Practice (ADR-025), so linking one clears the item's.
        ...(links.dsaProblemId ? CLEARED_LADDER : {}),
        ...links,
      },
    });
    // Linking a problem hands the item's status to Practice; unlinking keeps the last one.
    if (links.dsaProblemId)
      await followPractice(tx, user.id, { itemId: saved.id });
    return saved;
  });
}

/** "Asked at": the short where-it-came-up note beside the Asked mark. */
export async function saveItemAskedNote(user: ScheduleUser, raw: unknown) {
  const input = z
    .object({ id: z.string().min(1), askedNote: z.string().max(200) })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const item = await ownedItem(tx, user.id, input.id);
    return tx.roadmapItem.update({
      where: { id: item.id },
      data: { askedNote: input.askedNote.trim() || null },
    });
  });
}

/** The one-field note from the Study panel; everything else on the item stays as it is. */
export async function saveItemNotes(user: ScheduleUser, raw: unknown) {
  const input = z
    .object({ id: z.string().min(1), notes: z.string().max(20000) })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const item = await ownedItem(tx, user.id, input.id);
    return tx.roadmapItem.update({
      where: { id: item.id },
      data: { notes: input.notes.trim() || null },
    });
  });
}

/** Status, revision and interview marks. Never touches Learn mastery or Practice attempts. */
export async function applyItemOp(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({ id: z.string().min(1), op: z.enum(itemOps) })
    .parse(raw);
  return locked(user.id, (tx) => applyItemOpIn(tx, user, input, now));
}
/** One item mark inside the caller's owner lock (WI-118: Rumi's item card). */
export async function applyItemOpIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  { id, op }: { id: string; op: (typeof itemOps)[number] },
  now = new Date(),
) {
  const today = dayKey(now, user.timezone);
  const item = await ownedItem(tx, user.id, id);
  if (item.dsaProblemId && !practiceItemOps.includes(op))
    throw new Error(
      'This item follows Practice. Record an attempt on the problem instead.',
    );
  if (op === 'revised') {
    // Rumi's study card and the D key (WI-159): the first step that is due is completed. A day
    // with nothing due changes nothing, so a second press or a double submit moves nothing.
    if (!revisable(item.practiceRole))
      throw new Error('A reading is read once; it has no revision.');
    if (item.status !== 'DONE')
      throw new Error('Mark the item done before recording a revision.');
    const roadmap = await tx.roadmap.findUniqueOrThrow({
      where: { id: item.roadmapId },
      select: { revisionOn: true, key: true, surface: true },
    });
    const ladder = itemLadder(item, roadmap, today, user.timezone);
    if (ladder?.dueStep)
      await tx.roadmapItem.update({
        where: { id: item.id },
        data: itemStepData(item, ladder.dueStep, true, user.timezone),
      });
    return { op, item, step: ladder?.dueStep ?? null };
  }
  if (op === 'remove') {
    // Everything an exact Undo needs (WI-158, ARCH-4): the week's goals and the planned
    // blocks that named the item (the delete unlinks them) and its kept Grill Me cards (the
    // delete removes them). The row itself is handed back whole.
    const [goals, blocks, cards] = await Promise.all([
      tx.weekGoal.findMany({
        where: { userId: user.id, roadmapItemId: item.id },
        select: { id: true },
      }),
      tx.timeBlock.findMany({
        where: { roadmapItemId: item.id, dailyPlan: { userId: user.id } },
        select: { id: true },
      }),
      tx.revisionCard.findMany({
        where: { userId: user.id, roadmapItemId: item.id },
        orderBy: { createdAt: 'asc' },
        select: { question: true, change: true, points: true, createdAt: true },
      }),
    ]);
    await tx.roadmapItem.delete({ where: { id: item.id } });
    return {
      op,
      item,
      removed: {
        weekGoalIds: goals.map((g) => g.id),
        blockIds: blocks.map((b) => b.id),
        cards,
      },
    };
  }
  if (op === 'asked' || op === 'unasked') {
    await tx.roadmapItem.update({
      where: { id: item.id },
      data: { askedInInterview: op === 'asked' },
    });
    return { op, item };
  }
  const status = nextStatus(op as ItemOp, item.status);
  // Done starts the ladder when the roadmap revises (WI-159, ADR-040): three steps from today.
  // A Done on a done item keeps its ladder. Reopening clears it; its Undo brings it back. A
  // reading never revises, and a problem's item revises in Practice.
  const roadmap = await tx.roadmap.findUniqueOrThrow({
    where: { id: item.roadmapId },
    select: { revisionOn: true, key: true, surface: true },
  });
  const ladderFrom =
    status === 'DONE' &&
    item.status !== 'DONE' &&
    revisable(item.practiceRole) &&
    !item.dsaProblemId &&
    revises(roadmap)
      ? today
      : null;
  const revision =
    status === 'DONE'
      ? ladderFrom
        ? itemLadderStart(ladderFrom)
        : {}
      : CLEARED_LADDER;
  await tx.roadmapItem.update({
    where: { id: item.id },
    data: {
      status,
      completedAt: status === 'DONE' ? (item.completedAt ?? now) : null,
      ...revision,
    },
  });
  // This week's goal for the item is fulfilled with it (WI-152). Reopening later leaves that
  // goal, and every earlier week, as recorded; only an Undo of this Done reopens it (WI-158).
  const fulfilled =
    status === 'DONE' && item.status !== 'DONE'
      ? await fulfilFromItemIn(tx, user, item.id, now)
      : [];
  return { op, item, fulfilled, ladderFrom };
}

/** Enough of an item to count it, find the next one and name it. */
const itemSummary = {
  id: true,
  title: true,
  section: true,
  status: true,
  askedInInterview: true,
  priority: true,
  ordering: true,
  createdAt: true,
  nextRevisionAt: true,
  practiceRole: true,
  dsaProblemId: true,
  // Start's length on the Current study banner (WI-159).
  estimateMinutes: true,
  // When the owner last marked it (WI-158): /roadmap opens the roadmap in use.
  completedAt: true,
  lastRevisedAt: true,
} satisfies Prisma.RoadmapItemSelect;

async function loadRoadmapList(user: ScheduleUser, now: Date) {
  const today = dayKey(now, user.timezone);
  const roadmaps = await db().roadmap.findMany({
    where: { userId: user.id },
    include: {
      goal: { select: { id: true, title: true } },
      items: { select: itemSummary },
    },
    orderBy: { ordering: 'asc' },
  });
  return roadmaps.map((r) => {
    // Nothing is due on a roadmap whose revision is off (WI-159, ADR-040).
    const dueItems = revisionQueue(
      r.items.map((i) => ({ ...i, roadmap: r })),
      today,
    );
    return {
      ...r,
      progress: roadmapProgress(r.items),
      sections: sectionSummary(r.items),
      next: nextItem(r.items),
      due: dueItems.length,
      /** The section of the earliest item due, where the revision view should open. */
      dueSection: dueItems[0]?.section ?? null,
    };
  });
}

/**
 * Every roadmap with its counts and next item. Memoized (ADR-017) so the overview and For today
 * share one read of all items in a request (WI-060).
 */
export const roadmapList = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `roadmap-list:${dayKey(now, user.timezone)}`, () =>
    loadRoadmapList(user, now),
  );

/** Items due or overdue for revision across the owner's live roadmaps, for Today. */
async function loadRevisionDue(user: ScheduleUser, now = new Date()) {
  const today = dayKey(now, user.timezone);
  const items = await db().roadmapItem.findMany({
    // The one rule (WI-159, ADR-040): a roadmap whose revision is off has nothing due, a
    // reading never comes due, and a problem's item revises in Practice.
    where: { userId: user.id, ...dueItemWhere(today) },
    select: {
      id: true,
      title: true,
      section: true,
      status: true,
      completedAt: true,
      nextRevisionAt: true,
      revisionStartedOn: true,
      revisionOutcomes: true,
      dsaProblemId: true,
      practiceRole: true,
      scope: true,
      checkpoint: true,
      references: true,
      roadmap: {
        select: {
          id: true,
          title: true,
          key: true,
          surface: true,
          revisionOn: true,
          studyAi: true,
        },
      },
      // Kept Grill Me cards (WI-032): the bell's row counts them.
      _count: { select: { revisionCards: true } },
    },
    orderBy: { nextRevisionAt: 'asc' },
  });
  return revisionQueue(
    items.filter((i) => itemIsDue(i, today)),
    today,
  );
}
export const revisionDue = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `roadmap-revision:${dayKey(now, user.timezone)}`, () =>
    loadRevisionDue(user, now),
  );

/** One roadmap with its items, memoized like the overview (WI-061: as slow warm as cold before). */
export const roadmapDetail = (user: ScheduleUser, id: string) =>
  memo(user.id, `roadmap:${id}`, () => loadRoadmapDetail(user, id));
async function loadRoadmapDetail(user: ScheduleUser, id: string) {
  const roadmap = await db().roadmap.findFirst({
    where: { id, userId: user.id },
    include: {
      goal: { select: { id: true, title: true } },
      items: {
        include: itemInclude,
        orderBy: [{ section: 'asc' }, { ordering: 'asc' }],
      },
    },
  });
  if (!roadmap) return null;
  const sections = new Map<string, typeof roadmap.items>();
  // Sections keep the order their first item was added in.
  for (const item of [...roadmap.items].sort(
    (a, b) => +a.createdAt - +b.createdAt,
  ))
    if (!sections.has(item.section)) sections.set(item.section, []);
  for (const item of roadmap.items) sections.get(item.section)!.push(item);
  return {
    ...roadmap,
    sections,
    progress: roadmapProgress(roadmap.items),
    next: nextItem(roadmap.items),
  };
}

/**
 * A roadmap's own fields without its items (WI-158, ARCH-7): enough for the tab's title, the
 * Practice redirect and the Edit roadmap form, in one small statement.
 */
export const roadmapHead = (user: ScheduleUser, id: string) =>
  memo(user.id, `roadmap-head:${id}`, () =>
    db().roadmap.findFirst({
      where: { id, userId: user.id },
      include: { goal: { select: { id: true, title: true } } },
    }),
  );

/**
 * Every item of one roadmap in a few columns (WI-158, ARCH-7): its weeks in order with their
 * items, the counts, Continue, the revisions due and what Search and Show match, without any
 * item's text. The open week's items are read whole by `roadmapSection`.
 */
export const roadmapSummary = (user: ScheduleUser, id: string) =>
  memo(user.id, `roadmap-summary:${id}`, async () => {
    const items = await db().roadmapItem.findMany({
      where: { roadmapId: id, userId: user.id },
      select: itemSummary,
      orderBy: [{ section: 'asc' }, { ordering: 'asc' }],
    });
    const sections = new Map<string, typeof items>(
      sectionSummary(items).map((s) => [s.name, []]),
    );
    for (const item of items) sections.get(item.section)!.push(item);
    return {
      items,
      sections,
      progress: roadmapProgress(items),
      next: nextItem(items),
    };
  });

/** One week of a roadmap, its items whole with their links (WI-158, ARCH-7). */
export const roadmapSection = (
  user: ScheduleUser,
  id: string,
  section: string,
) =>
  memo(user.id, `roadmap-section:${id}:${section}`, () =>
    db().roadmapItem.findMany({
      where: { roadmapId: id, userId: user.id, section },
      include: itemInclude,
      orderBy: { ordering: 'asc' },
    }),
  );

/** A roadmap's week names in their order, for an item form's Section field. */
export const roadmapSectionNames = (user: ScheduleUser, id: string) =>
  memo(user.id, `roadmap-sections:${id}`, async () => {
    const rows = await db().roadmapItem.groupBy({
      by: ['section'],
      where: { roadmapId: id, userId: user.id },
      _min: { createdAt: true },
    });
    return rows
      .sort((a, b) => +a._min.createdAt! - +b._min.createdAt!)
      .map((r) => r.section);
  });

/**
 * A Practice pattern's lessons, whole (WI-158: the lesson page read the whole DSA roadmap for
 * them): the lessons of the pattern, or the one lesson when it has none.
 */
export const patternLessons = (
  user: ScheduleUser,
  roadmapId: string,
  lesson: { id: string; dsaTopicId: string | null },
) =>
  memo(
    user.id,
    `pattern-lessons:${roadmapId}:${lesson.dsaTopicId ?? lesson.id}`,
    () =>
      db().roadmapItem.findMany({
        where: {
          roadmapId,
          userId: user.id,
          practiceRole: { not: null, notIn: ['QUESTION'] },
          ...(lesson.dsaTopicId
            ? { dsaTopicId: lesson.dsaTopicId }
            : { id: lesson.id }),
        },
        include: itemInclude,
      }),
  );

/**
 * When the owner last worked on each roadmap through its items, beyond the items' own marks
 * (WI-158, PM-4): a week's goal set or finished, a session on a planned block, an attempt on a
 * linked problem. One statement; read by `/roadmap` to open the roadmap in use.
 */
export const roadmapActivity = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, `roadmap-activity:${dayKey(now, user.timezone)}`, async () => {
    const rows = await db().$queryRaw<{ roadmapId: string; at: Date }[]>`
      SELECT i."roadmapId" AS "roadmapId", max(x.at) AS at
      FROM (
        SELECT g."roadmapItemId" AS id, coalesce(g."completedAt", g."createdAt") AS at
          FROM "WeeklyPriority" g
          WHERE g."userId" = ${user.id} AND g."roadmapItemId" IS NOT NULL
        UNION ALL
        SELECT b."roadmapItemId", s."startedAt"
          FROM "ActualSession" s JOIN "TimeBlock" b ON b.id = s."taskId"
          WHERE s."userId" = ${user.id} AND b."roadmapItemId" IS NOT NULL
        UNION ALL
        SELECT r.id, a."attemptedAt"
          FROM "DsaAttempt" a JOIN "RoadmapItem" r ON r."dsaProblemId" = a."problemId"
          WHERE a."userId" = ${user.id} AND r."userId" = ${user.id}
      ) x
      JOIN "RoadmapItem" i ON i.id = x.id
      GROUP BY i."roadmapId"`;
    return new Map(rows.map((r) => [r.roadmapId, new Date(r.at)]));
  });

/**
 * Links an item form can offer: the owner's topics, DSA topics and problems. Read when an Edit
 * form opens (`/api/roadmap/links`, WI-158, ARCH-6), never with the page.
 */
export async function linkOptions(userId: string) {
  const [topics, dsaTopics, problems] = await Promise.all([
    db().learningTopic.findMany({
      where: { userId, subject: { status: { not: 'ARCHIVED' } } },
      include: { subject: { select: { name: true } } },
      orderBy: [{ subject: { ordering: 'asc' } }, { ordering: 'asc' }],
    }),
    db().dsaTopic.findMany({ orderBy: { ordering: 'asc' } }),
    db().dsaProblem.findMany({
      where: { userId, hiddenAt: null },
      orderBy: { title: 'asc' },
      select: { id: true, title: true },
    }),
  ]);
  return [
    ...topics.map((t) => ({
      value: `learning:${t.id}`,
      label: `Learn · ${t.subject.name} — ${t.title}`,
    })),
    ...dsaTopics.map((t) => ({
      value: `dsa-topic:${t.id}`,
      label: `Practice topic · ${t.name}`,
    })),
    ...problems.map((p) => ({
      value: `problem:${p.id}`,
      label: `Problem · ${p.title}`,
    })),
  ];
}
