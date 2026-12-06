import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { setTimezone } from '../src/features/account/service';
import { ownKinds } from '../src/features/schedule/page-data';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Changing the timezone (WI-153)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `tz-${randomUUID()}` },
    other = { id: `tz-${randomUUID()}` };
  const zones = async (id: string) => ({
    user: (await prisma.user.findUniqueOrThrow({ where: { id } })).timezone,
    prefs: (
      await prisma.notificationPreference.findMany({
        where: { userId: id },
        orderBy: { type: 'asc' },
      })
    ).map((p) => p.timezone),
  });

  beforeAll(async () => {
    for (const u of [user, other]) {
      await prisma.user.create({
        data: {
          id: u.id,
          email: `${u.id}@example.com`,
          name: 'Timezone test',
          timezone: 'America/Toronto',
        },
      });
      await prisma.notificationPreference.createMany({
        data: (['DAILY_PROGRESS', 'DSA_REVISION'] as const).map((type) => ({
          userId: u.id,
          type,
          timezone: 'America/Toronto',
        })),
      });
    }
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });

  it('moves the owner and their reminder preferences, and nobody else', async () => {
    expect(await setTimezone(user, 'Asia/Kolkata')).toBe('Asia/Kolkata');
    expect(await zones(user.id)).toEqual({
      user: 'Asia/Kolkata',
      prefs: ['Asia/Kolkata', 'Asia/Kolkata'],
    });
    expect(await zones(other.id)).toEqual({
      user: 'America/Toronto',
      prefs: ['America/Toronto', 'America/Toronto'],
    });
  });

  it('saves the areas with it from the first screen', async () => {
    await setTimezone(user, 'America/Toronto', {
      practiceOn: false,
      jobsOn: true,
    });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row).toMatchObject({
      timezone: 'America/Toronto',
      practiceOn: false,
      jobsOn: true,
    });
    // Settings → Account changes the zone alone.
    await setTimezone(user, 'Europe/London');
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    ).toMatchObject({ timezone: 'Europe/London', practiceOn: false });
  });

  it('refuses a zone that is not an IANA name and changes nothing', async () => {
    for (const bad of ['Mars/Base', '+05:30', 42, null])
      await expect(setTimezone(user, bad)).rejects.toThrow(
        'Timezone: choose a zone from the list',
      );
    expect((await zones(user.id)).user).toBe('Europe/London');
  });
});

describe.skipIf(!url)('The owner’s own kinds (WI-153)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `kinds-${randomUUID()}` },
    other = { id: `kinds-${randomUUID()}` };

  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'Kinds test' },
      });
    await prisma.routineBlock.create({
      data: {
        userId: user.id,
        title: 'Old routine',
        category: 'Maths',
        weekdays: [1],
        startLocal: '07:00',
        endLocal: '08:00',
        updatedAt: new Date('2026-11-01T12:00:00Z'),
      },
    });
    const plan = await prisma.dailyPlan.create({
      data: { userId: user.id, date: new Date('2026-12-01') },
    });
    for (const [category, at] of [
      ['English', '2026-12-01T15:00:00Z'],
      ['Maths', '2026-11-20T15:00:00Z'],
    ] as const)
      await prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title: category,
          category,
          plannedStart: new Date(at),
          plannedEnd: new Date(+new Date(at) + 3600000),
        },
      });
    await prisma.weekGoal.create({
      data: {
        userId: user.id,
        title: 'Read',
        category: 'Reading',
        ordering: 0,
        weekStart: new Date('2026-11-30'),
      },
    });
    await prisma.routineBlock.create({
      data: {
        userId: other.id,
        title: 'Theirs',
        category: 'Secret kind',
        weekdays: [1],
        startLocal: '07:00',
        endLocal: '08:00',
      },
    });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.$disconnect();
  });

  it('lists each kind once, the latest first, from the owner’s rows only', async () => {
    const kinds = await ownKinds(user);
    expect(kinds.slice(1)).toEqual(['English', 'Maths']);
    // The week's goal was written just now, so it is the latest.
    expect(kinds[0]).toBe('Reading');
    expect(kinds).not.toContain('Secret kind');
    expect(await ownKinds({ id: `none-${randomUUID()}` })).toEqual([]);
  });
});
