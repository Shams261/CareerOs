/**
 * WI-162, Part 8: the owner's two sentences. "Remind me in 20 minutes" sets a one-off reminder
 * in the owner's words that rings at its minute, even in quiet hours, shows on Home and in
 * Settings while it waits, and can be removed with Undo; "set a routine every morning at 7" is a
 * card that says exactly what its press will do.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';

vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));

import { sendMessage } from '../src/features/agent/service';
import { runWrite, undoWrite } from '../src/features/agent/writes';
import { applyRequest, undoRequest } from '../src/features/agent/requests';
import { readActions } from '../src/features/agent/write-domain';
import { readRequests } from '../src/features/agent/request-domain';
import { restore } from '../src/features/undo/service';
import { deliverPending } from '../src/features/push/service';
import { pushPayload } from '../src/features/push/domain';
import { bellNotifications } from '../src/features/today/reads';
import {
  reminderInstant,
  reminderRefusal,
} from '../src/features/notifications/own-reminder-domain';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-11-03'; // a Tuesday
const now = localInstant(day, '10:00', zone);

describe('when a reminder rings, and what is refused (Part 8, pure)', () => {
  it('rings at now plus the minutes, or at the day and local time', () => {
    expect(reminderInstant({ words: 'x', minutes: 20 }, now, zone)).toEqual(
      new Date(+now + 20 * 60_000),
    );
    expect(
      reminderInstant({ words: 'x', day, time: '18:00' }, now, zone),
    ).toEqual(localInstant(day, '18:00', zone));
    // A time the clocks skip (spring forward, 8 Mar 2026 in Toronto) is refused.
    expect(() =>
      reminderInstant(
        { words: 'x', day: '2026-03-08', time: '02:30' },
        now,
        zone,
      ),
    ).toThrow(/does not exist/);
    expect(reminderInstant({ words: 'x' }, now, zone)).toBeNull();
  });
  it('refuses a passed time, a far one, a full list and the switch off', () => {
    const ok = { at: new Date(+now + 60_000), now, waiting: 0, on: true };
    expect(reminderRefusal(ok)).toBeNull();
    expect(reminderRefusal({ ...ok, on: false })).toMatch(/reminders are off/);
    expect(reminderRefusal({ ...ok, at: new Date(+now - 1) })).toMatch(
      /passed/,
    );
    expect(
      reminderRefusal({ ...ok, at: new Date(+now + 31 * 86_400_000) }),
    ).toMatch(/30 days/);
    expect(reminderRefusal({ ...ok, waiting: 20 })).toMatch(/20 reminders/);
    expect(reminderRefusal({ ...ok, at: null })).toMatch(/Say when/);
  });
});

const zdrList = { data: [{ model_id: MODEL, tag: ENDPOINT }] };
const endpointList = {
  data: {
    endpoints: [
      {
        tag: ENDPOINT,
        supported_parameters: [
          'max_tokens',
          'response_format',
          'structured_outputs',
          'tools',
          'tool_choice',
        ],
        pricing: { prompt: '0.0000001', completion: '0.0000005' },
      },
    ],
  },
};
type Answer = { content?: string; tools?: { name: string; args: unknown }[] };
/** A fake OpenRouter: a queue of answers; it keeps what each tool call returned. */
function fakeRouter(answers: Answer[]) {
  const results: string[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr')) return Response.json(zdrList);
    if (u.includes('/models/')) return Response.json(endpointList);
    const body = JSON.parse(String(init?.body)) as {
      messages: { role: string; content: string }[];
    };
    const last = body.messages.at(-1);
    if (last?.role === 'tool') results.push(last.content);
    for (const m of body.messages.slice(0, -1).filter((x) => x.role === 'tool'))
      if (!results.includes(m.content)) results.push(m.content);
    const a = answers.shift() ?? { content: 'Done.' };
    return Response.json({
      provider: 'Google',
      usage: { prompt_tokens: 900, completion_tokens: 100, cost: 0.00014 },
      choices: [
        {
          message: {
            content: a.content ?? null,
            tool_calls: a.tools?.map((t, i) => ({
              id: `call_${i}`,
              type: 'function',
              function: { name: t.name, arguments: JSON.stringify(t.args) },
            })),
          },
          finish_reason: a.tools ? 'tool_calls' : 'stop',
        },
      ],
    });
  }) as typeof fetch;
  return { fetcher, results: () => results.map((r) => JSON.parse(r)) };
}

