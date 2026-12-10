/**
 * WI-162, Part 9 (cost and truth): two answer ceilings with Continue under the large one, long
 * old answers shortened in the history, the cache line, saved study answers reused without a
 * model call, and the number check (measured; enforced only when switched).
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
import {
  CEILING,
  HINGLISH_NOTE,
  NOT_SHOWN,
  answerBudget,
  answerLang,
  chatReservation,
  historyWindow,
  questionText,
  savableQuestion,
} from '../src/features/agent/domain';
import {
  GROUNDING,
  listLengths,
  ungrounded,
} from '../src/features/agent/grounding';
import { cacheLine } from '../src/features/ai/domain';
import { messageView } from '../src/features/agent/plan-domain';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-11-03';
const now = localInstant(day, '10:00', zone);

describe('two ceilings and a shorter history (Part 9.1, pure)', () => {
  it('gives a study question room and keeps the rest short, in English and Hinglish', () => {
    for (const q of [
      'Explain consistent hashing',
      'What is a heap?',
      'write a function to reverse a list',
      'binary search samjhao',
      'heap kya hota hai',
    ])
      expect(answerBudget(q), q).toEqual({
        study: true,
        maxTokens: CEILING.study,
      });
    for (const q of [
      'What is on today?',
      'kal ka plan bana do',
      'mark it done',
    ])
      expect(answerBudget(q).maxTokens, q).toBe(CEILING.ordinary);
    expect(answerBudget('Explain: Heaps', { explain: true }).study).toBe(true);
    // Merge C's eval: a topic word (interview, goal) never makes a study question a records one;
    // a possessive, a day or "due" does.
    expect(
      answerBudget(
        'Explain consistent hashing in full depth, the trade-offs I should name in an interview',
      ).maxTokens,
    ).toBe(CEILING.study);
    expect(answerBudget('teach me binary search').study).toBe(true);
    expect(answerBudget('mujhe binary search samjhao').study).toBe(true);
    // The owner's rule after merge C's eval: saving keeps the strict list. A study question
    // that names a record, or a fact the prompt carries (the streak, the Target), has room but
    // is never saved.
    expect(answerBudget('streak kya hai, samjhao').study).toBe(true);
    expect(savableQuestion('streak kya hai, samjhao')).toBe(false);
    expect(savableQuestion('explain how my Target is chosen')).toBe(false);
    expect(
      savableQuestion(
        'Explain consistent hashing in full depth, the trade-offs I should name in an interview',
      ),
    ).toBe(false);
    expect(savableQuestion('Explain consistent hashing')).toBe(true);
    expect(savableQuestion('mujhe binary search samjhao')).toBe(false);
    expect(savableQuestion('binary search samjhao')).toBe(true);
    expect(answerBudget('What is due for revision?').maxTokens).toBe(
      CEILING.ordinary,
    );
    // A conversation that needed room keeps it.
    expect(answerBudget('go on', { large: true }).maxTokens).toBe(
      CEILING.study,
    );
    // The reservation follows the ceiling.
    const msgs = [{ role: 'user' as const, content: 'x' }];
    expect(
      chatReservation(msgs, undefined, CEILING.study) -
        chatReservation(msgs, undefined, CEILING.ordinary),
    ).toBeGreaterThan(0);
  });
  it('sends the latest answer whole and shortens an older long one', () => {
    const long = 'a'.repeat(2000);
    const window = historyWindow([
      { role: 'USER', content: 'q1' },
      { role: 'ASSISTANT', content: long },
      { role: 'USER', content: 'q2' },
      { role: 'ASSISTANT', content: long },
    ]);
    expect(window[1].content).toBe(`${'a'.repeat(600)}… ${NOT_SHOWN}`);
    expect(window[3].content).toBe(long);
  });
  it('says the cache share only after 20 calls', () => {
    expect(cacheLine({ calls: 19, input: 100, cached: 60 })).toBeNull();
    expect(cacheLine({ calls: 20, input: 100, cached: 62 })).toBe(
      '62% of what Rumi read this month came from cache.',
    );
  });
});

describe('saved study answers: the key (Part 9.2, pure)', () => {
  it('ignores case, spaces and punctuation, and knows the language', () => {
    expect(questionText('  Explain   Binary search, please!! ')).toBe(
      questionText('explain binary search please'),
    );
    expect(answerLang('binary search kya hota hai')).toBe('hinglish');
    expect(answerLang('Explain binary search')).toBe('english');
    // Merge C's eval: these were answered in English.
    expect(answerLang('mera streak kaisa chal raha hai?')).toBe('hinglish');
    expect(
      answerLang('20 minute baad yaad dilana ki recruiter ko call karna hai'),
    ).toBe('hinglish');
    expect(answerLang('What is on today?')).toBe('english');
  });
  it('never saves a question about the records', () => {
    expect(savableQuestion('Explain binary search')).toBe(true);
    expect(savableQuestion('Explain my plan for today')).toBe(false);
    expect(savableQuestion('What is on today?')).toBe(false);
    // Explain it is a study question by where it comes from.
    expect(savableQuestion('Explain: My roadmap goals', true)).toBe(true);
  });
});

describe('the number check (Part 9.3, pure)', () => {
  const facts = [
    JSON.stringify({
      goals: [
        { time: '09:00–10:00', title: 'A' },
        { time: '18:30–19:30', title: 'B' },
        { time: '20:00–20:45', title: 'C' },
      ],
      day: '2026-11-17',
      minutes: 90,
      done: 2,
      target: 5,
    }),
    'Today is Tuesday 2026-11-03.',
  ];
  const lists = listLengths(JSON.parse(facts[0]));
  it('grounds times, dates in three forms, minutes against hours, sums, differences and counts', () => {
    expect(
      ungrounded(
        'At 9:00 and 18:30 on Tue 17 Nov (17 Nov, 2026-11-17): 90 min, 1h 30m, 3 left of 5, 7 in all, 3 goals.',
        facts,
        lists,
      ),
    ).toEqual([]);
    // A time moved by a number in the facts: 18:30 + 90 min.
    expect(ungrounded('Done by 20:00.', facts, lists)).toEqual([]);
  });
  it('finds a number, a time and a date that are not in the records', () => {
    expect(
      ungrounded('218 problems by 13:37 on 25 Dec.', facts, lists),
    ).toEqual(['25 Dec', '13:37', '218 problems']);
  });
  it('takes a number from the owner’s own words and leaves code alone', () => {
    expect(
      ungrounded('You said 45 minutes.', [...facts, 'I did 45 minutes'], lists),
    ).toEqual([]);
    expect(ungrounded('```\nfor i in range(1000):\n```', facts, lists)).toEqual(
      [],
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
type Answer = {
  content?: string;
  tools?: { name: string; args: unknown }[];
  finish?: string;
};
/** A fake OpenRouter: a queue of answers; it keeps what each tool call returned. */
function fakeRouter(answers: Answer[]) {
  const results: string[] = [];
  const bodies: {
    max_tokens: number;
    messages: { role: string; content: unknown }[];
  }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.endsWith('/endpoints/zdr')) return Response.json(zdrList);
    if (u.includes('/models/')) return Response.json(endpointList);
    const body = JSON.parse(String(init?.body)) as {
      max_tokens: number;
      messages: { role: string; content: string }[];
    };
    bodies.push(body);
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
          finish_reason: a.tools ? 'tool_calls' : (a.finish ?? 'stop'),
        },
      ],
    });
  }) as typeof fetch;
  return {
    fetcher,
    bodies,
    results: () => results.map((r) => JSON.parse(r)),
  };
}

