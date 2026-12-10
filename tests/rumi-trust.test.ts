/**
 * WI-162, Part 3 (trust): what Rumi does is always visible, true and reversible. 3.3: Rumi
 * is told what became of its own cards and changes.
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
import { answerFor, sendMessage } from '../src/features/agent/service';
import {
  NO_CARD_LINE,
  NOT_SENT,
  STILL_ANSWERING,
} from '../src/features/agent/constants';
import {
  applyRequest,
  dismissRequest,
  prepareRequest,
  undoRequest,
} from '../src/features/agent/requests';
import { undoWrite } from '../src/features/agent/writes';
import { readActions } from '../src/features/agent/write-domain';
import { readRequests } from '../src/features/agent/request-domain';
import { TOOL_DEFS } from '../src/features/agent/registry';
import { restore } from '../src/features/undo/service';
import { DELETED } from '../src/features/deletes/domain';
import { runTool } from '../src/features/agent/tools';
import { readPage } from '../src/features/agent/page-context';
import { pageRef } from '../src/features/agent/page-domain';
import {
  cardStream,
  cardText,
  claimsCard,
  historyWindow,
  NO_CARD_MADE,
  systemPrompt,
} from '../src/features/agent/domain';
import { readMetadata, stateLine } from '../src/features/agent/plan-domain';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-11-03';
const now = localInstant(day, '10:00', zone);

const card = (status: string, extra: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  kind: 'add_application',
  args: { company: 'Stripe', role: 'Backend engineer' },
  summary: ['Stripe · Backend engineer', 'Applied today'],
  snapshot: { requestId: randomUUID() },
  status,
  ...extra,
});
const action = (status: 'done' | 'undone') => ({
  id: randomUUID(),
  tool: 'add_note',
  label: 'Note added',
  detail: 'check the plan',
  undo: { kind: 'remove-note', payload: { id: 'n1' } },
  status,
});
const proposal = (status: string, extra: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  day: '2026-11-04',
  blocks: [
    {
      title: 'Graphs',
      kind: 'DSA',
      start: '09:00',
      end: '10:00',
      reason: 'r',
    },
  ],
  status,
  ...extra,
});

describe('the text beside a card (the eval of 2026-12-09, pure)', () => {
  it('ends after the second sentence or before a list, whichever is first', () => {
    expect(cardText('One. Two. Three.')).toBe('One. Two.');
    expect(
      cardText('Two goals are on the card:\n- Arrays 09:00\n- Graphs'),
    ).toBe('Two goals are on the card:');
    expect(
      cardText('Kal ke 2 goals card par hain! Add 2 goals dabao. Bas.'),
    ).toBe('Kal ke 2 goals card par hain! Add 2 goals dabao.');
    expect(cardText('Only one sentence')).toBe('Only one sentence');
    // A time or a date is not a sentence's end.
    expect(cardText('At 9.30 on Tue 17 Nov. Then 10:00. More.')).toBe(
      'At 9.30 on Tue 17 Nov. Then 10:00.',
    );
  });
  it('streams only what is kept, so the saved answer reads as it was watched', () => {
    const text =
      'Two goals are on the card. Press Add 2 goals. Then more.\n- a';
    for (const size of [1, 3, 7, 50]) {
      const seen: string[] = [];
      const send = cardStream((e) => {
        if ('text' in e) seen.push(e.text);
      });
      for (let i = 0; i < text.length; i += size)
        send({ text: text.slice(i, i + size) });
      expect(seen.join('')).toBe(cardText(text));
    }
    const list = 'On the card:\n- one\n- two';
    const seen: string[] = [];
    const send = cardStream((e) => {
      if ('text' in e) seen.push(e.text);
    });
    for (const ch of list) send({ text: ch });
    expect(seen.join('')).not.toMatch(/-/);
    expect(cardText(list)).toBe('On the card:');
  });
  it('says goal, never block, beside a card, the same on the stream (the eval of merge B)', () => {
    expect(
      cardText('Two DSA blocks are on the card. Block time is kept.'),
    ).toBe('Two DSA goals are on the card. Goal time is kept.');
    // Only the whole word: a blockchain or a code block's word inside another stays.
    expect(cardText('A blockchain goal is on the card.')).toBe(
      'A blockchain goal is on the card.',
    );
    const text = 'Kal ke do DSA blocks card par hain. Add 2 goals dabao. Bas.';
    for (const size of [1, 2, 3, 4, 5, 9, 60]) {
      const seen: string[] = [];
      const send = cardStream((e) => {
        if ('text' in e) seen.push(e.text);
      });
      for (let i = 0; i < text.length; i += size)
        send({ text: text.slice(i, i + size) });
      expect(seen.join(''), `size ${size}`).toBe(cardText(text));
      expect(seen.join('')).not.toMatch(/block/i);
    }
  });
});

describe('a card claimed in words (the eval of 2026-12-10, pure)', () => {
  it('knows a claim from an offer or a refusal, in English and Hinglish', () => {
    // Merge C's eval (#9): the plain no the guard asks for is not a claim, so a sent-back answer
    // that asks which goal is shown, not replaced.
    expect(
      claimsCard('Which goal should move to tomorrow? No card is ready yet.'),
    ).toBe(false);
    expect(claimsCard('No card is ready.')).toBe(false);
    expect(claimsCard('Not a card is ready, tell me which one.')).toBe(false);
    expect(claimsCard("I haven't made a card. Which goal do you mean?")).toBe(
      false,
    );
    expect(claimsCard('Koi card nahi bana. Kaunsa goal?')).toBe(false);
    expect(claimsCard('card nahi bana, batao kaunsa')).toBe(false);
    // A real claim still is one.
    expect(claimsCard('The card is ready below.')).toBe(true);
    expect(claimsCard("Here's a card to move it to tomorrow.")).toBe(true);
    expect(claimsCard("I've put it on a card for you.")).toBe(true);
    expect(claimsCard('Card bana diya, neeche dabao.')).toBe(true);
    for (const claim of [
      'Here is a card to add Stripe, Backend engineer, as saved.',
      'Two Sum is on a card for you with 25 minutes.',
      'Two goals are on the card.',
      'Kal ke goals ka card bana diya hai.',
      'Dono goals card par hain.',
      "I've put two goals on a card, with nothing added until you press Add 2 goals.",
      'I have made a card for it.',
      'The card is ready below.',
      "It's on the card above: press Add.",
      'Card bana di hai, dabao.',
    ])
      expect(claimsCard(claim), claim).toBe(true);
    for (const not of [
      'Say the word and I’ll put it on a card.',
      'Nothing changes until you tell me and I put it on a card.',
      'Is hafte ke goals main set nahi kar sakti, isliye abhi koi card nahi banaya.',
      'Which goal should I move?',
      'I made no card for this.',
      'I have not made a card yet.',
      'Batao to main use remove karne ka card bana doon.',
    ])
      expect(claimsCard(not), not).toBe(false);
  });
});

describe('what became of Rumi’s cards (3.3, pure)', () => {
  it('says each card’s and change’s state, and nothing for an answer without any', () => {
    expect(stateLine(null)).toBeNull();
    expect(stateLine({ tools: ['get_today'], costMicros: 10 })).toBeNull();
    const line = stateLine({
      proposals: [proposal('dismissed'), proposal('shown', { undone: true })],
      requests: [
        card('applied'),
        card('shown'),
        card('shown', { undone: true }),
      ],
      actions: [action('done'), action('undone')],
    })!;
    expect(line).toMatch(/^\[what became of this: /);
    expect(line).toContain('plan card for Wed 4 Nov: dismissed');
    expect(line).toContain('plan card for Wed 4 Nov: applied, then undone');
    expect(line).toContain(
      'add application card "Stripe · Backend engineer": applied',
    );
    expect(line).toContain(
      'add application card "Stripe · Backend engineer": not pressed',
    );
    expect(line).toContain(
      'add application card "Stripe · Backend engineer": applied, then undone',
    );
    expect(line).toContain('note added "check the plan": done;');
    expect(line).toContain('note added "check the plan": done, then undone');
  });
  it('adds the line to Rumi’s own answers in the history, never to the owner’s', () => {
    const window = historyWindow([
      {
        role: 'USER',
        content: 'add Stripe',
        metadata: { requests: [card('dismissed')] },
      },
      {
        role: 'ASSISTANT',
        content: 'Here is a card.',
        metadata: { requests: [card('dismissed')] },
      },
      {
        role: 'ASSISTANT',
        content: 'Two goals today.',
        metadata: { tools: [] },
      },
    ]);
    expect(window[0]).toEqual({ role: 'user', content: 'add Stripe' });
    expect(window[1].content).toBe(
      'Here is a card.\n\n[what became of this: add application card "Stripe · Backend engineer": dismissed]',
    );
    expect(window[2].content).toBe('Two goals today.');
  });
  it('tells the model the line is data, and to read before placing a goal', () => {
    const prompt = systemPrompt({
      today: day,
      weekday: 'Tuesday',
      zone,
      memory: [],
      planUntil: '2026-11-08',
    });
    expect(prompt).toMatch(/"what became of this"/);
    expect(prompt).toMatch(
      /never ask the owner to press a card it says was dismissed/,
    );
    expect(prompt).toMatch(/Never say when or where a goal is from memory/);
  });
  it('says what it cannot do first, and makes a substitute only after a yes (3.4)', () => {
    const prompt = systemPrompt({
      today: day,
      weekday: 'Tuesday',
      zone,
      memory: [],
      planUntil: '2026-11-08',
    });
    expect(prompt).toMatch(
      /your first sentence says plainly that you cannot do it/,
    );
    expect(prompt).toMatch(/make it only after the owner says yes/);
    expect(prompt).toMatch(/not a note for a reminder/);
    // The eval of 2026-12-09: both models answered "is hafte ke teen goal" with a plan card.
    // WI-162 (Part 7): the week's goals have their own card now (add_goals), replacing the
    // merge-A line that said Rumi could not set them.
    expect(prompt).toMatch(/Goals for the week are added with add_goals/);
    expect(
      TOOL_DEFS.find((t) => t.name === 'propose_blocks')?.describe,
    ).toMatch(/Never for this week's goals: those are add_goals/);
  });
  it('asks which goal when the words do not say, and offers a lighter day in words (eval)', () => {
    const prompt = systemPrompt({
      today: day,
      weekday: 'Tuesday',
      zone,
      memory: [],
      planUntil: '2026-11-08',
    });
    expect(prompt).toMatch(/do not name the goal \("move it"/);
    expect(prompt).toMatch(/ask which in one short question/);
    expect(prompt).toMatch(/lighten the day, that is an offer in words/);
    expect(prompt).toMatch(
      /Never make a card to remove a goal unless the owner named what to remove/,
    );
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
/** A fake OpenRouter: a queue of answers; it keeps every chat request's body. */
function fakeRouter(answers: Answer[], delayMs = 0) {
  const bodies: { messages: { role: string; content: unknown }[] }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr')) return Response.json(zdrList);
    if (u.includes('/models/')) return Response.json(endpointList);
    bodies.push(JSON.parse(String(init?.body)));
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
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
  return { fetcher, bodies };
}
/** The text of a request's message, whether plain or a cached block. */
const textOf = (content: unknown) =>
  typeof content === 'string'
    ? content
    : (content as { text: string }[]).map((p) => p.text).join('');

