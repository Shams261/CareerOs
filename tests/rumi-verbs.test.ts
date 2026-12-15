/**
 * WI-162, Part 7: the daily verbs. Each change made at once does what Home's button does, leaves
 * a receipt whose Undo takes it back, refuses in words what the button refuses, and never
 * reaches another owner's record; the cards apply once however often they are pressed; and with
 * "Ask before changing anything" on, a change waits on a card for the owner's press.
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
import { addOwnGoal } from '../src/features/week/service';
import { addDayGoal } from '../src/features/quicklog/goals';
import { cancelStartIn } from '../src/features/execution/service';
import { locked } from '../src/server/lock';
import { ENDPOINT, MODEL } from '../src/features/ai/domain';
import { localInstant } from '../src/lib/time';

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

describe.skipIf(!url)('the daily verbs (WI-162 Part 7, PostgreSQL)', () => {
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
    const id = `verbs-${tag}-${randomUUID()}`;
    return prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'V', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  };
  beforeAll(() => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'a'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
    // The services' own clock ("today", Not done's day, Cancel's minute) is the test's day.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
  });
  afterAll(async () => {
    vi.useRealTimers();
    process.env = saved;
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    user = await make('a');
    other = await make('b');
  });
  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
  });

  /** One question: the model's answers in turn; returns the stored answer and the results. */
  const ask = async (answers: Answer[]) => {
    const r = fakeRouter(answers);
    const sent = await sendMessage(user, { text: 'please' }, now, r.fetcher);
    return {
      id: sent.message.id,
      actions: readActions(sent.message.metadata),
      cards: readRequests(sent.message.metadata),
      results: r.results(),
    };
  };
  /** Read the week first (the "read it first" gate), then make one change. */
  const afterRead = (name: string, args: unknown) => [
    { tools: [{ name: 'get_goals', args: {} }] },
    { tools: [{ name, args }] },
    { content: 'Done.' },
  ];
  const undo = (messageId: string, actionId: string) =>
    undoWrite(user, messageId, actionId, (k, p) => restore(user, k, p));
  const goals = () =>
    prisma.weekGoal.findMany({
      where: { userId: user.id },
      select: { id: true, title: true, completedAt: true, day: true },
    });

  it('adds a goal for a day without a time, and Undo removes it', async () => {
    const one = await ask([
      { tools: [{ name: 'add_goal', args: { title: 'Read 10 pages' } }] },
      { content: 'Added.' },
    ]);
    expect(one.actions[0]).toMatchObject({
      tool: 'add_goal',
      detail: 'Today · Read 10 pages',
    });
    expect(await goals()).toHaveLength(1);
    await undo(one.id, one.actions[0].id);
    expect(await goals()).toHaveLength(0);
  });

  it('marks a goal done, and Undo is Not done on the same day', async () => {
    const g = await addOwnGoal(user, { title: 'Update the CV' }, now);
    const done = await ask(afterRead('finish_goal', { goalId: g.id }));
    expect(done.actions[0]).toMatchObject({
      tool: 'finish_goal',
      label: 'Done',
      detail: 'Update the CV',
    });
    expect((await goals())[0].completedAt).not.toBeNull();
    await undo(done.id, done.actions[0].id);
    expect((await goals())[0].completedAt).toBeNull();
  });

  it('refuses Done on a counted goal, and adds its units on a card that applies once', async () => {
    const g = await addOwnGoal(
      user,
      { title: 'Mock questions', target: 5, targetUnit: 'questions' },
      now,
    );
    const done = await ask(afterRead('finish_goal', { goalId: g.id }));
    expect(done.actions).toEqual([]);
    expect(done.results.at(-1)).toMatchObject({
      done: false,
      error: expect.stringMatching(/add_units/),
    });
    const units = await ask(afterRead('add_units', { goalId: g.id, count: 2 }));
    expect(units.cards[0]).toMatchObject({
      kind: 'add_units',
      summary: ['+2 questions · Mock questions', 'Of 5'],
    });
    // Two presses at once: one applies, the other is refused.
    const both = await Promise.allSettled([
      applyRequest(user, units.id, units.cards[0].id, now),
      applyRequest(user, units.id, units.cards[0].id, now),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await prisma.weekGoalEntry.aggregate({
        where: { weekGoalId: g.id },
        _sum: { count: true },
      }),
    ).toMatchObject({ _sum: { count: 2 } });
  });

  it('logs work with no kind guessed, and Undo removes its time', async () => {
    const logged = await ask([
      {
        tools: [{ name: 'log_work', args: { title: 'arrays', minutes: 30 } }],
      },
      { content: 'Logged.' },
    ]);
    expect(logged.actions[0]).toMatchObject({
      tool: 'log_work',
      detail: '30 min · arrays',
    });
    const block = await prisma.timeBlock.findFirstOrThrow({
      where: { dailyPlan: { userId: user.id }, title: 'arrays' },
      include: { sessions: true },
    });
    expect(block.category).toBe('OTHER');
    expect(block.sessions).toHaveLength(1);
    await undo(logged.id, logged.actions[0].id);
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(0);
    expect(
      (await prisma.timeBlock.findUniqueOrThrow({ where: { id: block.id } }))
        .status,
    ).toBe('CANCELLED');
  });

  it('moves a goal within its week, refuses next week, and Undo puts it back', async () => {
    const g = await addDayGoal(user, { title: 'System design', day }, now);
    const next = await ask(
      afterRead('move_goal', { goalId: g.goalId, day: '2026-11-10' }),
    );
    expect(next.results.at(-1)?.error).toMatch(/within its own week/);
    const moved = await ask(
      afterRead('move_goal', { goalId: g.goalId, day: '2026-11-05' }),
    );
    expect(moved.actions[0]).toMatchObject({
      tool: 'move_goal',
      detail: 'Thu 5 Nov · System design',
    });
    expect((await goals())[0].day?.toISOString().slice(0, 10)).toBe(
      '2026-11-05',
    );
    await undo(moved.id, moved.actions[0].id);
    expect((await goals())[0].day?.toISOString().slice(0, 10)).toBe(day);
  });

  it('starts something new, and Cancel within the minute leaves nothing behind', async () => {
    const started = await ask([
      {
        tools: [{ name: 'start_goal', args: { title: 'DSA', minutes: 25 } }],
      },
      { content: 'Started.' },
    ]);
    const [a] = started.actions;
    expect(a).toMatchObject({ tool: 'start_goal', detail: 'DSA · 25 min' });
    expect(Date.parse(a.until!) - +now).toBe(60_000);
    expect(
      await prisma.actualSession.count({
        where: { userId: user.id, endedAt: null },
      }),
    ).toBe(1);
    await undo(started.id, a.id);
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(0);
    // The goal and the time the Start made are gone with it.
    expect(await goals()).toHaveLength(0);
  });

  it('starts a goal of the week, and refuses Cancel after the minute', async () => {
    const g = await addOwnGoal(user, { title: 'Graphs' }, now);
    const started = await ask(afterRead('start_goal', { goalId: g.id }));
    const [a] = started.actions;
    const session = await prisma.actualSession.findFirstOrThrow({
      where: { userId: user.id, endedAt: null },
    });
    await expect(
      locked(user.id, (tx) =>
        cancelStartIn(
          tx,
          user,
          { sessionId: session.id, made: true },
          new Date(+now + 2 * 60_000),
        ),
      ),
    ).rejects.toThrow(/More than a minute/);
    // Within the minute: the session goes, the goal stays, and its time goes as the Start made it.
    await undo(started.id, a.id);
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(0);
    expect(await goals()).toHaveLength(1);
  });

  it('puts a paused time back as it was on Cancel, and never starts a finished one', async () => {
    const g = await addDayGoal(
      user,
      { title: 'Heaps', day, startLocal: '11:00', durationMinutes: 60 },
      now,
    );
    // Worked on earlier, then paused: In progress with an ended session.
    await prisma.actualSession.create({
      data: {
        userId: user.id,
        taskId: g.blockId!,
        category: 'OTHER',
        startedAt: new Date(+now - 60 * 60_000),
        endedAt: new Date(+now - 30 * 60_000),
      },
    });
    await prisma.timeBlock.update({
      where: { id: g.blockId! },
      data: { status: 'IN_PROGRESS' },
    });
    const started = await ask(afterRead('start_goal', { blockId: g.blockId }));
    expect(started.actions[0].undo.payload).toMatchObject({
      made: false,
      status: 'IN_PROGRESS',
    });
    await undo(started.id, started.actions[0].id);
    const back = await prisma.timeBlock.findUniqueOrThrow({
      where: { id: g.blockId! },
      include: { sessions: true },
    });
    // The earlier session stays; only the one the Start began is gone.
    expect(back.status).toBe('IN_PROGRESS');
    expect(back.sessions).toHaveLength(1);
    // A finished time is never started again from Rumi (Reset is Home's).
    await prisma.timeBlock.update({
      where: { id: g.blockId! },
      data: { status: 'COMPLETED', completedAt: now },
    });
    const done = await ask(afterRead('start_goal', { blockId: g.blockId }));
    expect(done.actions).toEqual([]);
    expect(done.results.at(-1)?.error).toMatch(/Reset this goal/);
  });

  it('keeps a line in "Rumi knows" with Undo, and refuses while it is off', async () => {
    const kept = await ask([
      {
        tools: [{ name: 'remember', args: { text: 'Studies best before 9' } }],
      },
      { content: 'Noted.' },
    ]);
    expect(kept.actions[0]).toMatchObject({
      tool: 'remember',
      detail: 'Studies best before 9',
    });
    expect(await prisma.agentMemory.count({ where: { userId: user.id } })).toBe(
      1,
    );
    await undo(kept.id, kept.actions[0].id);
    expect(await prisma.agentMemory.count({ where: { userId: user.id } })).toBe(
      0,
    );
    await prisma.agentSetting.create({
      data: { userId: user.id, memoryEnabled: false },
    });
    const off = await ask([
      { tools: [{ name: 'remember', args: { text: 'Likes tea' } }] },
      { content: 'Off.' },
    ]);
    expect(off.actions).toEqual([]);
    expect(off.results[0].error).toMatch(/is off/);
  });

  it('adds this week’s goals on one card, once, and one Undo removes them', async () => {
    const week = await ask([
      {
        tools: [
          {
            name: 'add_goals',
            args: {
              goals: [
                { title: 'Arrays' },
                { title: 'Graphs' },
                { title: 'System design', day: '2026-11-05' },
              ],
            },
          },
        ],
      },
      { content: 'Three goals are on the card.' },
    ]);
    const [c] = week.cards;
    expect(c.summary).toEqual([
      '3 goals for this week',
      'Arrays',
      'Graphs',
      'System design · Thu 5 Nov',
    ]);
    expect(await goals()).toHaveLength(0);
    const both = await Promise.allSettled([
      applyRequest(user, week.id, c.id, now),
      applyRequest(user, week.id, c.id, now),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await goals()).toHaveLength(3);
    await undoRequest(user, week.id, c.id, (k, p) => restore(user, k, p));
    expect(await goals()).toHaveLength(0);
    // A week has no limit since WI-178: seven more on one card are all added.
    const many = await ask([
      {
        tools: [
          {
            name: 'add_goals',
            args: {
              goals: Array.from({ length: 7 }, (_, i) => ({ title: `G${i}` })),
            },
          },
        ],
      },
      { content: 'Card.' },
    ]);
    await addOwnGoal(user, { title: 'Already one' }, now);
    await applyRequest(user, many.id, many.cards[0].id, now);
    expect(await goals()).toHaveLength(8);
  });

  it('offers what to start on a card, and starts nothing until it is pressed', async () => {
    const g = await addOwnGoal(user, { title: 'Graphs' }, now);
    const offer = await ask(afterRead('offer_start', { goalId: g.id }));
    expect(offer.cards[0]).toMatchObject({ kind: 'offer_start' });
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(0);
    await applyRequest(user, offer.id, offer.cards[0].id, now);
    expect(
      await prisma.actualSession.count({
        where: { userId: user.id, endedAt: null },
      }),
    ).toBe(1);
  });

  it('with "Ask before changing anything" on, holds a change on a card until the press', async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { rumiAsksFirst: true },
    });
    const held = await ask([
      {
        tools: [{ name: 'add_goal', args: { title: 'System design', day } }],
      },
      { content: 'It is on a card.' },
    ]);
    expect(held.actions).toEqual([]);
    expect(held.cards[0]).toMatchObject({
      kind: 'ask_first',
      args: { tool: 'add_goal' },
      // Merge C's acceptance run, on purpose: the day as the screens write it, not ISO.
      summary: ['Add goal: System design', 'Tue 3 Nov'],
    });
    expect(await goals()).toHaveLength(0);
    await applyRequest(user, held.id, held.cards[0].id, now);
    expect(await goals()).toHaveLength(1);
    // The press leaves the change's own Undo.
    await undoRequest(user, held.id, held.cards[0].id, (k, p) =>
      restore(user, k, p),
    );
    expect(await goals()).toHaveLength(0);
  });

  it('never reaches another owner’s goal, read or not', async () => {
    const theirs = await addOwnGoal(other, { title: 'OTHER-OWNER goal' }, now);
    // Not read in this conversation: refused before anything runs.
    const unseen = await ask([
      { tools: [{ name: 'finish_goal', args: { goalId: theirs.id } }] },
      { content: 'Could not.' },
    ]);
    expect(unseen.results[0].error).toMatch(/Read it first/);
    // Even past the gate, the change is the owner's own or nothing.
    for (const [tool, args] of [
      ['finish_goal', { goalId: theirs.id }],
      ['move_goal', { goalId: theirs.id, day: '2026-11-05' }],
      ['start_goal', { goalId: theirs.id }],
    ] as const) {
      const out = await runWrite(user, tool, args, now, {
        round: 1,
        maxRounds: 6,
        inAnswer: 0,
      });
      expect(out.action, tool).toBeUndefined();
    }
    expect(
      (await prisma.weekGoal.findUniqueOrThrow({ where: { id: theirs.id } }))
        .completedAt,
    ).toBeNull();
  });
});
