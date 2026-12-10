/**
 * WI-162, Part 3.1 (audit A; ARCH-1, ARCH-2, ARCH-4, ARCH-12): an answer that ends badly is
 * a first-class outcome. How a call ended is read and kept; a cut answer keeps its text and
 * says so; an empty one offers Try again; a stalled stream is stopped by its own clock; every
 * tool call of a round is answered.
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
import { askRumi, sendMessage } from '../src/features/agent/service';
import { callEnding, CALLS_PER_ROUND } from '../src/features/agent/domain';
import { streamClock } from '../src/features/ai/clock';
import { ENDPOINT, MODEL, STREAM_CLOCKS } from '../src/features/ai/domain';
import { RAN_OUT } from '../src/features/agent/constants';
import { localInstant } from '../src/lib/time';

describe('how a chat call ended (pure)', () => {
  it('reads finished, cut and a stream that stopped without a reason', () => {
    expect(callEnding('stop', true)).toBeNull();
    expect(callEnding('tool_calls', true)).toBeNull();
    expect(callEnding('length', false)).toBe('length');
    expect(callEnding('IdleTimeout', true)).toBe('IdleTimeout');
    expect(callEnding(null, true)).toBe('ended');
    // A whole (not streamed) answer without a reason counts as finished.
    expect(callEnding(undefined, false)).toBeNull();
    expect(CALLS_PER_ROUND).toBe(6);
  });
  it('stops a stream by the clock that runs out first, and never twice', () => {
    vi.useFakeTimers();
    try {
      const first = streamClock({ first: 100, idle: 50, total: 1000 });
      vi.advanceTimersByTime(101);
      expect(first.reason).toBe('NoFirstChunk');
      expect((first.signal.reason as Error).name).toBe('NoFirstChunk');
      const idle = streamClock({ first: 100, idle: 50, total: 1000 });
      vi.advanceTimersByTime(90);
      idle.beat();
      vi.advanceTimersByTime(40);
      idle.beat();
      expect(idle.reason).toBeNull();
      vi.advanceTimersByTime(51);
      expect(idle.reason).toBe('IdleTimeout');
      const total = streamClock({ first: 100, idle: 50, total: 120 });
      for (let t = 0; t < 4; t++) {
        vi.advanceTimersByTime(40);
        total.beat();
      }
      expect(total.reason).toBe('TotalTimeout');
      const done = streamClock({ first: 10, idle: 10, total: 10 });
      done.done();
      vi.advanceTimersByTime(50);
      expect(done.reason).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const now = localInstant('2026-10-27', '18:30', zone);
const data = (chunk: unknown) => `data: ${JSON.stringify(chunk)}\n\n`;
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
const text = (t: string) => ({
  provider: 'Google',
  choices: [{ delta: { content: t } }],
});
const end = (finish: string, completion = 20) => ({
  provider: 'Google',
  usage: { prompt_tokens: 900, completion_tokens: completion, cost: 0.0001 },
  choices: [{ delta: {}, finish_reason: finish }],
});
/**
 * A streamed answer: the chunks, then the end of the stream unless `hang` keeps it open (an
 * abort of the request errors the body, as a real fetch does).
 */
