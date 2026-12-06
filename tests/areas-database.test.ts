import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const { client, signedIn } = vi.hoisted(() => ({
  client: { value: null as unknown },
  signedIn: { id: '' },
}));
vi.mock('@/server/db', () => ({
  db: () => client.value,
  owner: async () =>
    (client.value as PrismaClient).user.findUniqueOrThrow({
      where: { id: signedIn.id },
    }),
}));
import { areaAction } from '../src/features/areas/actions';
import { searchCommands } from '../src/features/command/service';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-12-07';

/**
 * WI-153: Practice and Jobs switches. The action changes only the signed-in owner's own
 * flag; no problem, application, round or goal is touched, so turning an area back on shows
 * everything as it was.
 */
describe.skipIf(!url)('area switches (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const ids = [`areas-${randomUUID()}`, `areas-${randomUUID()}`];
  const [me, other] = ids;
  let problemId = '',
    applicationId = '',
    blockId = '';
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };
  const flags = (id: string) =>
    prisma.user.findUniqueOrThrow({
      where: { id },
      select: { practiceOn: true, jobsOn: true },
    });
  const records = async () => ({
    problem: await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: problemId },
    }),
    application: await prisma.jobApplication.findUniqueOrThrow({
      where: { id: applicationId },
    }),
    block: await prisma.timeBlock.findUniqueOrThrow({ where: { id: blockId } }),
  });

  beforeAll(async () => {
    for (const id of ids)
      await prisma.user.create({
        data: { id, email: `${id}@example.com`, name: 'Areas', timezone: zone },
      });
    signedIn.id = me;
    const topic = await prisma.dsaTopic.upsert({
      where: { name: 'Two Pointers' },
      create: { name: 'Two Pointers' },
      update: {},
    });
    problemId = (
      await prisma.dsaProblem.create({
        data: {
          userId: me,
          title: 'Northwind pairs',
          platform: 'LeetCode',
          problemUrl: 'https://leetcode.com/problems/two-sum-ii/',
          difficulty: 'MEDIUM',
          topicId: topic.id,
          nextRevisionAt: new Date(day),
        },
      })
    ).id;
    applicationId = (
      await prisma.jobApplication.create({
        data: {
          userId: me,
          company: 'Northwind Labs',
          role: 'Platform engineer',
          stage: 'APPLIED',
        },
      })
    ).id;
    const plan = await prisma.dailyPlan.create({
      data: { userId: me, date: new Date(day) },
    });
    blockId = (
      await prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title: 'Northwind pairs',
          category: 'DSA',
          plannedStart: localInstant(day, '18:00', zone),
          plannedEnd: localInstant(day, '19:00', zone),
          dsaProblemId: problemId,
        },
      })
    ).id;
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('a new workspace has both areas on', async () => {
    expect(await flags(me)).toEqual({ practiceOn: true, jobsOn: true });
  });

  it('turns only the owner’s own switch, and changes no record', async () => {
    const before = await records();
    const off = await areaAction(
      { message: '' },
      form({ area: 'practice', on: '0' }),
    );
    expect(off).toMatchObject({ ok: true, message: 'Practice is off.' });
    expect(await flags(me)).toEqual({ practiceOn: false, jobsOn: true });
    // Another workspace's row is never touched.
    expect(await flags(other)).toEqual({ practiceOn: true, jobsOn: true });
    expect(
      await areaAction({ message: '' }, form({ area: 'jobs', on: '0' })),
    ).toMatchObject({ ok: true, message: 'Jobs is off.' });
    expect(await flags(me)).toEqual({ practiceOn: false, jobsOn: false });
    // The problem, the application and the goal are exactly as they were.
    expect(await records()).toEqual(before);
    expect(
      await areaAction({ message: '' }, form({ area: 'practice', on: '1' })),
    ).toMatchObject({ ok: true, message: 'Practice is on.' });
    expect(
      await areaAction({ message: '' }, form({ area: 'jobs', on: '1' })),
    ).toMatchObject({ ok: true });
    expect(await flags(me)).toEqual({ practiceOn: true, jobsOn: true });
    expect(await records()).toEqual(before);
  });

  it('refuses an unknown area and changes nothing', async () => {
    const result = await areaAction(
      { message: '' },
      form({ area: 'userId', on: '0' }),
    );
    expect(result.ok).toBeFalsy();
    expect(result.message).toBe('Unknown area.');
    expect(await flags(me)).toEqual({ practiceOn: true, jobsOn: true });
  });

  it('the command bar’s search finds nothing of an area that is off', async () => {
    const found = async () =>
      (
        await searchCommands(
          await prisma.user.findUniqueOrThrow({ where: { id: me } }),
          'northwind',
        )
      ).map((c) => c.id);
    expect(await found()).toEqual(
      expect.arrayContaining([`problem:${problemId}`, `job:${applicationId}`]),
    );
    await prisma.user.update({
      where: { id: me },
      data: { practiceOn: false, jobsOn: false },
    });
    expect(await found()).toEqual([]);
    await prisma.user.update({
      where: { id: me },
      data: { practiceOn: true, jobsOn: true },
    });
  });
});
