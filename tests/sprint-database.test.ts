import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  deleteSprint,
  resetWorkspace,
  setSprintDays,
  stretchOf,
} from '../src/features/sprint/service';

/** WI-169 (ADR-044): Start fresh clears the stretch and may keep it as a sprint. */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Start fresh and sprints (WI-169)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const zone = 'America/Toronto';
  const user = { id: `wi169-${randomUUID()}`, timezone: zone };
  const other = { id: `wi169-${randomUUID()}`, timezone: zone };
  // 12 Dec 2026, 10:00 in Toronto.
  const now = new Date('2026-12-12T15:00:00Z');
  const ids = { topic: `wi169-${randomUUID()}` };

  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { ...u, name: 'WI-169', email: `${u.id}@example.com` },
      });
    await prisma.dsaTopic.create({ data: { id: ids.topic, name: ids.topic } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.dsaTopic.deleteMany({ where: { id: ids.topic } });
    await prisma.$disconnect();
  });

  /** A stretch: a Target, two week goals (one done), a routine, 30 minutes, an attempt, a done item, an application. */
  async function seed(u: { id: string }) {
    const goal = await prisma.goal.create({
      data: { userId: u.id, title: 'Offer by March', category: 'Career' },
    });
    await prisma.user.update({
      where: { id: u.id },
      data: { activeGoalId: goal.id },
    });
    await prisma.calendarConnection.create({
      data: { userId: u.id, status: 'CONNECTED', calendarId: 'cal-1' },
    });
    await prisma.weekGoal.createMany({
      data: [
        {
          userId: u.id,
          title: 'Two Sum',
          ordering: 0,
          weekStart: new Date('2026-12-07'),
          completedAt: new Date('2026-12-09T15:00:00Z'),
        },
        {
          userId: u.id,
          title: 'Read a chapter',
          ordering: 1,
          weekStart: new Date('2026-12-07'),
        },
      ],
    });
    await prisma.routineBlock.create({
      data: {
        userId: u.id,
        title: 'Evening DSA',
        category: 'DSA',
        startLocal: '18:00',
        endLocal: '19:00',
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      },
    });
    const plan = await prisma.dailyPlan.create({
      data: { userId: u.id, date: new Date('2026-12-10') },
    });
    const block = await prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title: 'Two Sum',
        category: 'DSA',
        plannedStart: new Date('2026-12-10T14:00:00Z'),
        plannedEnd: new Date('2026-12-10T15:00:00Z'),
        externalCalendarId: 'cal-1',
        externalCalendarEventId: 'ev-1',
      },
    });
    await prisma.actualSession.create({
      data: {
        userId: u.id,
        taskId: block.id,
        category: 'DSA',
        startedAt: new Date('2026-12-10T14:00:00Z'),
        endedAt: new Date('2026-12-10T14:30:00Z'),
      },
    });
    const problem = await prisma.dsaProblem.create({
      data: {
        userId: u.id,
        title: 'Two Sum',
        platform: 'LeetCode',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: 'EASY',
        topicId: ids.topic,
        attemptsCount: 1,
        confidence: 'GREEN',
        revisionStartedOn: new Date('2026-12-10'),
        revisionOutcomes: ['done', '', ''],
      },
    });
    await prisma.dsaAttempt.create({
      data: {
        userId: u.id,
        problemId: problem.id,
        requestId: randomUUID(),
        attemptedAt: new Date('2026-12-10T14:30:00Z'),
        confidenceAfter: 'GREEN',
        solvedIndependently: 'YES',
      },
    });
    const roadmap = await prisma.roadmap.create({
      data: { userId: u.id, title: 'System design' },
    });
    const item = await prisma.roadmapItem.create({
      data: {
        userId: u.id,
        roadmapId: roadmap.id,
        section: 'Basics',
        title: 'Caching',
        status: 'DONE',
        completedAt: new Date('2026-12-11T15:00:00Z'),
        askedInInterview: true,
        notes: 'my notes',
      },
    });
    await prisma.jobApplication.create({
      data: { userId: u.id, company: 'Acme', role: 'Backend' },
    });
    await prisma.agentConversation.create({
      data: { userId: u.id, title: 'Plan' },
    });
    await prisma.agentMemory.create({
      data: { userId: u.id, text: 'Prefers mornings' },
    });
    return { problem, item, roadmap };
  }

  it('sums the stretch from the records', async () => {
    await seed(user);
    const r = await stretchOf(user, now);
    expect(r.startedOn).toBe('2026-12-09');
    expect(r.endedOn).toBe('2026-12-12');
    expect(r.goals).toEqual({ listed: 2, done: 1 });
    expect(r.minutes).toBe(30);
    expect(r.problemsSolved).toBe(1);
    expect(r.itemsDone).toBe(1);
    expect(r.applications).toBe(1);
    expect(r.goalsDone).toEqual(['Two Sum']);
    expect(r.targets).toEqual(['Offer by March']);
    expect(r.daysCounted).toBeGreaterThanOrEqual(1);
  });

  it('refuses without the word RESET', async () => {
    await expect(
      resetWorkspace(
        user,
        {
          confirm: 'reset me',
          keep: false,
          nextDays: null,
          requestId: randomUUID(),
        },
        now,
      ),
    ).rejects.toThrow('Type RESET');
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(1);
  });

  it('keeps the sprint once, clears the activity, and leaves the rest at zero', async () => {
    const requestId = randomUUID();
    const done = await resetWorkspace(
      user,
      {
        confirm: 'RESET',
        keep: true,
        name: 'December push',
        note: 'Mornings work',
        nextDays: 7,
        requestId,
      },
      now,
    );
    expect(done.sprintId).toBeTruthy();
    // The Silsila event of the deleted goal is queued for the sync to delete.
    expect(done.events).toBe(1);
    expect(
      (
        await prisma.calendarConnection.findUniqueOrThrow({
          where: { userId: user.id },
        })
      ).pendingEventDeletes,
    ).toEqual(['ev-1']);
    const sprint = await prisma.sprint.findUniqueOrThrow({
      where: { id: done.sprintId! },
    });
    expect(sprint.name).toBe('December push');
    expect(sprint.note).toBe('Mornings work');
    const report = sprint.report as {
      goals: { done: number };
      minutes: number;
    };
    expect(report.goals.done).toBe(1);
    expect(report.minutes).toBe(30);
    const data = sprint.data as { actualSessions: unknown[]; format: string };
    expect(data.format).toBe('careeros-export');
    expect(data.actualSessions).toHaveLength(1);

    // Activity is gone.
    for (const n of await Promise.all([
      prisma.weekGoal.count({ where: { userId: user.id } }),
      prisma.actualSession.count({ where: { userId: user.id } }),
      prisma.dsaAttempt.count({ where: { userId: user.id } }),
      prisma.jobApplication.count({ where: { userId: user.id } }),
      prisma.agentConversation.count({ where: { userId: user.id } }),
      prisma.goal.count({ where: { userId: user.id } }),
      prisma.timeBlock.count({
        where: { dailyPlan: { userId: user.id }, title: 'Two Sum' },
      }),
    ]))
      expect(n).toBe(0);
    // Roadmaps, problems and routines stay, at zero.
    const item = await prisma.roadmapItem.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(item).toMatchObject({
      status: 'NOT_STARTED',
      completedAt: null,
      askedInInterview: false,
      notes: 'my notes',
    });
    const problem = await prisma.dsaProblem.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(problem).toMatchObject({
      attemptsCount: 0,
      confidence: 'RED',
      revisionStartedOn: null,
      revisionOutcomes: [],
    });
    expect(
      await prisma.routineBlock.count({ where: { userId: user.id } }),
    ).toBe(1);
    // The sprint starts today with its length; today is planned again from the routine.
    const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(u.sprintStartedOn?.toISOString().slice(0, 10)).toBe('2026-12-12');
    expect(u.sprintDays).toBe(7);
    expect(u.activeGoalId).toBeNull();
    const today = await prisma.timeBlock.findMany({
      where: { dailyPlan: { userId: user.id, date: new Date('2026-12-12') } },
    });
    expect(today.map((b) => [b.title, b.status])).toEqual([
      ['Evening DSA', 'PLANNED'],
    ]);

    // The same press again keeps nothing twice.
    const again = await resetWorkspace(
      user,
      { confirm: 'RESET', keep: true, nextDays: 7, requestId },
      now,
    );
    expect(again.sprintId).toBe(done.sprintId);
    expect(await prisma.sprint.count({ where: { userId: user.id } })).toBe(1);
  });

  it('starts fresh without keeping, and leaves another owner alone', async () => {
    await seed(other);
    const before = await prisma.actualSession.count({
      where: { userId: other.id },
    });
    const done = await resetWorkspace(
      user,
      {
        confirm: 'RESET',
        keep: false,
        nextDays: null,
        requestId: randomUUID(),
      },
      now,
    );
    expect(done.sprintId).toBeNull();
    expect(await prisma.sprint.count({ where: { userId: user.id } })).toBe(1);
    expect(
      await prisma.actualSession.count({ where: { userId: other.id } }),
    ).toBe(before);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .sprintDays,
    ).toBeNull();
  });

  it('the same press twice does nothing, and an empty stretch is not kept', async () => {
    const requestId = randomUUID();
    await prisma.quickNote.create({ data: { userId: user.id, body: 'after' } });
    await resetWorkspace(
      user,
      { confirm: 'RESET', keep: false, nextDays: null, requestId },
      now,
    );
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      0,
    );
    await prisma.quickNote.create({ data: { userId: user.id, body: 'kept' } });
    const again = await resetWorkspace(
      user,
      { confirm: 'RESET', keep: false, nextDays: null, requestId },
      now,
    );
    expect(again.already).toBe(true);
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      1,
    );
    // A second tab's Save on a stretch with nothing in it keeps no sprint.
    await prisma.quickNote.deleteMany({ where: { userId: user.id } });
    const sprints = await prisma.sprint.count({ where: { userId: user.id } });
    const empty = await resetWorkspace(
      user,
      { confirm: 'RESET', keep: true, nextDays: null, requestId: randomUUID() },
      now,
    );
    expect(empty.sprintId).toBeNull();
    expect(await prisma.sprint.count({ where: { userId: user.id } })).toBe(
      sprints,
    );
  });

  it('keeps today’s sent reminders and the owner’s own still to ring', async () => {
    const at = (iso: string) => new Date(iso);
    await prisma.notificationLog.createMany({
      data: [
        {
          userId: user.id,
          type: 'DAILY_PROGRESS',
          title: 't',
          body: 'b',
          scheduledFor: at('2026-12-12T13:00:00Z'),
          sentAt: at('2026-12-12T13:00:00Z'),
          dedupeKey: `sent-today-${user.id}`,
        },
        {
          userId: user.id,
          type: 'DAILY_PROGRESS',
          title: 't',
          body: 'b',
          scheduledFor: at('2026-12-11T13:00:00Z'),
          sentAt: at('2026-12-11T13:00:00Z'),
          dedupeKey: `sent-old-${user.id}`,
        },
        {
          userId: user.id,
          type: 'REMINDER',
          title: 't',
          body: 'Call back',
          scheduledFor: at('2026-12-12T20:00:00Z'),
          dedupeKey: `own-${user.id}`,
        },
        {
          userId: user.id,
          type: 'DAILY_PROGRESS',
          title: 't',
          body: 'b',
          scheduledFor: at('2026-12-12T20:00:00Z'),
          dedupeKey: `pending-${user.id}`,
        },
      ],
    });
    await resetWorkspace(
      user,
      {
        confirm: 'RESET',
        keep: false,
        nextDays: null,
        requestId: randomUUID(),
      },
      now,
    );
    const left = await prisma.notificationLog.findMany({
      where: { userId: user.id },
      select: { dedupeKey: true },
    });
    expect(left.map((n) => n.dedupeKey).sort()).toEqual(
      [`own-${user.id}`, `sent-today-${user.id}`].sort(),
    );
  });

  it('a carried goal counts once, and a time already begun is not planned again', async () => {
    const u = { id: `wi169-${randomUUID()}`, timezone: zone };
    await prisma.user.create({
      data: { ...u, name: 'C', email: `${u.id}@example.com` },
    });
    try {
      const first = await prisma.weekGoal.create({
        data: {
          userId: u.id,
          title: 'Trees',
          ordering: 0,
          weekStart: new Date('2026-11-30'),
          settledAt: new Date('2026-12-06T12:00:00Z'),
        },
      });
      await prisma.weekGoal.create({
        data: {
          userId: u.id,
          title: 'Trees',
          ordering: 0,
          weekStart: new Date('2026-12-07'),
          carriedFromId: first.id,
          completedAt: new Date('2026-12-08T15:00:00Z'),
        },
      });
      expect((await stretchOf(u, now)).goals).toEqual({ listed: 1, done: 1 });
      // 09:30 to 10:30 Toronto: begun at 10:00 when Start fresh is pressed.
      await prisma.routineBlock.create({
        data: {
          userId: u.id,
          title: 'Morning',
          category: 'DSA',
          startLocal: '09:30',
          endLocal: '10:30',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
        },
      });
      await resetWorkspace(
        u,
        {
          confirm: 'RESET',
          keep: false,
          nextDays: null,
          requestId: randomUUID(),
        },
        now,
      );
      const today = await prisma.timeBlock.findMany({
        where: { dailyPlan: { userId: u.id, date: new Date('2026-12-12') } },
      });
      expect(today.map((b) => b.status)).toEqual(['CANCELLED']);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  });

  it('a length chosen after a long sprint counts from today', async () => {
    const u = { id: `wi169-${randomUUID()}`, timezone: zone };
    await prisma.user.create({
      data: {
        ...u,
        name: 'L',
        email: `${u.id}@example.com`,
        sprintStartedOn: new Date('2026-12-01'),
      },
    });
    try {
      await setSprintDays(u, 7, now);
      let row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
      expect(row.sprintStartedOn?.toISOString().slice(0, 10)).toBe(
        '2026-12-12',
      );
      // A longer length that still covers the days so far keeps the start.
      await prisma.user.update({
        where: { id: u.id },
        data: { sprintStartedOn: new Date('2026-12-08') },
      });
      await setSprintDays(u, 14, now);
      row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
      expect(row.sprintStartedOn?.toISOString().slice(0, 10)).toBe(
        '2026-12-08',
      );
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  });

  it('after a length runs out any length counts from today, and a stretch never starts before the last Start fresh', async () => {
    const u = { id: `wi169-${randomUUID()}`, timezone: zone };
    await prisma.user.create({
      data: {
        ...u,
        name: 'E',
        email: `${u.id}@example.com`,
        sprintStartedOn: new Date('2026-12-03'),
        sprintDays: 7,
        freshOn: new Date('2026-12-03'),
      },
    });
    try {
      // Day 10 of a 7-day sprint: choosing 14 starts a new count today.
      await setSprintDays(u, 14, now);
      const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
      expect(row.sprintStartedOn?.toISOString().slice(0, 10)).toBe(
        '2026-12-12',
      );
      // Work logged for a day before the last Start fresh stays outside the stretch.
      await prisma.actualSession.create({
        data: {
          userId: u.id,
          category: 'DSA',
          startedAt: new Date('2026-12-01T15:00:00Z'),
          endedAt: new Date('2026-12-01T15:30:00Z'),
        },
      });
      const r = await stretchOf(row, now);
      expect(r.startedOn).toBe('2026-12-03');
      expect(r.minutes).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  });

  it('a stretch of only a Target and a note is kept, and an older application starts it', async () => {
    const u = { id: `wi169-${randomUUID()}`, timezone: zone };
    await prisma.user.create({
      data: { ...u, name: 'T', email: `${u.id}@example.com` },
    });
    try {
      await prisma.goal.create({
        data: { userId: u.id, title: 'Land a backend job', category: 'Career' },
      });
      await prisma.quickNote.create({
        data: { userId: u.id, body: 'Ask Asha about referrals' },
      });
      await prisma.jobApplication.create({
        data: {
          userId: u.id,
          company: 'Acme',
          role: 'Backend',
          createdAt: new Date('2026-12-01T15:00:00Z'),
        },
      });
      const r = await stretchOf(u, now);
      expect(r.startedOn).toBe('2026-12-01');
      expect(r.notes).toBe(1);
      const done = await resetWorkspace(
        u,
        {
          confirm: 'RESET',
          keep: true,
          nextDays: null,
          requestId: randomUUID(),
        },
        now,
      );
      expect(done.sprintId).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  });

  it('a sprint is deleted only by its owner', async () => {
    const s = await prisma.sprint.findFirstOrThrow({
      where: { userId: user.id },
    });
    await expect(deleteSprint(other, s.id)).rejects.toThrow('already gone');
    await deleteSprint(user, s.id);
    expect(await prisma.sprint.count({ where: { userId: user.id } })).toBe(0);
  });

  it('a length chosen before any Start fresh begins today', async () => {
    await prisma.user.update({
      where: { id: other.id },
      data: { sprintStartedOn: null },
    });
    await setSprintDays(other, 14);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
    expect(u.sprintDays).toBe(14);
    expect(u.sprintStartedOn).not.toBeNull();
    // The stretch still covers what was recorded before it.
    const r = await stretchOf(
      { ...other, sprintStartedOn: u.sprintStartedOn },
      new Date(),
    );
    expect(r.minutes).toBe(30);
  });
});
