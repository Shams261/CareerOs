import {
  afterAll,
  afterEach,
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
import { processNotifications } from '../src/features/notifications/service';
import { pushPayload } from '../src/features/push/domain';
import { deliverPending } from '../src/features/push/service';
import { linesToday, writeRumiLines } from '../src/features/agent/lines';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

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
/** A fake OpenRouter answering the line format with the given lines in order (WI-101). */
function lineRouter(lines: (string | Error)[]) {
  const calls: {
    messages: { content: string }[];
    response_format: { json_schema: { name: string } };
  }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr')) return Response.json(zdrList);
    if (u.includes('/models/')) return Response.json(endpointList);
    const body = JSON.parse(String(init?.body));
    calls.push(body);
    const next = lines.shift() ?? 'Done.';
    if (next instanceof Error) throw next;
    return Response.json({
      provider: 'Google',
      usage: { prompt_tokens: 700, completion_tokens: 40, cost: 0.0001 },
      choices: [
        {
          message: { content: JSON.stringify({ line: next }) },
          finish_reason: 'stop',
        },
      ],
    });
  }) as typeof fetch;
  return { fetcher, calls };
}

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-10-27'; // a Tuesday; fictional plan
const at = (time: string, d = day) => localInstant(d, time, zone);
describe.skipIf(!url)('coach notifications (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const saved = { ...process.env };
  afterAll(() => {
    process.env = saved;
  });
  let user: { id: string; timezone: string };
  beforeEach(async () => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
    const id = `coach-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'Coach', timezone: zone },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });
  afterAll(() => prisma.$disconnect());

  async function block(
    title: string,
    from: string,
    to: string,
    d = day,
    category = 'DSA',
  ) {
    const plan = await prisma.dailyPlan.upsert({
      where: { userId_date: { userId: user.id, date: new Date(d) } },
      create: { userId: user.id, date: new Date(d) },
      update: {},
    });
    return prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title,
        category,
        plannedStart: at(from, d),
        plannedEnd: at(to, d),
      },
    });
  }
  const TEMPLATE =
    'Today: 18:00–19:00 Two pointers practice. Start small today. Your plan is here.';
  /**
   * A line's row as the retired sender queued it while Rumi wrote the lines (WI-163: the sender
   * is gone; a pending row is all `writeRumiLines` reads).
   */
  const pending = (
    type: 'STUDY_MORNING' | 'STUDY_MIDDAY',
    now: Date,
    body = TEMPLATE,
  ) =>
    prisma.notificationLog.create({
      data: {
        userId: user.id,
        type,
        title: 'Your plan',
        body,
        scheduledFor: now,
        dedupeKey: `${user.id}:${type}:study:${day}`,
        metadata: { rumi: 'pending' },
      },
    });
  const rows = (
    type: 'STUDY_MORNING' | 'STUDY_MIDDAY' | 'STUDY_EVENING' | 'STUDY_BLOCK',
  ) =>
    prisma.notificationLog.findMany({
      where: { userId: user.id, type },
      orderBy: { createdAt: 'asc' },
    });

  it('the older upcoming and overdue reminders are retired (WI-153)', async () => {
    const dsa = await block('Two pointers practice', '18:00', '19:30');
    const gym = await block('Gym', '18:00', '19:00', day, 'GYM');
    // Rumi's own Goal reminder is off here, so only the older rows could name a goal.
    await prisma.user.update({
      where: { id: user.id },
      data: { remindPlan: false, remindGoal: false, remindWrap: false },
    });
    await prisma.notificationPreference.createMany({
      data: [
        {
          userId: user.id,
          type: 'UPCOMING_BLOCK',
          offsetMinutes: 10,
          timezone: zone,
        },
        {
          userId: user.id,
          type: 'OVERDUE_TASK',
          offsetMinutes: 15,
          timezone: zone,
        },
      ],
    });
    for (const t of [at('17:55'), at('19:20')]) await processNotifications(t);
    const all = await prisma.notificationLog.findMany({
      where: { userId: user.id },
    });
    // No goal gets the retired reminders, though their rows are switched on.
    expect(all.filter((r) => r.dedupeKey.includes(dsa.id))).toEqual([]);
    expect(all.filter((r) => r.dedupeKey.includes(gym.id))).toEqual([]);
  });

  describe('Rumi writes the lines (WI-101)', () => {
    const sender = async () => 201;
    const cfg = {
      publicKey: 'pk',
      privateKey: 'sk',
      subject: 'mailto:x@example.com',
    };
    const subscribe = () =>
      prisma.pushSubscription.create({
        data: {
          userId: user.id,
          endpoint: `https://push.example.com/${user.id}`,
          p256dh: 'p',
          auth: 'a',
        },
      });

    it('writes Rumi’s line on a pending morning row from the reads once, and holds push meanwhile', async () => {
      await block('Two pointers practice', '18:00', '19:00');
      await subscribe();
      const t = at('08:05');
      await pending('STUDY_MORNING', t);
      let [morning] = await rows('STUDY_MORNING');
      // Push waits while the line is pending and fresh.
      expect((await deliverPending(t, sender, cfg)).notifications).toBe(0);
      const r = lineRouter([
        'Two pointers practice is at 18:00 today. Begin with the first problem.',
      ]);
      expect(await writeRumiLines(t, r.fetcher)).toEqual({
        written: 1,
        fallback: 0,
      });
      [morning] = await rows('STUDY_MORNING');
      expect(morning.body).toBe(
        'Two pointers practice is at 18:00 today. Begin with the first problem.',
      );
      expect(morning.metadata).toMatchObject({ rumi: 'written', rumiTries: 1 });
      // One strict call with the persona, the part and the reads as data; nothing else was sent.
      expect(r.calls).toHaveLength(1);
      const sent = JSON.parse(r.calls[0].messages[1].content);
      expect(sent.part).toBe('morning');
      expect(Object.keys(sent.data)).toEqual([
        'get_today',
        'get_activity',
        'get_jobs',
        'get_patterns',
      ]);
      expect(r.calls[0].response_format.json_schema.name).toBe('line');
      // The ledger holds the call under its own feature; the push now goes with the general text.
      expect(
        await prisma.aiUsage.count({
          where: { userId: user.id, feature: 'AGENT_LINE' },
        }),
      ).toBe(1);
      expect((await deliverPending(t, sender, cfg)).delivered).toBe(1);
      expect(JSON.parse(pushPayload(morning)).body).not.toContain(
        'Two pointers',
      );
      // Repeated runs write nothing more.
      expect(await writeRumiLines(at('08:30'), r.fetcher)).toEqual({
        written: 0,
        fallback: 0,
      });
      expect(await rows('STUDY_MORNING')).toHaveLength(1);
      expect(await linesToday(user, day)).toEqual([
        'morning: Two pointers practice is at 18:00 today. Begin with the first problem.',
      ]);
    });

    it('keeps the template after two failed runs, and pushes a stale pending row anyway', async () => {
      await block('Two pointers practice', '18:00', '19:00');
      await subscribe();
      const t = at('08:05');
      await pending('STUDY_MORNING', t);
      const r = lineRouter([
        new Error('ECONNREFUSED'),
        new Error('ECONNREFUSED'),
      ]);
      expect(await writeRumiLines(t, r.fetcher)).toEqual({
        written: 0,
        fallback: 0,
      });
      let [morning] = await rows('STUDY_MORNING');
      expect(morning.metadata).toMatchObject({ rumi: 'pending', rumiTries: 1 });
      // Older than two minutes: push stops waiting even while still pending.
      expect((await deliverPending(at('08:08'), sender, cfg)).delivered).toBe(
        1,
      );
      expect(await writeRumiLines(at('08:06'), r.fetcher)).toEqual({
        written: 0,
        fallback: 1,
      });
      [morning] = await rows('STUDY_MORNING');
      expect(morning.metadata).toMatchObject({
        rumi: 'fallback',
        rumiTries: 2,
      });
      expect(morning.body).toMatch(
        /^Today: 18:00–19:00 Two pointers practice\./,
      );
      // WI-150: the reason is kept as a short code, so a failing line can be explained.
      expect(
        await prisma.aiUsage.findMany({
          where: { userId: user.id, feature: 'AGENT_LINE' },
          select: { outcome: true, failure: true },
        }),
      ).toEqual([
        { outcome: 'FAILED', failure: 'Error' },
        { outcome: 'FAILED', failure: 'Error' },
      ]);
    });

    it('rejects an invented number once, keeps the retry’s line, and never counts the line against Grill Me', async () => {
      await block('Two pointers practice', '18:00', '19:00');
      const t = at('08:05');
      await pending('STUDY_MORNING', t);
      const r = lineRouter([
        'You have 7 blocks today, so begin now.',
        'Two pointers practice waits at 18:00. One problem is a fine start.',
      ]);
      expect(await writeRumiLines(t, r.fetcher)).toEqual({
        written: 1,
        fallback: 0,
      });
      expect(r.calls).toHaveLength(2);
      expect(r.calls[1].messages.at(-1)?.content).toMatch(
        /every number must appear in the data/,
      );
      const [morning] = await rows('STUDY_MORNING');
      expect(morning.body).toBe(
        'Two pointers practice waits at 18:00. One problem is a fine start.',
      );
      // WI-150: the rejected answer keeps its rule as the reason; the kept one has none.
      expect(
        (
          await prisma.aiUsage.findMany({
            where: { userId: user.id, feature: 'AGENT_LINE' },
            orderBy: { createdAt: 'asc' },
            select: { outcome: true, failure: true },
          })
        )
          .map((u) => `${u.outcome} ${u.failure}`)
          .sort(),
      ).toEqual(['FAILED rule number', 'OK null']);
    });

    it('writes the afternoon line as the afternoon’s part, and its push stays general', async () => {
      await block('Two pointers practice', '18:00', '19:00');
      await pending(
        'STUDY_MIDDAY',
        at('13:10'),
        'The afternoon is still open. Next: 18:00–19:00 Two pointers practice, in 4 h 50 min.',
      );
      const [midday] = await rows('STUDY_MIDDAY');
      expect(JSON.parse(pushPayload(midday))).toMatchObject({
        body: 'Rumi has a line for the afternoon.',
        url: '/today#study-nudge',
      });
      const r = lineRouter([
        'Two pointers practice is at 18:00. The afternoon is open until then.',
      ]);
      await writeRumiLines(at('13:10'), r.fetcher);
      expect(JSON.parse(r.calls[0].messages[1].content).part).toBe('midday');
      expect((await rows('STUDY_MIDDAY'))[0].metadata).toMatchObject({
        rumi: 'written',
      });
    });

    it('writes nothing when no row is pending', async () => {
      delete process.env.OPENROUTER_API_KEY;
      expect(await writeRumiLines(at('08:05'))).toEqual({
        written: 0,
        fallback: 0,
      });
    });
  });
});
