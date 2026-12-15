/**
 * WI-162, Part 5 (audits F, H, R, U): one chat named Rumi. The limits name a time and count
 * only answered questions; Stop keeps what arrived; the drawer opens on today's conversation;
 * History groups and searches; the page's record is named and its questions follow its state;
 * Explain it sends a short question with the item as data.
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
  capFor,
  drawerStart,
  renameConversation,
  sendMessage,
} from '../src/features/agent/service';
import { stopAnswer, stoppable } from '../src/features/agent/stops';
import { AGENT_RATE, capLine, rateRefusal } from '../src/features/agent/domain';
import { historyRows, matchesSearch } from '../src/features/agent/history';
import { pageRef, promptsFor } from '../src/features/agent/page-domain';
import { messageView } from '../src/features/agent/plan-domain';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

const zone = 'America/Toronto';

describe('the limits say when (WI-162, audit H)', () => {
  const now = localInstant('2026-12-08', '10:00', zone);
  const at = (min: number) => new Date(+now - min * 60_000);
  it('says nothing under the limit', () => {
    expect(rateRefusal([at(5)], 3, zone)).toBeNull();
  });
  it('names the time the next message is free in the hour', () => {
    // 60 answers, the oldest 42 minutes ago: the next is free 18 minutes from now.
    const hour = Array.from({ length: AGENT_RATE.hour }, (_, i) =>
      at(42 - i * 0.5),
    );
    expect(rateRefusal(hour, 60, zone)).toBe(
      '60 messages in the last hour. The next one is free at 10:18 AM.',
    );
    // More than the limit (the newest 60 are what the server reads): the oldest of them leaves.
    expect(rateRefusal(hour.slice().reverse(), 60, zone)).toBe(
      '60 messages in the last hour. The next one is free at 10:18 AM.',
    );
  });
  it('closes the day at its limit until tomorrow', () => {
    expect(rateRefusal([], AGENT_RATE.day, zone)).toBe(
      '300 messages today. Rumi is back tomorrow.',
    );
  });
  it('says the monthly limit with the day it returns', () => {
    expect(capLine('2027-01-01')).toBe(
      'Monthly AI limit reached. Rumi returns on Fri 1 Jan.',
    );
    expect(capFor({ spent: 100, limit: null, resetDay: '2027-01-01' })).toBe(
      null,
    );
    expect(
      capFor({ spent: 5_000_000, limit: 5_000_000, resetDay: '2027-01-01' }),
    ).toBe('Monthly AI limit reached. Rumi returns on Fri 1 Jan.');
  });
});

describe('History (WI-162, audit F)', () => {
  const now = localInstant('2026-12-08', '15:00', zone);
  it('groups by the owner’s day and writes the day and time as the screens do', () => {
    const rows = historyRows(
      [
        { id: 'a', title: 'Plan for Wed 9 Dec', updatedAt: now },
        {
          id: 'b',
          title: 'Explain: Debugger workflow',
          updatedAt: localInstant('2026-12-07', '21:30', zone),
        },
        {
          id: 'c',
          title: 'Mock · Shopify',
          updatedAt: localInstant('2026-12-06', '09:05', zone),
        },
        // Late at night in Toronto is the next day in UTC: still Monday here.
        {
          id: 'd',
          title: 'Late',
          updatedAt: localInstant('2026-12-07', '23:50', zone),
        },
      ],
      now,
      zone,
    );
    expect(rows.map((r) => [r.id, r.group, r.when])).toEqual([
      ['a', 'Today', 'Tue 8 Dec · 3:00 PM'],
      ['b', 'This week', 'Mon 7 Dec · 9:30 PM'],
      ['c', 'Earlier', 'Sun 6 Dec · 9:05 AM'],
      ['d', 'This week', 'Mon 7 Dec · 11:50 PM'],
    ]);
  });
  it('searches every typed word, without case or accents', () => {
    expect(matchesSearch('Café plan for Wed', 'cafe wed')).toBe(true);
    expect(matchesSearch('Café plan for Wed', 'plan thu')).toBe(false);
    expect(matchesSearch('Anything', '   ')).toBe(true);
  });
});

describe('the page Rumi is opened on (WI-162, audit R)', () => {
  const app = pageRef('/jobs/cmh1a2b3c4d5e6f7g8');
  it('asks about an interview only when one is coming', () => {
    expect(
      promptsFor(app, { label: 'Clipboard Health · Applied' }),
    ).not.toContain('How should I prepare for this application’s next round?');
    expect(promptsFor(app, { label: 'Clipboard Health · Applied' })[0]).toBe(
      'What should I do next for this application?',
    );
    expect(
      promptsFor(app, { label: 'Northwind · Interviewing', upcoming: true })[0],
    ).toBe('How should I prepare for this application’s next round?');
  });
  it('gives Progress questions of its own', () => {
    expect(promptsFor(pageRef('/progress'))[0]).toBe('How is my week going?');
  });
  it('draws a stopped answer as stopped', () => {
    expect(
      messageView({
        id: 'm',
        role: 'ASSISTANT',
        content: 'Half',
        metadata: { stopped: true, tools: ['get_today'] },
      }),
    ).toMatchObject({ stopped: true, cut: false, tools: ['get_today'] });
  });
});

describe('Stop reaches one question of one owner (WI-162, audit U)', () => {
  it('stops only the run it names, and nothing once it ended', () => {
    const run = stoppable('owner-a', 'q1');
    expect(stopAnswer('owner-b', 'q1')).toBe(false);
    expect(run.signal.aborted).toBe(false);
    expect(stopAnswer('owner-a', 'q1')).toBe(true);
    expect(run.signal.aborted).toBe(true);
    run.release();
    expect(stopAnswer('owner-a', 'q1')).toBe(false);
  });
});

const url = process.env.TEST_DATABASE_URL;
const now = localInstant('2026-12-08', '15:00', zone);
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
const end = () => ({
  provider: 'Google',
  usage: { prompt_tokens: 900, completion_tokens: 20, cost: 0.0001 },
  choices: [{ delta: {}, finish_reason: 'stop' }],
});
/** A streamed answer; `hang` keeps it open until the request is aborted, as a real fetch. */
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
function router(replies: ReturnType<typeof streamed>[]) {
  const bodies: { messages: { role: string; content: unknown }[] }[] = [];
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

describe.skipIf(!url)('one chat named Rumi (WI-162, PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const saved = { ...process.env };
  let user: {
    id: string;
    timezone: string;
    practiceOn: boolean;
    jobsOn: boolean;
  };
  beforeAll(() => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
  });
  afterAll(async () => {
    process.env = saved;
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    const id = `chat-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'C', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });
  const ask = (
    fetcher: typeof fetch,
    t: string,
    extra: Partial<Parameters<typeof sendMessage>[1]> = {},
  ) =>
    sendMessage(user, { text: t, onStream: () => {}, ...extra }, now, fetcher);

  it('never counts a question that was not answered', async () => {
    const conv = await prisma.agentConversation.create({
      data: { userId: user.id, title: 'Earlier' },
    });
    // A whole hour of questions that failed (no answer stored): none is counted.
    await prisma.agentMessage.createMany({
      data: Array.from({ length: AGENT_RATE.hour }, (_, i) => ({
        conversationId: conv.id,
        userId: user.id,
        role: 'USER' as const,
        content: `failed ${i}`,
        createdAt: new Date(+now - 5 * 60_000),
      })),
    });
    const r = router([streamed([text('Two goals today.'), end()])]);
    const { message } = await ask(r.fetcher, 'What is on today?');
    expect(message.content).toBe('Two goals today.');
  });

  it('keeps what arrived when the owner stops, marked stopped, and charges the call', async () => {
    const stop = new AbortController();
    const r = router([
      streamed([text('Consistent hashing places servers on a ring.')], true),
    ]);
    const asked = ask(r.fetcher, 'Explain consistent hashing', {
      signal: stop.signal,
      onStream: (e) => {
        if ('text' in e) setTimeout(() => stop.abort(), 20);
      },
    });
    const { message } = await asked;
    expect(message.content).toBe(
      'Consistent hashing places servers on a ring.',
    );
    expect(message.metadata).toMatchObject({ stopped: true });
    expect(message.metadata).not.toHaveProperty('cut');
    const [row] = await prisma.aiUsage.findMany({
      where: { userId: user.id, feature: 'AGENT_CHAT' },
    });
    expect(row.failure).toMatch(/^Stopped/);
    expect(row.costMicros).toBeGreaterThan(0);
  });

  it('stores a stop before any text as a stopped message, without a model call', async () => {
    const stop = new AbortController();
    stop.abort();
    const r = router([]);
    const { message } = await ask(r.fetcher, 'Plan my week', {
      signal: stop.signal,
    });
    expect(message).toMatchObject({ content: 'Stopped.', role: 'ASSISTANT' });
    expect(message.metadata).toMatchObject({ stopped: true });
    expect(r.bodies).toHaveLength(0);
  });

  it('opens the drawer on the conversation updated today, never an earlier one', async () => {
    const old = await prisma.agentConversation.create({
      data: {
        userId: user.id,
        title: 'Yesterday',
        updatedAt: localInstant('2026-12-07', '22:00', zone),
      },
    });
    expect((await drawerStart(user, '/today', now)).conversation).toBeNull();
    const today = await prisma.agentConversation.create({
      data: {
        userId: user.id,
        title: 'This morning',
        updatedAt: localInstant('2026-12-08', '08:00', zone),
        messages: {
          create: {
            userId: user.id,
            role: 'USER',
            content: 'What is on today?',
          },
        },
      },
    });
    const start = await drawerStart(user, '/today', now);
    expect(start.conversation).toMatchObject({
      id: today.id,
      title: 'This morning',
      messages: [{ role: 'USER', content: 'What is on today?' }],
    });
    expect(start).toMatchObject({ capped: null, about: null });
    expect(old.id).not.toBe(today.id);
    // At the monthly limit, the drawer opens with the line in the composer's place.
    await prisma.aiSetting.create({
      data: { userId: user.id, monthlyLimitMicros: 100_000 },
    });
    await prisma.aiUsage.create({
      data: {
        userId: user.id,
        feature: 'AGENT_CHAT',
        model: MODEL,
        provider: ENDPOINT,
        costMicros: 100_000,
        outcome: 'OK',
        createdAt: now,
      },
    });
    expect((await drawerStart(user, '/today', now)).capped).toMatch(
      /^Monthly AI limit reached\. Rumi returns on /,
    );
  });

  it('renames only the owner’s own conversation', async () => {
    const mine = await prisma.agentConversation.create({
      data: { userId: user.id, title: 'What is on' },
    });
    await renameConversation(user, mine.id, '  Plan for Wed 9 Dec ');
    expect(
      (await prisma.agentConversation.findUnique({ where: { id: mine.id } }))!
        .title,
    ).toBe('Plan for Wed 9 Dec');
    await expect(
      renameConversation({ ...user, id: 'someone-else' }, mine.id, 'Mine'),
    ).rejects.toThrow(/no longer exists/);
  });

  it('sends Explain it as a short question, with the item as data beside it', async () => {
    const roadmap = await prisma.roadmap.create({
      data: { userId: user.id, title: 'Debugging', studyAi: true },
    });
    const item = await prisma.roadmapItem.create({
      data: {
        userId: user.id,
        roadmapId: roadmap.id,
        section: 'Tools',
        title: 'PSE-03 · Debugger workflow',
        scope: 'Breakpoints, watch expressions and stepping.',
        checkpoint: 'You can step through a failing test.',
      },
    });
    const r = router([streamed([text('A debugger lets you pause.'), end()])]);
    const { conversationId } = await ask(
      r.fetcher,
      'Explain: Debugger workflow',
      {
        item: item.id,
      },
    );
    const sent = JSON.stringify(r.bodies[0].messages);
    expect(sent).toContain('Breakpoints, watch expressions and stepping.');
    expect(sent).toContain('Done when: You can step through a failing test.');
    expect(sent).toContain('roadmap item \\"Debugger workflow\\"');
    const stored = await prisma.agentMessage.findFirst({
      where: { conversationId, role: 'USER' },
    });
    expect(stored!.content).toBe('Explain: Debugger workflow');
    // Another owner's item is never read.
    const r2 = router([streamed([text('Nothing to see.'), end()])]);
    await ask(r2.fetcher, 'Explain: something', {
      item: 'cmnotmineatall00000',
    });
    expect(JSON.stringify(r2.bodies[0].messages)).not.toContain('Done when');
  });

  it('names the record in the title of a conversation started from its page', async () => {
    const app = await prisma.jobApplication.create({
      data: {
        userId: user.id,
        company: 'Clipboard Health',
        role: 'Backend engineer',
        stage: 'APPLIED',
      },
    });
    const r = router([streamed([text('Follow up on Friday.'), end()])]);
    const { conversationId } = await ask(
      r.fetcher,
      'What should I do next here?',
      {
        page: `/jobs/${app.id}`,
      },
    );
    expect(
      (await prisma.agentConversation.findUnique({
        where: { id: conversationId },
      }))!.title,
    ).toBe('Clipboard Health: What should I do next here?');
  });
});