describe.skipIf(!url)('Rumi’s trust (WI-162 Part 3, PostgreSQL)', () => {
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
    const id = `trust-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'T', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });

  it('cuts the text beside a card to two sentences, and leaves an answer without one whole (eval)', async () => {
    const long =
      'Stripe is on the card. Nothing is added until you press Add application. Here is why it fits:\n- backend\n- remote';
    const carded = fakeRouter([
      {
        tools: [
          {
            // WI-162 (Part 7): an application is added at once now, so these card tests
            // use the Target card (the application card was the card these tests used).
            name: 'set_goal',
            args: { title: 'An offer from Stripe' },
          },
        ],
      },
      { content: long },
    ]);
    const sent = await sendMessage(
      user,
      { text: 'add Stripe, backend engineer, to my jobs' },
      now,
      carded.fetcher,
    );
    expect(sent.message.content).toBe(
      'Stripe is on the card. Nothing is added until you press Add application.',
    );
    // Without a card the same shape is kept whole (and claims no card).
    const free =
      'Stripe fits. It is remote. Here is why it fits:\n- backend\n- remote';
    const plain = fakeRouter([{ content: free }]);
    const whole = await sendMessage(
      user,
      { text: 'what fits me?' },
      new Date(+now + 60_000),
      plain.fetcher,
    );
    expect(whole.message.content).toBe(free);
  });

  it('sends back once an answer that claims a card it never made (the eval of 2026-12-10)', async () => {
    const router = fakeRouter([
      {
        content:
          'Here is a card to add Stripe. Nothing is added until you press it.',
      },
      {
        tools: [
          {
            // WI-162 (Part 7): an application is added at once now, so these card tests
            // use the Target card (the application card was the card these tests used).
            name: 'set_goal',
            args: { title: 'An offer from Stripe' },
          },
        ],
      },
      { content: 'Stripe is on the card. Press Add application to add it.' },
    ]);
    const sent = await sendMessage(
      user,
      { text: 'Add Stripe, backend engineer, to my jobs' },
      now,
      router.fetcher,
    );
    expect(readRequests(sent.message.metadata).map((r) => r.kind)).toEqual([
      'set_goal',
    ]);
    expect(sent.message.content).toBe(
      'Stripe is on the card. Press Add application to add it.',
    );
    // The second request carried the false answer and Silsila's note.
    expect(
      router.bodies[1].messages.slice(-2).map((m) => textOf(m.content)),
    ).toEqual([
      'Here is a card to add Stripe. Nothing is added until you press it.',
      NO_CARD_MADE,
    ]);
    // Once only, never a loop; and a second false claim is not shown: a plain line takes its
    // place (the owner's rule of 2026-12-10, replacing "kept as the answer").
    const again = fakeRouter([
      { content: 'Here is a card for it.' },
      { content: 'Here is a card for it.' },
    ]);
    const kept = await sendMessage(
      user,
      { text: 'add it' },
      new Date(+now + 60_000),
      again.fetcher,
    );
    expect(again.bodies).toHaveLength(2);
    expect(kept.message.content).toBe(NO_CARD_LINE);
  });

  it('never sends back an answer about a card that still waits earlier in the conversation', async () => {
    const first = fakeRouter([
      {
        tools: [
          {
            // WI-162 (Part 7): an application is added at once now, so these card tests
            // use the Target card (the application card was the card these tests used).
            name: 'set_goal',
            args: { title: 'An offer from Stripe' },
          },
        ],
      },
      { content: 'Here is a card for Stripe.' },
    ]);
    const sent = await sendMessage(
      user,
      { text: 'add Stripe, backend engineer, to my jobs' },
      now,
      first.fetcher,
    );
    // The card is neither applied nor dismissed; the owner asks about it.
    const next = fakeRouter([
      { content: 'It is on the card above: press Add application.' },
    ]);
    const answer = await sendMessage(
      user,
      { conversationId: sent.conversationId, text: 'did you add it?' },
      new Date(+now + 60_000),
      next.fetcher,
    );
    expect(next.bodies).toHaveLength(1);
    expect(answer.message.content).toBe(
      'It is on the card above: press Add application.',
    );
    expect(readRequests(answer.message.metadata)).toEqual([]);
    // Once that card is dismissed, the same words about a card are sent back.
    const [c] = readMetadata(sent.message.metadata).requests;
    await dismissRequest(user, sent.message.id, c.id);
    const after = fakeRouter([
      { content: 'It is on the card above: press Add application.' },
      { content: 'I made no card; say the word and I will.' },
    ]);
    await sendMessage(
      user,
      { conversationId: sent.conversationId, text: 'and now?' },
      new Date(+now + 120_000),
      after.fetcher,
    );
    expect(after.bodies).toHaveLength(2);
  });

  it('tells Rumi that the card it made was dismissed (3.3)', async () => {
    const first = fakeRouter([
      {
        tools: [
          {
            // WI-162 (Part 7): an application is added at once now, so these card tests
            // use the Target card (the application card was the card these tests used).
            name: 'set_goal',
            args: { title: 'An offer from Stripe' },
          },
        ],
      },
      { content: 'Here is a card.' },
    ]);
    const sent = await sendMessage(
      user,
      { text: 'add Stripe, backend engineer, to my jobs' },
      now,
      first.fetcher,
    );
    const [c] = readMetadata(sent.message.metadata).requests;
    await dismissRequest(user, sent.message.id, c.id);
    const second = fakeRouter([{ content: 'Noted.' }]);
    await sendMessage(
      user,
      { conversationId: sent.conversationId, text: 'did you add it?' },
      new Date(+now + 60_000),
      second.fetcher,
    );
    const told = second.bodies[0].messages
      .filter((m) => m.role === 'assistant')
      .map((m) => textOf(m.content));
    expect(told).toEqual([
      'Here is a card.\n\n[what became of this: set goal card "An offer from Stripe": dismissed]',
    ]);
  });

  // ---- 3.6: Undo takes back exactly what was added, once, under the lock ----
  const ask = async (text: string, answers: Answer[]) => {
    const r = fakeRouter(answers);
    return sendMessage(user, { text }, now, r.fetcher);
  };
  const note = () =>
    ask('note: buy milk', [
      { tools: [{ name: 'add_note', args: { body: 'buy milk' } }] },
      { content: 'Added.' },
    ]);
  const slow = (counter: { runs: number }) => async (k: string, p: unknown) => {
    counter.runs++;
    await new Promise((r) => setTimeout(r, 150));
    return restore(user, k, p);
  };

  it('runs one Undo of a change however often it is pressed at once (3.6, probe C2)', async () => {
    const sent = await note();
    const [action] = readActions(sent.message.metadata);
    const counter = { runs: 0 };
    const both = await Promise.allSettled([
      undoWrite(user, sent.message.id, action.id, slow(counter)),
      undoWrite(user, sent.message.id, action.id, slow(counter)),
    ]);
    expect(counter.runs).toBe(1);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      0,
    );
  });

  it('never loses what was saved on the answer while an Undo ran (3.6, probe C3)', async () => {
    const sent = await note();
    const [action] = readActions(sent.message.metadata);
    await undoWrite(user, sent.message.id, action.id, async (k, p) => {
      // Rumi's kept lines land meanwhile, as they do a few seconds after an answer.
      const meta = (
        await prisma.agentMessage.findUniqueOrThrow({
          where: { id: sent.message.id },
        })
      ).metadata as Record<string, unknown>;
      await prisma.agentMessage.update({
        where: { id: sent.message.id },
        data: {
          metadata: {
            ...meta,
            kept: [{ id: 'm1', text: 'Buys milk on Tuesdays', kind: 'HABIT' }],
          },
        },
      });
      return restore(user, k, p);
    });
    const after = (
      await prisma.agentMessage.findUniqueOrThrow({
        where: { id: sent.message.id },
      })
    ).metadata as Record<string, unknown>;
    expect(after.kept).toEqual([
      { id: 'm1', text: 'Buys milk on Tuesdays', kind: 'HABIT' },
    ]);
    expect(readActions(after)[0].status).toBe('undone');
  });

  it('gives the claim back when an Undo fails, so it can be pressed again (3.6)', async () => {
    const sent = await note();
    const [action] = readActions(sent.message.metadata);
    await expect(
      undoWrite(user, sent.message.id, action.id, async () => {
        throw new Error('network');
      }),
    ).rejects.toThrow('network');
    const meta = (
      await prisma.agentMessage.findUniqueOrThrow({
        where: { id: sent.message.id },
      })
    ).metadata;
    expect(readActions(meta)[0].status).toBe('done');
    await undoWrite(user, sent.message.id, action.id, (k, p) =>
      restore(user, k, p),
    );
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      0,
    );
  });

  it('runs one Undo of a card however often it is pressed at once (3.6, probe C4)', async () => {
    const made = await prepareRequest(
      user,
      'set_goal',
      { title: 'Ship the audit' },
      now,
    );
    const convo = await prisma.agentConversation.create({
      data: { userId: user.id, title: 'T' },
    });
    const msg = await prisma.agentMessage.create({
      data: {
        conversationId: convo.id,
        userId: user.id,
        role: 'ASSISTANT',
        content: 'Card.',
        metadata: { requests: [made.card] } as object,
      },
    });
    await applyRequest(user, msg.id, made.card!.id, now);
    const counter = { runs: 0 };
    const both = await Promise.allSettled([
      undoRequest(user, msg.id, made.card!.id, slow(counter)),
      undoRequest(user, msg.id, made.card!.id, slow(counter)),
    ]);
    expect(counter.runs).toBe(1);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const [c] = readRequests(
      (await prisma.agentMessage.findUniqueOrThrow({ where: { id: msg.id } }))
        .metadata,
    );
    expect(c).toMatchObject({ status: 'shown', undone: true });
    expect(c.undo).toBeUndefined();
    expect(await prisma.goal.count({ where: { userId: user.id } })).toBe(0);
  });

  const addGoal = () =>
    ask('add a goal tomorrow at 19', [
      {
        tools: [
          {
            // WI-162 (Part 7): add_goal replaces the retired add_block.
            name: 'add_goal',
            args: {
              day: '2026-11-04',
              title: 'Graphs',
              start: '19:00',
              minutes: 60,
            },
          },
        ],
      },
      { content: 'Added.' },
    ]);

  it('removes a goal Rumi added, leaving no row on Home or Goal (3.6, probe C8)', async () => {
    const sent = await addGoal();
    const [action] = readActions(sent.message.metadata);
    expect(action.undo.kind).toBe('remove-added-goals');
    await undoWrite(user, sent.message.id, action.id, (k, p) =>
      restore(user, k, p),
    );
    // Removed as the row's own Remove removes: the pages leave a deleted goal out.
    const rows = await prisma.timeBlock.findMany({
      where: { dailyPlan: { userId: user.id }, title: 'Graphs' },
      select: { status: true, skipReason: true },
    });
    expect(rows).toEqual([{ status: 'CANCELLED', skipReason: DELETED }]);
  });

  it('leaves a goal Rumi added once it was started or changed, and says so (3.6)', async () => {
    const sent = await addGoal();
    const [action] = readActions(sent.message.metadata);
    const block = await prisma.timeBlock.findFirstOrThrow({
      where: { dailyPlan: { userId: user.id }, title: 'Graphs' },
    });
    await prisma.timeBlock.update({
      where: { id: block.id },
      data: { title: 'Graphs: BFS' },
    });
    await expect(
      undoWrite(user, sent.message.id, action.id, (k, p) =>
        restore(user, k, p),
      ),
    ).rejects.toThrow(/started or changed since/);
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: block.id } }))
        .status,
    ).toBe('PLANNED');
    // The refusal gives the Undo back: the change still reads as done.
    const meta = (
      await prisma.agentMessage.findUniqueOrThrow({
        where: { id: sent.message.id },
      })
    ).metadata;
    expect(readActions(meta)[0].status).toBe('done');
  });

  it('still undoes a goal added before WI-162 the old way, by cancelling it', async () => {
    const sent = await addGoal();
    const [action] = readActions(sent.message.metadata);
    // An answer stored before WI-162 carries the old undo.
    const meta = sent.message.metadata as Record<string, unknown>;
    await prisma.agentMessage.update({
      where: { id: sent.message.id },
      data: {
        metadata: {
          ...meta,
          // Stored by add_block, the tool before WI-162 Part 7, with its old undo.
          actions: [
            {
              ...action,
              tool: 'add_block',
              undo: {
                kind: 'cancel-block',
                payload: {
                  id: (
                    action.undo.payload as {
                      goals: { blockId: string }[];
                    }
                  ).goals[0].blockId,
                },
              },
            },
          ],
        } as object,
      },
    });
    await undoWrite(user, sent.message.id, action.id, (k, p) =>
      restore(user, k, p),
    );
    expect(
      (
        await prisma.timeBlock.findFirstOrThrow({
          where: { dailyPlan: { userId: user.id }, title: 'Graphs' },
        })
      ).status,
    ).toBe('CANCELLED');
  });

  // ---- 3.7: an area that is off stays hidden from Rumi ----
  const at = (time: string) => localInstant(day, time, zone);
  const block = async (
    title: string,
    from: string,
    to: string,
    category: string,
    extra: Record<string, unknown> = {},
  ) => {
    const plan = await prisma.dailyPlan.upsert({
      where: { userId_date: { userId: user.id, date: new Date(day) } },
      create: { userId: user.id, date: new Date(day), generatedAt: now },
      update: {},
    });
    return prisma.timeBlock.create({
      data: {
        dailyPlanId: plan.id,
        title,
        category,
        plannedStart: at(from),
        plannedEnd: at(to),
        ...extra,
      },
    });
  };

  it('reads nothing of an area that is off, through the shared reads or the page (3.7, probe A1)', async () => {
    const app = await prisma.jobApplication.create({
      data: {
        userId: user.id,
        company: 'Northwind Hidden Co',
        role: 'Backend Engineer',
        stage: 'APPLIED',
      },
    });
    const round = await prisma.interviewRound.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        title: 'Loop',
        type: 'CODING',
        scheduledStart: at('15:00'),
        timezone: zone,
      },
    });
    await block(
      'Interview: Northwind Hidden Co',
      '15:00',
      '16:00',
      'INTERVIEW',
      {
        interviewRoundId: round.id,
      },
    );
    await block('Apply to Fabrikam', '12:00', '12:30', 'Job search');
    await block('Graphs: BFS', '18:00', '19:00', 'DSA');
    const topic = await prisma.dsaTopic.create({
      data: { name: `Arrays ${randomUUID()}` },
    });
    const p = await prisma.dsaProblem.create({
      data: {
        userId: user.id,
        topicId: topic.id,
        title: 'Two Sum Hidden',
        platform: 'LEETCODE',
        problemUrl: '',
        difficulty: 'EASY',
      },
    });
    const dsa = await prisma.roadmap.create({
      data: {
        userId: user.id,
        title: 'DSA Patterns',
        key: 'dsa-patterns',
        surface: 'PRACTICE',
        studyAi: true,
        curriculum: true,
      },
    });
    await prisma.roadmapItem.create({
      data: {
        userId: user.id,
        roadmapId: dsa.id,
        section: 'Arrays',
        title: 'Two pointers lesson',
        status: 'NOT_STARTED',
      },
    });
    const mine = await prisma.roadmap.create({
      data: { userId: user.id, title: 'Backend', studyAi: true },
    });
    await prisma.roadmapItem.create({
      data: {
        userId: user.id,
        roadmapId: mine.id,
        section: 'HTTP',
        title: 'Two-phase commit',
        status: 'NOT_STARTED',
      },
    });
    const on = { ...user, practiceOn: true, jobsOn: true };
    const off = { ...user, practiceOn: false, jobsOn: false };
    const read = async (
      u: typeof user,
      name: 'get_today' | 'get_roadmaps' | 'get_activity',
    ) =>
      JSON.stringify(
        await runTool(u, name, name === 'get_activity' ? { days: 7 } : {}, now),
      );
    // On, as before.
    expect(await read(on, 'get_today')).toContain('Northwind Hidden Co');
    expect(await read(on, 'get_roadmaps')).toContain('DSA Patterns');
    // Off: the interview and the job search goal are only busy; the curriculum is left out.
    const today = await read(off, 'get_today');
    expect(today).not.toContain('Northwind Hidden Co');
    expect(today).not.toContain('Apply to Fabrikam');
    expect(today).toContain('Graphs: BFS');
    expect(
      (JSON.parse(today).goals as { busy?: boolean }[]).filter((b) => b.busy),
    ).toHaveLength(2);
    expect(await read(off, 'get_roadmaps')).not.toContain('DSA Patterns');
    expect(await read(off, 'get_roadmaps')).toContain('Backend');
    const items = JSON.stringify(
      await runTool(off, 'find_items', { text: 'two' }, now),
    );
    expect(items).not.toContain('Two pointers lesson');
    expect(items).toContain('Two-phase commit');
    const pageApp = await readPage(off, pageRef(`/jobs/${app.id}`), now);
    expect(pageApp).toEqual({ line: 'The owner opened you on Jobs.', ids: [] });
    const pageProblem = await readPage(off, pageRef(`/dsa/${p.id}`), now);
    expect(pageProblem.line).not.toContain('Two Sum Hidden');
    expect(pageProblem.ids).toEqual([]);
  });

  it('refuses at the press a card whose area was switched off (3.7, probe A2)', async () => {
    const app = await prisma.jobApplication.create({
      data: {
        userId: user.id,
        company: 'Contoso',
        role: 'Backend Engineer',
        stage: 'APPLIED',
      },
    });
    const made = await prepareRequest(
      user,
      'change_stage',
      { applicationId: app.id, stage: 'REJECTED' },
      now,
    );
    const convo = await prisma.agentConversation.create({
      data: { userId: user.id, title: 'T' },
    });
    const msg = await prisma.agentMessage.create({
      data: {
        conversationId: convo.id,
        userId: user.id,
        role: 'ASSISTANT',
        content: 'Here is a card.',
        metadata: { requests: [made.card] } as object,
      },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { jobsOn: false },
    });
    await expect(
      applyRequest(user, msg.id, made.card!.id, now),
    ).rejects.toThrow('Jobs is off. Turn it on in Settings → Areas.');
    expect(
      (await prisma.jobApplication.findUniqueOrThrow({ where: { id: app.id } }))
        .stage,
    ).toBe('APPLIED');
  });

  // ---- 3.8: one question runs once ----
  const noteAnswers = (): Answer[] => [
    { tools: [{ name: 'add_note', args: { body: 'buy milk' } }] },
    { content: 'Added.' },
  ];

  it('runs a question sent twice with one id once, and answers the repeat from the first (3.8, probe C7)', async () => {
    const requestId = randomUUID();
    const first = fakeRouter(noteAnswers());
    const a = await sendMessage(
      user,
      { text: 'note: buy milk', requestId },
      now,
      first.fetcher,
    );
    const second = fakeRouter(noteAnswers());
    const b = await sendMessage(
      user,
      { text: 'note: buy milk', requestId },
      new Date(+now + 5_000),
      second.fetcher,
    );
    expect(second.bodies).toHaveLength(0);
    expect(b).toEqual(a);
    expect(
      await prisma.agentConversation.count({ where: { userId: user.id } }),
    ).toBe(1);
    expect(
      await prisma.agentMessage.count({ where: { userId: user.id } }),
    ).toBe(2);
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      1,
    );
    // The read-back gives the same answer and runs nothing.
    const back = await answerFor(user, requestId, new Date(+now + 6_000));
    expect(back).toMatchObject({ ok: true, reply: { id: a.message.id } });
  });

  it('never starts a second run while the first is still answering (3.8)', async () => {
    const requestId = randomUUID();
    const slow = fakeRouter(noteAnswers(), 300);
    const second = fakeRouter(noteAnswers());
    const asking = sendMessage(
      user,
      { text: 'note: buy milk', requestId },
      now,
      slow.fetcher,
    );
    await new Promise((r) => setTimeout(r, 100));
    // On the test's clock (the stored question's), a few moments after it was asked.
    await expect(
      sendMessage(
        user,
        { text: 'note: buy milk', requestId },
        new Date(+now + 1_000),
        second.fetcher,
      ),
    ).rejects.toThrow(STILL_ANSWERING);
    expect(
      await answerFor(user, requestId, new Date(+now + 1_000)),
    ).toMatchObject({ ok: false, pending: true, message: STILL_ANSWERING });
    expect(second.bodies).toHaveLength(0);
    const done = await asking;
    expect(slow.bodies).toHaveLength(2);
    expect(await prisma.quickNote.count({ where: { userId: user.id } })).toBe(
      1,
    );
    expect(
      await answerFor(user, requestId, new Date(+now + 2_000)),
    ).toMatchObject({ ok: true, reply: { id: done.message.id } });
  });

  it('says a question that never arrived was not sent, so the page offers Try again (3.8)', async () => {
    expect(await answerFor(user, randomUUID())).toEqual({
      ok: false,
      message: NOT_SENT,
      retry: true,
    });
  });
});
