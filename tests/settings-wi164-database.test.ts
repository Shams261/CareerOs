import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { deliverPending } from '../src/features/push/service';
import { saveLearningReminder } from '../src/features/learning/service';
import { exportOwnerData } from '../src/server/export';
import { checkZone, zoneChangeLines } from '../src/features/account/service';

/**
 * WI-164: the Settings review of 2026-12-11, the bugs that live in the records. Each test names
 * the finding it holds down.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Settings bugs (WI-164)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const make = () => ({
    id: `s164-${randomUUID()}`,
    timezone: 'America/Toronto',
  });
  const users: { id: string; timezone: string }[] = [];
  const owner = async (data: Record<string, unknown> = {}) => {
    const user = make();
    users.push(user);
    await prisma.user.create({
      data: {
        id: user.id,
        email: `${user.id}@example.com`,
        name: 'Settings test',
        timezone: user.timezone,
        ...data,
      },
    });
    return user;
  };
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: users.map((u) => u.id) } },
    });
    await prisma.$disconnect();
  });

  describe('"Your reminders" off (review B, the owner’s rule: nothing rings)', () => {
    const cfg = {
      publicKey: 'pk',
      privateKey: 'sk',
      subject: 'mailto:x@example.com',
    };
    const now = new Date('2026-12-11T15:00:00Z');
    const reminder = (userId: string, words: string, at: Date) =>
      prisma.notificationLog.create({
        data: {
          userId,
          type: 'REMINDER',
          title: 'Reminder',
          body: words,
          scheduledFor: at,
          dedupeKey: `reminder:${userId}:${randomUUID()}`,
          inAppOnly: false,
          metadata: { source: 'own', push: words },
        },
      });
    const subscribe = (userId: string) =>
      prisma.pushSubscription.create({
        data: {
          userId,
          endpoint: `https://push.example.com/${userId}`,
          p256dh: 'p',
          auth: 'a',
        },
      });
    let off: { id: string; timezone: string };
    let on: { id: string; timezone: string };
    beforeAll(async () => {
      off = await owner({ remindOwn: false });
      on = await owner({ remindOwn: true });
      await subscribe(off.id);
      await subscribe(on.id);
    });

    it('does not push a waiting reminder at its minute, and keeps it in the bell', async () => {
      const silent = await reminder(
        off.id,
        'call the recruiter',
        new Date(+now - 30_000),
      );
      const rings = await reminder(on.id, 'stretch', new Date(+now - 30_000));
      const sent: string[] = [];
      const sender = async (sub: { endpoint: string }) => {
        sent.push(sub.endpoint);
        return 201;
      };
      await deliverPending(now, sender as never, cfg);
      expect(sent).toContain(`https://push.example.com/${on.id}`);
      expect(sent).not.toContain(`https://push.example.com/${off.id}`);
      const kept = await prisma.notificationLog.findUniqueOrThrow({
        where: { id: silent.id },
      });
      // Not sent, still unread in the bell, and never pushed later.
      expect(kept.sentAt).toBeNull();
      expect(kept.readAt).toBeNull();
      expect(kept.inAppOnly).toBe(true);
      expect(
        (
          await prisma.notificationLog.findUniqueOrThrow({
            where: { id: rings.id },
          })
        ).sentAt,
      ).not.toBeNull();
    });

    it('turning the switch on later never pushes the one whose time passed; one still ahead rings', async () => {
      await prisma.user.update({
        where: { id: off.id },
        data: { remindOwn: true },
      });
      const ahead = await reminder(
        off.id,
        'later today',
        new Date(+now + 600_000),
      );
      const sent: string[] = [];
      const sender = async (sub: { endpoint: string }) => {
        sent.push(sub.endpoint);
        return 201;
      };
      // A minute later: the passed one is in-app only, the one ahead is not due yet.
      await deliverPending(new Date(+now + 60_000), sender as never, cfg);
      expect(sent).not.toContain(`https://push.example.com/${off.id}`);
      // At its own minute the one still ahead rings.
      await deliverPending(new Date(+now + 630_000), sender as never, cfg);
      expect(sent.filter((e) => e.endsWith(off.id))).toHaveLength(1);
      expect(
        (
          await prisma.notificationLog.findUniqueOrThrow({
            where: { id: ahead.id },
          })
        ).sentAt,
      ).not.toBeNull();
    });
  });

  describe('The Revision reminder: the switch and the time are saved apart (review L)', () => {
    const prefs = async (userId: string) =>
      (
        await prisma.notificationPreference.findMany({
          where: { userId, type: { in: ['TECHNICAL_REVIEW', 'DSA_REVISION'] } },
          orderBy: { type: 'asc' },
        })
      ).map((p) => `${p.type} ${p.enabled ? 'on' : 'off'} ${p.preferredTime}`);

    it('a switch from a tab that is out of date keeps the time another tab saved', async () => {
      const user = await owner();
      await saveLearningReminder(user, {
        enabled: true,
        preferredTime: '18:00',
      });
      // Tab A saves a new time; tab B, still showing 18:00, turns the reminder off.
      await saveLearningReminder(user, { preferredTime: '07:15' });
      await saveLearningReminder(user, { enabled: false });
      expect(await prefs(user.id)).toEqual([
        'DSA_REVISION off 07:15',
        'TECHNICAL_REVIEW off 07:15',
      ]);
      // And the time form keeps the switch as it is stored.
      await saveLearningReminder(user, { preferredTime: '09:30' });
      expect(await prefs(user.id)).toEqual([
        'DSA_REVISION off 09:30',
        'TECHNICAL_REVIEW off 09:30',
      ]);
    });

    it('starts from off at 18:00 when nothing is stored, and refuses an empty change', async () => {
      const user = await owner();
      await saveLearningReminder(user, { enabled: true });
      expect(await prefs(user.id)).toEqual([
        'DSA_REVISION on 18:00',
        'TECHNICAL_REVIEW on 18:00',
      ]);
      await expect(saveLearningReminder(user, {})).rejects.toThrow();
    });
  });

  describe('The export says how the app was set (review J)', () => {
    it('holds the areas, the switches, the bridges and a reminder’s words', async () => {
      const user = await owner({
        practiceOn: false,
        jobsOn: true,
        remindPlan: false,
        remindOwn: false,
        rumiAsksFirst: true,
      });
      await prisma.streakRepair.create({
        data: {
          userId: user.id,
          day: new Date('2026-12-05'),
          reason: 'travel',
        },
      });
      await prisma.notificationLog.create({
        data: {
          userId: user.id,
          type: 'REMINDER',
          title: 'Reminder',
          body: 'call the recruiter',
          scheduledFor: new Date('2026-12-11T15:00:00Z'),
          dedupeKey: `reminder:${user.id}:${randomUUID()}`,
        },
      });
      const data = await exportOwnerData(
        user.id,
        new Date('2026-12-11T04:30:00Z'),
      );
      expect(data.user).toMatchObject({
        practiceOn: false,
        jobsOn: true,
        remindPlan: false,
        remindGoal: true,
        remindWrap: true,
        remindOwn: false,
        rumiAsksFirst: true,
        activeGoalId: null,
        currentDsaTopicId: null,
      });
      expect(
        data.streakBridges.map((b) => [
          b.day.toISOString().slice(0, 10),
          b.reason,
        ]),
      ).toEqual([['2026-12-05', 'travel']]);
      expect(data.notifications.map((n) => n.body)).toEqual([
        'call the recruiter',
      ]);
      // Still nothing that is not the owner's to carry: no token, key or session.
      expect(JSON.stringify(data)).not.toMatch(/p256dh|tokenHash|refreshToken/);
    });
  });

  describe('A timezone change is shown before it is saved (review D)', () => {
    it('says the new day, the days that are counted again and the shift of planned times', async () => {
      const user = await owner();
      const session = (start: string) =>
        prisma.actualSession.create({
          data: {
            userId: user.id,
            category: 'Reading',
            startedAt: new Date(start),
            endedAt: new Date(+new Date(start) + 30 * 60_000),
          },
        });
      // 22:30 on Mon 7 Dec in Toronto is 09:00 on Tue 8 Dec in Kolkata: two days there, one here.
      await session('2026-12-08T03:30:00Z');
      await session('2026-12-08T14:00:00Z');
      // 21:00 on Thu 10 Dec in Toronto, 07:30 on Fri 11 Dec in Kolkata.
      const now = new Date('2026-12-11T02:00:00Z');
      const lines = await zoneChangeLines(user, 'Asia/Kolkata', now);
      expect(lines[0]).toBe(
        'It is 7:30 AM there now, so today becomes Fri 11 Dec.',
      );
      expect(lines[1]).toContain('2 days counted becomes 1');
      expect(lines[1]).toContain('Earlier weeks on Progress may change.');
      expect(lines[2]).toContain('10 hours 30 min later');
      expect(lines[3]).toContain('keep their clock time in the new zone');
      // The preview writes nothing.
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
          .timezone,
      ).toBe('America/Toronto');
    });

    it('says so when nothing moves', async () => {
      const user = await owner();
      const lines = await zoneChangeLines(
        user,
        'America/New_York',
        new Date('2026-12-11T15:00:00Z'),
      );
      expect(lines).toEqual([
        'It is 10:00 AM there now; today stays Fri 11 Dec.',
        'Your streak and your earlier weeks stay as they are.',
        'Reminder times you set (Revision, job follow-up) keep their clock time in the new zone.',
      ]);
    });

    it('still refuses what is not a zone', () => {
      expect(() => checkZone('Mars/Olympus')).toThrow(/choose a zone/);
      expect(checkZone(' Asia/Kolkata ')).toBe('Asia/Kolkata');
    });
  });
});