describe.skipIf(!url)(
  'the reminder and the routine (WI-162 Part 8, PostgreSQL)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const saved = { ...process.env };
    type Owner = {
      id: string;
      timezone: string;
      practiceOn: boolean;
      jobsOn: boolean;
    };
    let user: Owner;
    let other: Owner;
    const make = async (tag: string) => {
      const id = `remind-${tag}-${randomUUID()}`;
      return prisma.user.create({
        data: { id, email: `${id}@example.com`, name: 'R', timezone: zone },
        select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
      });
    };
    beforeAll(() => {
      process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
      process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(now);
    });
    afterAll(async () => {
      vi.useRealTimers();
      process.env = saved;
      await prisma.$disconnect();
    });
    beforeEach(async () => {
      vi.setSystemTime(now);
      user = await make('a');
      other = await make('b');
    });
    afterEach(async () => {
      await prisma.user.deleteMany({
        where: { id: { in: [user.id, other.id] } },
      });
    });
    const ask = async (answers: Answer[], at = now) => {
      const r = fakeRouter(answers);
      const sent = await sendMessage(user, { text: 'please' }, at, r.fetcher);
      return {
        id: sent.message.id,
        actions: readActions(sent.message.metadata),
        cards: readRequests(sent.message.metadata),
        results: r.results(),
      };
    };
    const remind = (args: Record<string, unknown>, at = now) =>
      ask(
        [{ tools: [{ name: 'set_reminder', args }] }, { content: 'Set.' }],
        at,
      );
    const undo = (messageId: string, actionId: string) =>
      undoWrite(user, messageId, actionId, (k, p) => restore(user, k, p));
    const rows = () =>
      prisma.notificationLog.findMany({
        where: { userId: user.id, type: 'REMINDER' },
      });

    it('sets the reminder in the owner’s words, rung at its minute and shown on the lock screen', async () => {
      const set = await remind({ words: 'Call the recruiter', minutes: 20 });
      expect(set.actions[0]).toMatchObject({
        tool: 'set_reminder',
        label: 'Reminder set',
        detail: '10:20 AM · Call the recruiter',
        undo: { kind: 'remove-reminder' },
      });
      const [row] = await rows();
      expect(row).toMatchObject({
        title: 'Reminder',
        body: 'Call the recruiter',
        inAppOnly: false,
        sentAt: null,
        metadata: { source: 'owner-reminder', push: 'Call the recruiter' },
      });
      expect(+row.scheduledFor).toBe(+now + 20 * 60_000);
      expect(row.dedupeKey).toMatch(new RegExp(`^reminder:${user.id}:`));
      // The lock screen shows the words the owner gave (ADR-042, amending ADR-035).
      expect(JSON.parse(pushPayload(row)).body).toBe('Call the recruiter');
      // Before its minute the bell does not show it; at its minute it does.
      expect(await bellNotifications(user, now)).toEqual([]);
      expect(
        (await bellNotifications(user, new Date(+now + 20 * 60_000))).map(
          (n) => n.body,
        ),
      ).toEqual(['Call the recruiter']);
      // Delivered at its minute, not before.
      await prisma.pushSubscription.create({
        data: {
          userId: user.id,
          endpoint: `https://push.example.com/${user.id}`,
          p256dh: 'p',
          auth: 'a',
        },
      });
      const cfg = {
        publicKey: 'pk',
        privateKey: 'sk',
        subject: 'mailto:x@example.com',
      };
      const sender = async () => 201;
      expect(
        (await deliverPending(new Date(+now + 19 * 60_000), sender, cfg))
          .delivered,
      ).toBe(0);
      expect(
        (await deliverPending(new Date(+now + 20 * 60_000), sender, cfg))
          .delivered,
      ).toBe(1);
    });

    it('rings in quiet hours and says so, and says when no device has notifications on', async () => {
      const late = await remind({ words: 'Sleep', day, time: '23:00' });
      expect(late.results[0]).toMatchObject({
        done: true,
        at: '23:00',
        note: expect.stringMatching(/quiet hours; it will still ring.*bell/),
      });
      expect((await rows())[0].inAppOnly).toBe(false);
    });

    it('removes a waiting reminder with Undo, never one that rang, and never another owner’s', async () => {
      const set = await remind({ words: 'Stretch', minutes: 5 });
      await undo(set.id, set.actions[0].id);
      expect(await rows()).toEqual([]);
      const again = await remind({ words: 'Stretch', minutes: 1 });
      vi.setSystemTime(new Date(+now + 2 * 60_000));
      await expect(undo(again.id, again.actions[0].id)).rejects.toThrow(
        /already rang/,
      );
      vi.setSystemTime(now);
      // Another owner's reminder: refused, untouched.
      const theirs = await prisma.notificationLog.create({
        data: {
          userId: other.id,
          type: 'REMINDER',
          title: 'Reminder',
          body: 'OTHER-OWNER',
          scheduledFor: new Date(+now + 3_600_000),
          dedupeKey: `reminder:${other.id}:${randomUUID()}`,
          metadata: { source: 'owner-reminder', push: 'OTHER-OWNER' },
        },
      });
      const out = await runWrite(
        user,
        'cancel_reminder',
        { reminderId: theirs.id },
        now,
        { round: 1, maxRounds: 6, inAnswer: 0 },
      );
      expect(out.action).toBeUndefined();
      expect(
        await prisma.notificationLog.count({ where: { id: theirs.id } }),
      ).toBe(1);
    });

    it('removes one by words, read from get_goals, and Undo puts it back', async () => {
      await remind({ words: 'Water the plants', minutes: 90 });
      const [row] = await rows();
      const gone = await ask([
        { tools: [{ name: 'get_goals', args: {} }] },
        { tools: [{ name: 'cancel_reminder', args: { reminderId: row.id } }] },
        { content: 'Removed.' },
      ]);
      expect(gone.results[0]).toMatchObject({
        reminders: { waiting: 1, list: [{ reminderId: row.id, at: '11:30' }] },
      });
      expect(gone.actions[0]).toMatchObject({
        tool: 'cancel_reminder',
        detail: '11:30 AM · Water the plants',
      });
      expect(await rows()).toEqual([]);
      await undo(gone.id, gone.actions[0].id);
      expect((await rows()).map((r) => r.body)).toEqual(['Water the plants']);
    });

    it('refuses while the owner’s reminders are off', async () => {
      await prisma.user.update({
        where: { id: user.id },
        data: { remindOwn: false },
      });
      const off = await remind({ words: 'x', minutes: 5 });
      expect(off.actions).toEqual([]);
      expect(off.results[0].error).toMatch(/reminders are off/);
    });

    // ---- 8.2: the routine card ----
    const planned = async (d: string, extra?: { from: string; to: string }) => {
      const plan = await prisma.dailyPlan.create({
        data: { userId: user.id, date: new Date(d), generatedAt: now },
      });
      if (extra)
        await prisma.timeBlock.create({
          data: {
            dailyPlanId: plan.id,
            title: 'Gym',
            category: 'GYM',
            plannedStart: localInstant(d, extra.from, zone),
            plannedEnd: localInstant(d, extra.to, zone),
          },
        });
    };

    it('shows what the routine will add, adds exactly that once, and Undo removes it', async () => {
      // Planned days Wed to Sat; Thursday's 07:00 is taken.
      await planned('2026-11-04');
      await planned('2026-11-05', { from: '06:30', to: '07:30' });
      await planned('2026-11-06');
      await planned('2026-11-07');
      const made = await ask([
        {
          tools: [
            {
              name: 'add_routine',
              args: {
                title: 'DSA',
                days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
                start: '07:00',
                minutes: 60,
              },
            },
          ],
        },
        { content: 'A routine card.' },
      ]);
      const [c] = made.cards;
      expect(c.summary).toEqual([
        'Every day · 7:00 AM–8:00 AM · DSA',
        'Adds 3 goals to the days already planned (Wed 4 Nov to Sat 7 Nov).',
        'Thu 5 Nov: skipped, that time is taken.',
      ]);
      // Nothing changed before the press: the preview was rolled back.
      expect(
        await prisma.routineBlock.count({ where: { userId: user.id } }),
      ).toBe(0);
      const both = await Promise.allSettled([
        applyRequest(user, made.id, c.id, now),
        applyRequest(user, made.id, c.id, now),
      ]);
      expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const goals = await prisma.timeBlock.findMany({
        where: { dailyPlan: { userId: user.id }, title: 'DSA' },
        orderBy: { plannedStart: 'asc' },
      });
      // Exactly what the card said: three days, Thursday skipped.
      expect(
        goals.map((g) => g.occurrenceDate?.toISOString().slice(0, 10)),
      ).toEqual(['2026-11-04', '2026-11-06', '2026-11-07']);
      expect(goals[0].category).toBe('OTHER');
      // A started one stays when the routine is undone; the untouched ones go.
      await prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId: goals[0].id,
          category: 'OTHER',
          startedAt: now,
          endedAt: new Date(+now + 600_000),
        },
      });
      await undoRequest(user, made.id, c.id, (k, p) => restore(user, k, p));
      expect(
        await prisma.routineBlock.count({ where: { userId: user.id } }),
      ).toBe(0);
      const left = await prisma.timeBlock.findMany({
        where: { dailyPlan: { userId: user.id }, title: 'DSA' },
        select: { id: true, status: true },
      });
      expect(left.find((g) => g.id === goals[0].id)?.status).not.toBe(
        'CANCELLED',
      );
      expect(left.filter((g) => g.status === 'CANCELLED')).toHaveLength(2);
    });

    it('refuses a routine over another one by its time, never its title', async () => {
      await prisma.routineBlock.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          title: 'PRIVATE-GYM',
          category: 'GYM',
          priority: 2,
          weekdays: [1, 2, 3, 4, 5],
          startLocal: '07:00',
          endLocal: '08:00',
          enabled: true,
        },
      });
      const out = await ask([
        {
          tools: [
            {
              name: 'add_routine',
              args: {
                title: 'DSA',
                days: ['mon'],
                start: '07:30',
                minutes: 30,
              },
            },
          ],
        },
        { content: 'Could not.' },
      ]);
      expect(out.cards).toEqual([]);
      expect(out.results[0].error).toMatch(/overlaps another routine/);
      expect(JSON.stringify(out.results)).not.toMatch(/PRIVATE/);
    });
  },
);
