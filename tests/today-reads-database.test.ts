import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { bellNotifications } from '../src/features/today/reads';
const url = process.env.TEST_DATABASE_URL;

/**
 * The bell's notifications (2026-12-04, the owner's ask; before it WI-145 kept Rumi's lines
 * off this list and dropped a reminder after a day). Everything sent in the last seven days
 * is listed, read or not, Rumi's reminders included, as one bounded read, newest first.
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
    expect(rows.map((r) => r.title)).toEqual([
      'STUDY_MORNING 0',
      'STUDY_EVENING 0',
      'INTERVIEW 0',
      'UPCOMING_BLOCK 1',
    ]);
    // A read one stays in the list, as read.
    expect(rows.map((r) => !!r.readAt)).toEqual([false, true, false, false]);
    await prisma.notificationLog.createMany({
      data: Array.from({ length: 70 }, (_, i) =>
        row('OVERDUE_TASK', i + 10, i),
      ),
    });
    expect(await bellNotifications(user, now)).toHaveLength(60);
  });
});
