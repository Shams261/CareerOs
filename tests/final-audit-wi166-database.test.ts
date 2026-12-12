import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { processNotifications } from '../src/features/notifications/service';
import { deliverPending } from '../src/features/push/service';
import { localInstant } from '../src/lib/time';

/**
 * WI-166: the final audit's T1-1 and T2-1, the owner's rule of 2026-12-12. In quiet hours
 * (22:00 to 07:30 unless the owner set others) only the owner's own reminders reach a device;
 * every other reminder waits in the bell, in-app only, and is never pushed later.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)(
  'Quiet hours hold every reminder but the owner’s own (WI-166)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const zone = 'America/Toronto';
    const users: string[] = [];
    const cfg = {
      publicKey: 'pk',
      privateKey: 'sk',
      subject: 'mailto:x@example.com',
    };
    const owner = async () => {
      const id = `q166-${randomUUID()}`;
      users.push(id);
      await prisma.user.create({
        data: {
          id,
          email: `${id}@example.com`,
          name: 'Quiet test',
          timezone: zone,
          jobsOn: true,
          remindOwn: true,
        },
      });
      await prisma.pushSubscription.create({
        data: {
          userId: id,
          endpoint: `https://push.example.com/${id}`,
          p256dh: 'p',
          auth: 'a',
        },
      });
      return id;
    };
    afterAll(async () => {
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.$disconnect();
    });

    it('makes a follow-up in quiet hours in-app only, and one by day as usual', async () => {
      const night = await owner();
      const day = await owner();
      for (const id of [night, day]) {
        await prisma.notificationPreference.create({
          data: { userId: id, type: 'JOB_FOLLOW_UP', preferredTime: '09:00' },
        });
        await prisma.jobApplication.create({
          data: {
            userId: id,
            company: 'Acme',
            role: 'Engineer',
            stage: 'APPLIED',
            nextAction: 'Follow up',
            nextActionDate: new Date('2026-12-10'),
          },
        });
      }
      // Night: 23:10 in Toronto. Day: 10:00. Each run reaches every owner; only these two count.
      await prisma.user.update({
        where: { id: day },
        data: { jobsOn: false },
      });
      await processNotifications(localInstant('2026-12-11', '23:10', zone));
      await prisma.user.update({ where: { id: day }, data: { jobsOn: true } });
      await prisma.user.update({
        where: { id: night },
        data: { jobsOn: false },
      });
      await processNotifications(localInstant('2026-12-12', '10:00', zone));
      const rows = await prisma.notificationLog.findMany({
        where: { userId: { in: [night, day] }, type: 'JOB_FOLLOW_UP' },
      });
      expect(rows.find((r) => r.userId === night)?.inAppOnly).toBe(true);
      expect(rows.find((r) => r.userId === day)?.inAppOnly).toBe(false);
    });

    it('at delivery, keeps any reminder but the owner’s own off the lock screen in quiet hours', async () => {
      const id = await owner();
      const now = localInstant('2026-12-11', '23:30', zone);
      const make = (type: 'UPCOMING_BLOCK' | 'REMINDER') =>
        prisma.notificationLog.create({
          data: {
            userId: id,
            type,
            title: type,
            body: type,
            scheduledFor: new Date(+now - 30_000),
            dedupeKey: `q166:${id}:${type}:${randomUUID()}`,
            inAppOnly: false,
            metadata: { push: type },
          },
        });
      const goal = await make('UPCOMING_BLOCK');
      const own = await make('REMINDER');
      const sent: string[] = [];
      await deliverPending(
        now,
        (async (sub: { endpoint: string }) => {
          sent.push(sub.endpoint);
          return 201;
        }) as never,
        cfg,
      );
      const kept = await prisma.notificationLog.findUniqueOrThrow({
        where: { id: goal.id },
      });
      expect(kept.sentAt).toBeNull();
      expect(kept.inAppOnly).toBe(true);
      expect(
        (
          await prisma.notificationLog.findUniqueOrThrow({
            where: { id: own.id },
          })
        ).sentAt,
      ).not.toBeNull();
      expect(sent.filter((e) => e.endsWith(id))).toHaveLength(1);
    });
  },
);