describe.skipIf(!url)('cost and truth (WI-162 Part 9, PostgreSQL)', () => {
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
    const id = `cost-${tag}-${randomUUID()}`;
    return prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'C', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  };
  beforeAll(() => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
  });
  afterAll(async () => {
    process.env = saved;
    GROUNDING.mode = 'measure';
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    user = await make('a');
    other = await make('b');
  });
  afterEach(async () => {
    GROUNDING.mode = 'measure';
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
  });
  const ask = async (
    text: string,
    answers: Answer[],
    extra: { conversationId?: string; fresh?: boolean } = {},
    who: Owner = user,
    at = now,
  ) => {
    const r = fakeRouter(answers);
    const sent = await sendMessage(who, { text, ...extra }, at, r.fetcher);
    return { sent, bodies: r.bodies, results: r.results() };
  };

  it('tells the model to answer a Hinglish question in Hinglish, for that turn only', async () => {
    const hi = await ask('aaj kya plan hai?', [{ content: 'Aaj ka plan…' }]);
    const text = (c: unknown) =>
      typeof c === 'string'
        ? c
        : (c as { text: string }[]).map((p) => p.text).join('');
    expect(text(hi.bodies[0].messages.at(-1)!.content)).toContain(
      HINGLISH_NOTE,
    );
    // Never stored with the question, so the history and the cache stay as they were.
    expect(
      await prisma.agentMessage.count({
        where: { userId: user.id, content: { contains: 'Silsila:' } },
      }),
    ).toBe(0);
    const en = await ask(
      'What is on today?',
      [{ content: 'Two goals.' }],
      {},
      user,
      new Date(+now + 60_000),
    );
    expect(text(en.bodies[0].messages.at(-1)!.content)).not.toContain(
      HINGLISH_NOTE,
    );
  });

  it('runs Continue after a cut tool-free answer, and what follows, under the large ceiling', async () => {
    const first = await ask('hashing ke baare mein batao', [
      { content: 'Consistent hashing places keys on a ring', finish: 'length' },
    ]);
    expect(first.bodies[0].max_tokens).toBe(CEILING.ordinary);
    expect(first.sent.message.metadata).toMatchObject({
      cut: true,
      large: true,
    });
    const go = await ask(
      'Continue from where you stopped.',
      [{ content: 'and so on.' }],
      { conversationId: first.sent.conversationId },
      user,
      new Date(+now + 60_000),
    );
    expect(go.bodies[0].max_tokens).toBe(CEILING.study);
  });

  it('reuses a saved study answer without a model call, outside the limits; Ask again asks', async () => {
    const one = await ask('Explain binary search', [
      { content: 'Halve the range each step.' },
    ]);
    expect(one.bodies).toHaveLength(1);
    // The same question in other words of the same kind: no call, the saved text, its day.
    const two = await ask(
      'explain binary search!',
      [{ content: 'never sent' }],
      {},
      user,
      new Date(+now + 60_000),
    );
    expect(two.bodies).toHaveLength(0);
    expect(two.sent.message.content).toBe('Halve the range each step.');
    expect(messageView({ ...two.sent.message, role: 'ASSISTANT' }).saved).toBe(
      day,
    );
    // A saved answer is not counted against the limits.
    expect(
      await prisma.agentMessage.count({
        where: {
          userId: user.id,
          role: 'ASSISTANT',
          metadata: { path: ['saved'], equals: true },
        },
      }),
    ).toBe(1);
    // Ask again goes to the model, and its answer is the one reused next.
    const again = await ask(
      'Explain binary search',
      [{ content: 'Compare the middle; keep one half.' }],
      { fresh: true },
      user,
      new Date(+now + 120_000),
    );
    expect(again.bodies).toHaveLength(1);
    const three = await ask(
      'Explain binary search',
      [],
      {},
      user,
      new Date(+now + 180_000),
    );
    expect(three.sent.message.content).toBe(
      'Compare the middle; keep one half.',
    );
    // Another owner never gets it.
    const theirs = await ask(
      'Explain binary search',
      [{ content: 'Their own answer.' }],
      {},
      other,
    );
    expect(theirs.bodies).toHaveLength(1);
  });

  it('never saves an answer that read the records or a records question', async () => {
    await ask('Explain binary search on my practice', [
      { content: 'From your problems…' },
    ]);
    const again = await ask(
      'Explain binary search on my practice',
      [{ content: 'Asked again.' }],
      {},
      user,
      new Date(+now + 60_000),
    );
    expect(again.bodies).toHaveLength(1);
    await ask(
      'Explain heaps',
      [
        { tools: [{ name: 'get_activity', args: { days: 7 } }] },
        { content: 'Heaps, as your week shows…' },
      ],
      {},
      user,
      new Date(+now + 120_000),
    );
    const heaps = await ask(
      'Explain heaps',
      [{ content: 'Fresh.' }],
      {},
      user,
      new Date(+now + 180_000),
    );
    expect(heaps.bodies).toHaveLength(1);
  });

  it('never saves a tool-free answer to a question about the streak, even one that asks to be taught', async () => {
    // The owner's rule after merge C's eval: the streak is in the prompt's own facts, so its
    // answer needs no tool and must still never be reused.
    const first = await ask('streak kya hai, samjhao', [
      { content: 'Tumhara streak abhi 0 din ka hai…' },
    ]);
    expect(first.bodies[0].max_tokens).toBe(CEILING.study);
    expect(
      await prisma.agentMessage.count({
        where: { userId: user.id, questionKey: { not: null } },
      }),
    ).toBe(0);
    const again = await ask(
      'streak kya hai, samjhao',
      [{ content: 'Asked again.' }],
      {},
      user,
      new Date(+now + 60_000),
    );
    expect(again.bodies).toHaveLength(1);
  });

  it('measures numbers not in the reads and shows nothing; enforce asks once and then says so', async () => {
    const measured = await ask('What is on today?', [
      { tools: [{ name: 'get_today', args: {} }] },
      { content: 'You have 218 problems due at 13:37.' },
    ]);
    expect(measured.bodies).toHaveLength(2);
    expect(measured.sent.message.metadata).toMatchObject({
      ungrounded: ['13:37', '218 problems'],
    });
    expect(
      messageView({ ...measured.sent.message, role: 'ASSISTANT' }).notGrounded,
    ).toBeNull();
    GROUNDING.mode = 'enforce';
    const enforced = await ask(
      'What is on today?',
      [
        { tools: [{ name: 'get_today', args: {} }] },
        { content: 'You have 218 problems due.' },
        { content: 'Still 218 problems.' },
      ],
      {},
      user,
      new Date(+now + 60_000),
    );
    // One more round with the note, then the line under the answer.
    expect(enforced.bodies).toHaveLength(3);
    // The last message carries the cache mark, so its text is in blocks.
    const last = enforced.bodies[2].messages.at(-1)!.content;
    const note =
      typeof last === 'string'
        ? last
        : (last as { text: string }[]).map((p) => p.text).join('');
    expect(note).toMatch(/not in the records you read: 218 problems/);
    expect(
      messageView({ ...enforced.sent.message, role: 'ASSISTANT' }).notGrounded,
    ).toEqual(['218 problems']);
  });
});
