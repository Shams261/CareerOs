/**
 * WI-167, the final audit's Rumi findings (output/review-10): Stop stops (T2-3), a held card
 * names what it acts on (T2-10), a rename keeps a conversation's place in History (T2-13), and
 * questions sent at once cannot pass the hour's limit (SEC-1).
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

import {
  askRumi,
  conversations,
  renameConversation,
  sendMessage,
} from '../src/features/agent/service';
import { prepareRequest } from '../src/features/agent/requests';
import { readActions } from '../src/features/agent/write-domain';
import { receiptDetail } from '../src/features/agent/text';
import { AGENT_RATE } from '../src/features/agent/domain';
import { addOwnGoal } from '../src/features/week/service';
import { setOwnReminderIn } from '../src/features/notifications/own-reminder';
import { locked } from '../src/server/lock';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

/**
 * The cause of T2-3: the ask route and the Stop action are bundled as two copies of
 * `stops.ts` (two webpack layers; the production build held two `new Map()`). Two fresh
 * imports are two such copies.
 */
async function twoCopies() {
  vi.resetModules();
  const route = await import('../src/features/agent/stops');
  vi.resetModules();
  const action = await import('../src/features/agent/stops');
  expect(route).not.toBe(action);
  return { route, action };
}

describe('Stop reaches the run from another copy of the module (T2-3)', () => {
  it('stops a run registered by the route from the action’s copy', async () => {
    const { route, action } = await twoCopies();
    const q = randomUUID();
    const run = route.stoppable('owner-a', q);
    expect(action.stopAnswer('owner-b', q)).toBe(false);
    expect(run.signal.aborted).toBe(false);
    expect(action.stopAnswer('owner-a', q)).toBe(true);
    expect(run.signal.aborted).toBe(true);
    run.release();
  });

  it('keeps a Stop pressed before its run started, for a moment only', async () => {
    const { route, action } = await twoCopies();
    const early = randomUUID();
    expect(action.stopAnswer('owner-a', early, 1_000)).toBe(false);
    expect(route.stoppable('owner-a', early, 2_000).signal.aborted).toBe(true);
    // Another owner's Stop of the same id never reaches this owner's run.
    const theirs = randomUUID();
    action.stopAnswer('owner-b', theirs, 1_000);
    expect(route.stoppable('owner-a', theirs, 2_000).signal.aborted).toBe(
      false,
    );
    // Pressed long before: not this run's.
    const stale = randomUUID();
    action.stopAnswer('owner-a', stale, 1_000);
    expect(
      route.stoppable('owner-a', stale, 1_000 + route.EARLY_STOP_MS).signal
        .aborted,
    ).toBe(false);
  });
});

