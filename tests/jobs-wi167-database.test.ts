import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  changeStage,
  completeFollowUp,
  createApplication,
  funnelSnapshot,
  jobSnapshot,
  setFollowUp,
  stageUndo,
} from '../src/features/jobs/service';
import { restore } from '../src/features/undo/service';
import { jobReminderPrefix } from '../src/features/jobs/reminders';
import { followUpVersion } from '../src/features/jobs/domain';
import { forgetAll } from '../src/server/memo';

/** WI-167: the final audit's Jobs findings, reproduced on a disposable database. */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Jobs: the final audit’s rest (WI-167)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `wi167-${randomUUID()}`, timezone: 'America/Toronto' },
    other = { id: `wi167-${randomUUID()}`, timezone: 'America/Toronto' };
  // Fri 11 Dec 2026 10:00 Toronto.
  const now = new Date('2026-12-11T15:00:00Z');
  const later = (minutes: number) => new Date(+now + minutes * 60_000);
  let n = 0;
  const add = (over: Record<string, unknown> = {}) =>
    createApplication(
      user,
      {
        requestId: randomUUID(),
        company: `Audit ${++n}`,
        role: 'Backend',
        stage: 'APPLIED',
        ...over,
      },
      now,
    );
  const appOf = (id: string) =>
    prisma.jobApplication.findUniqueOrThrow({ where: { id } });
  // Through the Undo button: the payload travels as JSON.
  const undo = (u: { kind: string; payload: unknown }, who = user) =>
    restore(who, u.kind, JSON.parse(JSON.stringify(u.payload)));

  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { ...u, name: 'WI-167', email: `${u.id}@example.com` },
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });

  it('T2-4: a stage move undone is not counted in the funnel', async () => {
    const a = await add();
    const moved = await changeStage(
      user,
      { requestId: randomUUID(), id: a.id, stage: 'OFFER' },
      later(1),
    );
    forgetAll();
    // Before the Undo the move counts: Applied through Offer.
    expect((await funnelSnapshot(user, later(2))).all).toEqual([1, 1, 1, 1, 1]);
    await undo(stageUndo(a.id, 'APPLIED', moved));
    forgetAll();
    expect((await appOf(a.id)).stage).toBe('APPLIED');
    // The audit's case: Applied only once undone.
    expect((await funnelSnapshot(user, later(3))).all).toEqual([1, 0, 0, 0, 0]);
    // History is append-only: both entries stay.
    expect(
      await prisma.jobActivity.count({
        where: { applicationId: a.id, type: 'STAGE_CHANGED' },
      }),
    ).toBe(2);
    // A move made again after the Undo counts.
    await changeStage(
      user,
      { requestId: randomUUID(), id: a.id, stage: 'FINAL' },
      later(4),
    );
    // A move back by hand is no Undo: Final stays reached.
    await changeStage(
      user,
      { requestId: randomUUID(), id: a.id, stage: 'APPLIED' },
      later(5),
    );
    forgetAll();
    expect((await funnelSnapshot(user, later(6))).all).toEqual([1, 1, 1, 1, 0]);
  });

  it('T2-11: Done on a job step has an Undo that brings the step back exactly', async () => {
    const a = await add({ company: 'Step Co' });
    await setFollowUp(
      user,
      {
        id: a.id,
        nextAction: 'Email the recruiter',
        nextActionDate: '2026-12-10',
        actionOwner: 'COMPANY',
      },
      now,
    );
    const before = await appOf(a.id);
    // A reminder about the step waits in the bell.
    const reminder = await prisma.notificationLog.create({
      data: {
        userId: user.id,
        type: 'JOB_FOLLOW_UP',
        title: 'Step Co: Email the recruiter',
        body: 'Due today.',
        scheduledFor: now,
        dedupeKey: `${jobReminderPrefix(user.id, 'JOB_FOLLOW_UP', a.id)}2026-12-10`,
      },
    });
    const done = await completeFollowUp(
      user,
      {
        requestId: randomUUID(),
        id: a.id,
        version: followUpVersion(before),
        actionOwner: 'ME',
      },
      later(1),
    );
    expect(await appOf(a.id)).toMatchObject({
      nextAction: null,
      nextActionDate: null,
      actionOwner: 'ME',
    });
    expect('undo' in done && done.undo).toMatchObject({
      kind: 'restore-follow-up',
      payload: { id: a.id, reminders: [reminder.id] },
    });
    if (!('undo' in done)) throw new Error('no undo');

    // Someone else's Undo reaches nothing.
    await expect(undo(done.undo, other)).rejects.toThrow(/not found/);
    expect(await undo(done.undo)).toBe('Step restored.');
    const back = await appOf(a.id);
    expect(back).toMatchObject({
      nextAction: 'Email the recruiter',
      nextActionDate: new Date('2026-12-10'),
      actionOwner: 'COMPANY',
    });
    expect(followUpVersion(back)).toBe(followUpVersion(before));
    // Its reminder is back in the bell.
    expect(
      (
        await prisma.notificationLog.findUniqueOrThrow({
          where: { id: reminder.id },
        })
      ).readAt,
    ).toBeNull();
    // Append-only: Done stays a fact, the Undo is one more entry.
    const history = await prisma.jobActivity.findMany({
      where: {
        applicationId: a.id,
        type: { in: ['FOLLOW_UP_SET', 'FOLLOW_UP_DONE'] },
      },
      orderBy: { createdAt: 'asc' },
      select: { type: true, note: true },
    });
    expect(history.map((h) => h.type)).toEqual([
      'FOLLOW_UP_SET',
      'FOLLOW_UP_DONE',
      'FOLLOW_UP_SET',
    ]);
    expect(history[2].note).toMatch(/^Done undone: Email the recruiter/);
    // It runs once: a second press changes nothing.
    await expect(undo(done.undo)).rejects.toThrow(/changed since/);
    expect(followUpVersion(await appOf(a.id))).toBe(followUpVersion(before));
  });

  it('T2-11: the Undo never overwrites a step set since, nor reopens a closed one', async () => {
    const a = await add({ company: 'Newer Co' });
    await setFollowUp(
      user,
      { id: a.id, nextAction: 'Send the take-home', actionOwner: 'ME' },
      now,
    );
    const done = await completeFollowUp(
      user,
      {
        requestId: randomUUID(),
        id: a.id,
        version: followUpVersion(await appOf(a.id)),
        actionOwner: 'ME',
      },
      later(1),
    );
    if (!('undo' in done)) throw new Error('no undo');
    await setFollowUp(
      user,
      { id: a.id, nextAction: 'Book the onsite', actionOwner: 'ME' },
      later(2),
    );
    await expect(undo(done.undo)).rejects.toThrow(/changed since/);
    expect((await appOf(a.id)).nextAction).toBe('Book the onsite');

    const b = await add({ company: 'Closed Co' });
    await setFollowUp(
      user,
      { id: b.id, nextAction: 'Reply to the offer', actionOwner: 'ME' },
      now,
    );
    const doneB = await completeFollowUp(
      user,
      {
        requestId: randomUUID(),
        id: b.id,
        version: followUpVersion(await appOf(b.id)),
        actionOwner: 'ME',
      },
      later(1),
    );
    if (!('undo' in doneB)) throw new Error('no undo');
    await changeStage(
      user,
      { requestId: randomUUID(), id: b.id, stage: 'WITHDRAWN' },
      later(2),
    );
    await expect(undo(doneB.undo)).rejects.toThrow(/closed since/);
    expect((await appOf(b.id)).nextAction).toBeNull();
  });

  it('T2-11: a replayed Done (same request) changes nothing more and offers no Undo', async () => {
    const a = await add({ company: 'Replay Co' });
    await setFollowUp(
      user,
      { id: a.id, nextAction: 'Thank-you note', actionOwner: 'ME' },
      now,
    );
    const request = {
      requestId: randomUUID(),
      id: a.id,
      version: followUpVersion(await appOf(a.id)),
      actionOwner: 'ME',
    };
    const first = await completeFollowUp(user, request, later(1));
    const again = await completeFollowUp(user, request, later(2));
    expect('undo' in first).toBe(true);
    expect('undo' in again).toBe(false);
  });

  it('T2-16: the open list reads the closed applications’ names for the search', async () => {
    const closed = await add({ company: 'Ada Labs', role: 'Platform' });
    await changeStage(
      user,
      { requestId: randomUUID(), id: closed.id, stage: 'REJECTED' },
      later(1),
    );
    forgetAll();
    const open = await jobSnapshot(user, later(2), false);
    expect(open.apps.some((x) => x.id === closed.id)).toBe(false);
    expect(open.closedNames).toContainEqual({
      id: closed.id,
      company: 'Ada Labs',
      role: 'Platform',
    });
    expect(open.closed).toBe(open.closedNames.length);
    // Only names: no stage, notes or dates of a closed one.
    expect(Object.keys(open.closedNames[0]).sort()).toEqual([
      'company',
      'id',
      'role',
    ]);
    // The closed list reads its rows whole and needs no names.
    const all = await jobSnapshot(user, later(2), true);
    expect(all.closedNames).toEqual([]);
    expect(all.closed).toBe(open.closed);
  });
});
