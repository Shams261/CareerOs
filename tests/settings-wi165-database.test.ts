import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { saveJobReminders } from '../src/features/jobs/applications';

/**
 * WI-165: in the redrawn Settings a job reminder's switch is on its row and its time behind a
 * link, so each is saved alone. What is not sent is kept, read inside the owner lock.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Job reminders, each value saved alone (WI-165)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `s165-${randomUUID()}`, timezone: 'America/Toronto' };
  // The follow-up's own value is its time, the interview's its lead in minutes.
  const prefs = async () =>
    (
      await prisma.notificationPreference.findMany({
        where: { userId: user.id },
      })
    )
      .map(
        (p) =>
          `${p.type} ${p.enabled ? 'on' : 'off'} ${p.type === 'INTERVIEW' ? p.offsetMinutes : p.preferredTime}`,
      )
      .sort();
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: user.id } });
    await prisma.$disconnect();
  });

  it('a switch keeps the time, a time keeps the switch, and nothing stored starts off', async () => {
    await prisma.user.create({
      data: {
        id: user.id,
        email: `${user.id}@example.com`,
        name: 'Settings test',
        timezone: user.timezone,
      },
    });
    // Nothing stored yet: one switch makes both rows, the other one off at its default.
    await saveJobReminders(user, { followUpEnabled: true });
    expect(await prefs()).toEqual([
      'INTERVIEW off 60',
      'JOB_FOLLOW_UP on 09:00',
    ]);
    // The panel's times touch neither switch.
    await saveJobReminders(user, {
      followUpTime: '08:15',
      interviewOffset: '180',
    });
    expect(await prefs()).toEqual([
      'INTERVIEW off 180',
      'JOB_FOLLOW_UP on 08:15',
    ]);
    // The other row's switch touches neither time, nor the first switch.
    await saveJobReminders(user, { interviewEnabled: true });
    await saveJobReminders(user, { followUpEnabled: false });
    expect(await prefs()).toEqual([
      'INTERVIEW on 180',
      'JOB_FOLLOW_UP off 08:15',
    ]);
  });

  it('still refuses a lead outside ten minutes to four hours', async () => {
    await expect(
      saveJobReminders(user, { interviewOffset: '5' }),
    ).rejects.toThrow();
    await expect(
      saveJobReminders(user, { interviewOffset: '300' }),
    ).rejects.toThrow();
  });
});