describe('a held card’s receipt (T2-10, pure)', () => {
  it('names the thing, not the verb the receipt already says', () => {
    expect(
      receiptDetail(
        { kind: 'offer_start', summary: ['Start: Graphs', '25 min'] },
        'Start',
      ),
    ).toBe('Graphs');
    expect(
      receiptDetail(
        { kind: 'ask_first', summary: ['Add goal: water plants'] },
        'Add goal',
      ),
    ).toBe('water plants');
    // Other cards keep their first line as it is.
    expect(
      receiptDetail({ kind: 'add_units', summary: ['+2 · Mock'] }, 'Add'),
    ).toBe('+2 · Mock');
  });
});

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-11-03'; // a Tuesday
const now = localInstant(day, '10:00', zone);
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
const reply = (a: Answer) =>
  Response.json({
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
/** A fake OpenRouter: `answer(n)` gives the n-th model call's reply (from 1). */
function fake(answer: (n: number) => Promise<Response> | Response) {
  let calls = 0;
  return (async (input: RequestInfo | URL) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr')) return Response.json(zdrList);
    if (u.includes('/models/')) return Response.json(endpointList);
    return answer(++calls);
  }) as typeof fetch;
}

describe.skipIf(!url)('Rumi after the final audit (WI-167, PostgreSQL)', () => {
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
    const id = `wi167-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'R', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });
  const goals = () =>
    prisma.weekGoal.findMany({
      where: { userId: user.id },
      select: { title: true },
    });

  describe('Stop (T2-3)', () => {
    it('makes no change the answer had not made yet, and keeps the one it made', async () => {
      // The Stop comes from the action's own copy of `stops.ts`, as on the server.
      vi.resetModules();
      const { stopAnswer } = await import('../src/features/agent/stops');
      const requestId = randomUUID();
      const fetcher = fake((n) => {
        if (n === 1)
          return reply({
            tools: [{ name: 'add_goal', args: { title: 'Before Stop' } }],
          });
        // The owner presses Stop while the model's second round answers: its change, already
        // on its way, is never made, and no further round starts.
        expect(stopAnswer(user.id, requestId)).toBe(true);
        if (n === 2)
          return reply({
            tools: [{ name: 'add_goal', args: { title: 'After Stop' } }],
          });
        return reply({ content: 'Added both.' });
      });
      const result = await askRumi(
        user,
        null,
        'add two goals',
        undefined,
        fetcher,
        undefined,
        null,
        null,
        undefined,
        requestId,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.reply.stopped).toBe(true);
      expect(await goals()).toEqual([{ title: 'Before Stop' }]);
      // The change made before the Stop keeps its receipt and Undo.
      const stored = await prisma.agentMessage.findUniqueOrThrow({
        where: { id: result.reply.id },
      });
      expect(readActions(stored.metadata)).toHaveLength(1);
      expect(readActions(stored.metadata)[0]).toMatchObject({
        tool: 'add_goal',
      });
    });

    it('stops a question whose Stop came before its run began', async () => {
      vi.resetModules();
      const { stopAnswer } = await import('../src/features/agent/stops');
      const requestId = randomUUID();
      expect(stopAnswer(user.id, requestId)).toBe(false);
      let called = 0;
      const result = await askRumi(
        user,
        null,
        'add a goal: never',
        undefined,
        fake(() => {
          called++;
          return reply({
            tools: [{ name: 'add_goal', args: { title: 'Never' } }],
          });
        }),
        undefined,
        null,
        null,
        undefined,
        requestId,
      );
      expect(result.ok && result.reply.stopped).toBe(true);
      expect(called).toBe(0);
      expect(await goals()).toEqual([]);
    });
  });

  describe('held cards say what they will do (T2-10)', () => {
    it('names the goal Start reaches, by its id', async () => {
      const g = await addOwnGoal(user, { title: 'Graphs' }, now);
      const offer = await prepareRequest(
        user,
        'offer_start',
        { goalId: g.id },
        now,
      );
      expect(offer.card?.summary).toEqual(['Start: Graphs', '25 min']);
      const held = await prepareRequest(
        user,
        'ask_first',
        { tool: 'start_goal', args: { goalId: g.id, minutes: 40 } },
        now,
      );
      expect(held.card?.summary).toEqual(['Start: Graphs', '40 min']);
    });

    it('names a goal Done and Move reach', async () => {
      const g = await addOwnGoal(user, { title: 'Update the CV' }, now);
      const done = await prepareRequest(
        user,
        'ask_first',
        { tool: 'finish_goal', args: { goalId: g.id } },
        now,
      );
      expect(done.card?.summary).toEqual(['Done: Update the CV']);
      const move = await prepareRequest(
        user,
        'ask_first',
        { tool: 'move_goal', args: { goalId: g.id, day: '2026-11-05' } },
        now,
      );
      expect(move.card?.summary).toEqual([
        'Move goal: Update the CV',
        'Thu 5 Nov',
      ]);
    });

    it('says a reminder’s words and when it rings', async () => {
      const soon = await prepareRequest(
        user,
        'ask_first',
        { tool: 'set_reminder', args: { words: 'stretch', minutes: 5 } },
        now,
      );
      expect(soon.card?.summary).toEqual(['Set reminder: stretch', 'In 5 min']);
      const later = await prepareRequest(
        user,
        'ask_first',
        {
          tool: 'set_reminder',
          args: {
            words: 'call the recruiter',
            day: '2026-11-04',
            time: '09:30',
          },
        },
        now,
      );
      expect(later.card?.summary).toEqual([
        'Set reminder: call the recruiter',
        'Wed 4 Nov · 09:30',
      ]);
      const row = await locked(user.id, (tx) =>
        setOwnReminderIn(tx, user, {
          words: 'drink water',
          at: localInstant(day, '15:00', zone),
        }),
      );
      const cancel = await prepareRequest(
        user,
        'ask_first',
        { tool: 'cancel_reminder', args: { reminderId: row.id } },
        now,
      );
      expect(cancel.card?.summary).toEqual([
        'Remove reminder: drink water',
        'Today · 3:00 PM',
      ]);
    });

    it('never names another owner’s record', async () => {
      const id = `wi167-other-${randomUUID()}`;
      const other = await prisma.user.create({
        data: { id, email: `${id}@example.com`, name: 'O', timezone: zone },
        select: { id: true, timezone: true },
      });
      try {
        const theirs = await addOwnGoal(other, { title: 'OTHER goal' }, now);
        const offer = await prepareRequest(
          user,
          'offer_start',
          { goalId: theirs.id },
          now,
        );
        expect(offer.card?.summary.join(' ')).not.toContain('OTHER');
      } finally {
        await prisma.user.delete({ where: { id: other.id } });
      }
    });
  });

  describe('History keeps a conversation by its last message (T2-13)', () => {
    it('a rename changes the title only', async () => {
      const sunday = localInstant('2026-11-01', '19:02', zone);
      const old = await prisma.agentConversation.create({
        data: { userId: user.id, title: 'Mock · Shopify', updatedAt: sunday },
      });
      await prisma.agentMessage.create({
        data: {
          conversationId: old.id,
          userId: user.id,
          role: 'USER',
          content: 'mock me',
          createdAt: sunday,
        },
      });
      const fresh = await prisma.agentConversation.create({
        data: { userId: user.id, title: 'Today', updatedAt: now },
      });
      await prisma.agentMessage.create({
        data: {
          conversationId: fresh.id,
          userId: user.id,
          role: 'USER',
          content: 'hello',
          createdAt: now,
        },
      });
      await renameConversation(user, old.id, 'Shopify mock');
      const row = await prisma.agentConversation.findUniqueOrThrow({
        where: { id: old.id },
      });
      expect(row.title).toBe('Shopify mock');
      expect(+row.updatedAt).toBe(+sunday);
      // One renamed before this fix (its time moved by the rename) is still dated by its last
      // message, and listed after the newer one.
      await prisma.agentConversation.update({
        where: { id: old.id },
        data: { updatedAt: new Date(+now + 60_000) },
      });
      expect(await conversations(user)).toEqual([
        { id: fresh.id, title: 'Today', updatedAt: now },
        { id: old.id, title: 'Shopify mock', updatedAt: sunday },
      ]);
    });
  });

  describe('questions sent at once (SEC-1)', () => {
    const plant = async (count: number) => {
      const conv = await prisma.agentConversation.create({
        data: { userId: user.id, title: 'Earlier' },
      });
      await prisma.agentMessage.createMany({
        data: Array.from({ length: count }, (_, i) => ({
          conversationId: conv.id,
          userId: user.id,
          role: 'ASSISTANT' as const,
          content: `answer ${i}`,
          createdAt: new Date(+now - 10 * 60_000),
        })),
      });
    };

    it('answers only what the hour has room for', async () => {
      await plant(AGENT_RATE.hour - 2);
      const sent = 5;
      // Every answer waits until each question has been opened or refused, so none is
      // stored before the others are counted.
      let settled = 0;
      let open!: () => void;
      const gate = new Promise<void>((ok) => (open = ok));
      const tick = () => {
        if (++settled === sent) open();
      };
      const fetcher = fake(async () => {
        tick();
        await gate;
        return reply({ content: 'Answered.' });
      });
      const all = await Promise.allSettled(
        Array.from({ length: sent }, (_, i) =>
          sendMessage(user, { text: `question ${i}` }, now, fetcher).catch(
            (error) => {
              tick();
              throw error;
            },
          ),
        ),
      );
      const ok = all.filter((r) => r.status === 'fulfilled');
      const refused = all.filter(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      );
      expect(ok).toHaveLength(2);
      expect(refused).toHaveLength(3);
      for (const r of refused)
        expect(String(r.reason?.message)).toMatch(
          /60 messages in the last hour/,
        );
      // The answered questions gave their places back with their answers.
      expect(
        await prisma.agentMessage.count({
          where: {
            userId: user.id,
            role: 'USER',
            metadata: { path: ['answering'], equals: true },
          },
        }),
      ).toBe(0);
    });

    it('gives a failed question’s place back, and keeps its voice', async () => {
      await plant(AGENT_RATE.hour - 1);
      const failing = fake(() => new Response(null, { status: 500 }));
      await expect(
        sendMessage(
          user,
          { text: 'first try', voice: { via: 'voice', edited: false } },
          now,
          failing,
        ),
      ).rejects.toThrow();
      const asked = await prisma.agentMessage.findFirstOrThrow({
        where: { userId: user.id, role: 'USER', content: 'first try' },
      });
      expect(asked.metadata).toEqual({ via: 'voice', edited: false });
      // The place is free again: the next question is answered.
      const { message } = await sendMessage(
        user,
        { text: 'second try' },
        now,
        fake(() => reply({ content: 'Here.' })),
      );
      expect(message.content).toBe('Here.');
      const second = await prisma.agentMessage.findFirstOrThrow({
        where: { userId: user.id, role: 'USER', content: 'second try' },
      });
      expect(second.metadata).toBeNull();
    });
  });
});
