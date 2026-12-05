import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { bellNotifications, everUsed } from '../src/features/today/reads';
const url = process.env.TEST_DATABASE_URL;

/**
 * The bell's notifications (2026-12-04, the owner's ask; before it WI-145 kept Rumi's lines
 * off this list and dropped a reminder after a day). Everything sent in the last seven days
 * and not read yet is listed, Rumi's reminders included, as one bounded read, newest first.
 * Since 2026-12-05 a read one leaves the list at once (the owner: after Clear, it is empty).
 */
describe.skipIf(!url)('bellNotifications (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `tr-${randomUUID()}`, timezone: 'America/Toronto' };
  const other = { id: `tr-${randomUUID()}`, timezone: 'America/Toronto' };
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });
  it('lists seven days of what was sent, Rumi’s reminders too, newest first and bounded', async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { ...u, name: 'T', email: `${u.id}@example.com` },
      });
    const now = new Date('2026-11-02T18:00:00Z');
    const row = (
      type: string,
      minutesAgo: number,
      n: number,
      over: { userId?: string; readAt?: Date } = {},
    ) => ({
      userId: user.id,
      type: type as 'UPCOMING_BLOCK',
      title: `${type} ${n}`,
      body: 'b',
      scheduledFor: new Date(+now - minutesAgo * 60000),
      dedupeKey: `${over.userId ?? user.id}:${type}:${n}`,
      ...over,
    });
    await prisma.notificationLog.createMany({
      data: [
        row('STUDY_MORNING', 1, 0),
        row('STUDY_EVENING', 2, 0, { readAt: now }),
        row('INTERVIEW', 3, 0),
        // Six days old: still listed. Eight days old, or not due yet: not listed.
        row('UPCOMING_BLOCK', 6 * 1440, 1),
        row('UPCOMING_BLOCK', 8 * 1440, 2),
        row('UPCOMING_BLOCK', -30, 3),
        // Another owner's is never read.
        row('INTERVIEW', 1, 9, { userId: other.id }),
      ],
    });
    const rows = await bellNotifications(user, now);
    // The read one (STUDY_EVENING) has left the list.
    expect(rows.map((r) => r.title)).toEqual([
      'STUDY_MORNING 0',
      'INTERVIEW 0',
      'UPCOMING_BLOCK 1',
    ]);
    expect(rows.every((r) => !r.readAt)).toBe(true);
    await prisma.notificationLog.createMany({
      data: Array.from({ length: 70 }, (_, i) =>
        row('OVERDUE_TASK', i + 10, i),
      ),
    });
    expect(await bellNotifications(user, now)).toHaveLength(60);
  });
  it('knows a workspace that has held a goal, so the welcome is not shown again on an empty day', async () => {
    // The owner's report of 2026-12-05: with the last routine deleted and a quiet day, the
    // welcome came back and went with the first goal.
    expect(await everUsed(other)).toBe(false);
    const plan = await prisma.dailyPlan.create({
      data: { userId: other.id, date: new Date('2026-11-30') },
    });
    await prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title: 'DSA practice',
        category: 'DSA',
        plannedStart: new Date('2026-11-30T12:30:00Z'),
        plannedEnd: new Date('2026-11-30T13:00:00Z'),
        status: 'SKIPPED',
      },
    });
    expect(await everUsed(other)).toBe(true);
    // Another owner's records never count.
    const third = { id: `tr-${randomUUID()}`, timezone: 'America/Toronto' };
    expect(await everUsed(third)).toBe(false);
  });
});