function streamed(chunks: unknown[], hang = false) {
  return (signal?: AbortSignal | null) =>
    new Response(
      new ReadableStream({
        start(c) {
          const enc = new TextEncoder();
          for (const ch of chunks) c.enqueue(enc.encode(data(ch)));
          if (hang)
            signal?.addEventListener('abort', () => c.error(signal.reason));
          else {
            c.enqueue(enc.encode('data: [DONE]\n\n'));
            c.close();
          }
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    );
}
type Reply = ReturnType<typeof streamed> | (() => Response);
function router(replies: Reply[]) {
  const bodies: Record<string, unknown>[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr'))
      return Response.json({ data: [{ model_id: MODEL, tag: ENDPOINT }] });
    if (u.includes('/models/')) return Response.json(endpointList);
    bodies.push(JSON.parse(String(init!.body)));
    const next = replies.shift();
    if (!next) throw new Error('no reply queued');
    return next(init?.signal);
  }) as typeof fetch;
  return { fetcher, bodies };
}

describe.skipIf(!url)('answers that end badly (WI-162, PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const saved = { ...process.env };
  const clocks = { ...STREAM_CLOCKS };
  let user: { id: string; timezone: string };
  beforeAll(() => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
  });
  afterAll(async () => {
    process.env = saved;
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    const id = `ending-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'E', timezone: zone },
    });
  });
  afterEach(async () => {
    Object.assign(STREAM_CLOCKS, clocks);
    await prisma.user.delete({ where: { id: user.id } });
  });
  const ledger = () =>
    prisma.aiUsage.findMany({
      where: { userId: user.id, feature: 'AGENT_CHAT' },
      orderBy: { createdAt: 'asc' },
    });
  const ask = (
    fetcher: typeof fetch,
    question = 'Explain consistent hashing',
  ) => sendMessage(user, { text: question, onStream: () => {} }, now, fetcher);

  it('keeps an answer cut by the output ceiling and says so', async () => {
    const r = router([
      streamed([
        text('Consistent hashing places servers on a ri'),
        end('length', 3000),
      ]),
    ]);
    const { message } = await ask(r.fetcher);
    expect(message.content).toBe('Consistent hashing places servers on a ri');
    expect(message.metadata).toMatchObject({ cut: true });
    const [row] = await ledger();
    expect(row).toMatchObject({
      outcome: 'OK',
      failure: 'length',
      outputTokens: 3000,
    });
    expect(row.costMicros).toBeGreaterThan(0);
  });

  it('keeps a finished answer as it was: no cut, no failure', async () => {
    const r = router([streamed([text('Two goals today.'), end('stop')])]);
    const { message } = await ask(r.fetcher, 'What is on today?');
    expect(message.metadata).not.toHaveProperty('cut');
    expect((await ledger())[0].failure).toBeNull();
  });

  it('marks an answer whose stream ended without a reason as cut', async () => {
    const r = router([streamed([text('Hot ke')])]);
    const { message } = await ask(r.fetcher);
    expect(message.content).toBe('Hot ke');
    expect(message.metadata).toMatchObject({ cut: true });
    // No usage line came: the reservation is kept and the row says it was estimated.
    const [row] = await ledger();
    expect(row.failure).toBe('ended NoUsage');
    expect(row.costMicros).toBeGreaterThan(0);
  });

  it('offers Try again when the answer ran out before it began', async () => {
    const r = router([streamed([end('stop', 2900)])]);
    const result = await askRumi(
      { ...user, practiceOn: true, jobsOn: true },
      null,
      'Explain consistent hashing',
      undefined,
      r.fetcher,
      undefined,
      null,
      null,
      () => {},
    );
    expect(result).toMatchObject({ ok: false, message: RAN_OUT, retry: true });
    // The question is kept in its conversation, which the page asks again in.
    const conversationId = (result as { conversationId: string })
      .conversationId;
    expect(
      await prisma.agentMessage.findMany({
        where: { conversationId },
        select: { role: true },
      }),
    ).toEqual([{ role: 'USER' }]);
    // Settled as cut off with its real tokens, never as no answer at no cost.
    const [row] = await ledger();
    expect(row).toMatchObject({
      outcome: 'FAILED',
      failure: 'CutOff',
      outputTokens: 2900,
    });
  });

  it('stops a stream that stalls after text and keeps what came', async () => {
    STREAM_CLOCKS.idle = 80;
    const r = router([
      streamed([text('The ring: hash servers and keys.')], true),
    ]);
    const started = Date.now();
    const { message } = await ask(r.fetcher);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(message.content).toBe('The ring: hash servers and keys.');
    expect(message.metadata).toMatchObject({ cut: true });
    const [row] = await ledger();
    expect(row.failure).toBe('IdleTimeout NoUsage');
    expect(row.costMicros).toBeGreaterThan(0);
  });

  it('fails a stream that never sends a chunk, by its first clock', async () => {
    STREAM_CLOCKS.first = 80;
    const r = router([streamed([], true)]);
    await expect(ask(r.fetcher)).rejects.toThrow(/unavailable/);
    const [row] = await ledger();
    expect(row).toMatchObject({
      outcome: 'FAILED',
      failure: 'NoFirstChunk NoUsage',
    });
    expect(row.costMicros).toBeGreaterThan(0);
  });

  it('answers every tool call of a round, refusing those past six', async () => {
    const calls = Array.from({ length: 8 }, (_, i) => ({
      id: `c${i}`,
      type: 'function',
      function: { name: 'get_today', arguments: '{}' },
    }));
    const r = router([
      () =>
        Response.json({
          provider: 'Google',
          usage: { prompt_tokens: 900, completion_tokens: 40, cost: 0.0001 },
          choices: [
            {
              message: { content: null, tool_calls: calls },
              finish_reason: 'tool_calls',
            },
          ],
        }),
      () =>
        Response.json({
          provider: 'Google',
          usage: { prompt_tokens: 900, completion_tokens: 20, cost: 0.0001 },
          choices: [
            {
              message: { content: 'Your day is open.' },
              finish_reason: 'stop',
            },
          ],
        }),
    ]);
    const { message } = await sendMessage(
      user,
      { text: 'What is on today?' },
      now,
      r.fetcher,
    );
    expect(message.content).toBe('Your day is open.');
    const second = r.bodies[1].messages as {
      role: string;
      tool_call_id?: string;
      content: string;
    }[];
    const answered = second.filter((m) => m.role === 'tool');
    expect(answered.map((m) => m.tool_call_id)).toEqual(calls.map((c) => c.id));
    expect(
      answered.slice(6).every((m) => /At most 6 calls/.test(m.content)),
    ).toBe(true);
    expect(answered.slice(0, 6).some((m) => /At most/.test(m.content))).toBe(
      false,
    );
  });
});
