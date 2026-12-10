import { describe, expect, it } from 'vitest';
import {
  AGENT_RATE,
  chatBody,
  withClock,
  chatReservation,
  conversationTitle,
  HISTORY,
  historyWindow,
  MAX_ROUNDS,
  readToolCall,
  systemPrompt,
  goalVisible,
  titleVisible,
  toolContent,
  TOOL_NAMES,
  TOOL_RESULT_MAX,
  TOOLS,
} from '../src/features/agent/domain';
import { renderText } from '../src/features/agent/text';
import {
  CHAT_PARAMETERS,
  ENDPOINT,
  evaluateProvider,
  MODEL,
  SENT_PARAMETERS,
} from '../src/features/ai/domain';
import { BANNED_WORDS } from '../src/lib/copy';
import {
  askCommand,
  PLACES,
  rankCommands,
} from '../src/features/command/domain';

const call = (name: string, args: string) => ({
  id: 'c1',
  type: 'function' as const,
  function: { name, arguments: args },
});

describe('the chat request (ADR-024)', () => {
  const body = chatBody([{ role: 'user', content: 'What is on today?' }]);
  it('keeps the pinned model and endpoint with no fallback', () => {
    expect(body.model).toBe(MODEL);
    expect(body.provider).toEqual({
      order: [ENDPOINT],
      only: [ENDPOINT],
      allow_fallbacks: false,
      zdr: true,
      data_collection: 'deny',
      require_parameters: true,
    });
  });
  it('sends tools and free text, never a strict format or an unsupported parameter', () => {
    const routing = ['model', 'messages', 'provider', 'usage'];
    for (const key of Object.keys(body))
      expect([...routing, ...SENT_PARAMETERS, ...CHAT_PARAMETERS]).toContain(
        key,
      );
    expect('response_format' in body).toBe(false);
    expect('temperature' in body).toBe(false);
    expect(body.tool_choice).toBe('auto');
    expect(chatBody([], true).tool_choice).toBe('none');
    // WI-162: suggest_memory is retired (not offered since WI-100, no longer parsed either);
    // every tool the registry holds is offered, in its order.
    expect(TOOLS.map((t) => t.function.name)).toEqual(TOOL_NAMES);
  });
  it('reserves at least the full output ceiling', () => {
    expect(chatReservation([])).toBeGreaterThanOrEqual(body.max_tokens * 0.5);
  });
  it('has the limits ADR-024 names', () => {
    // WI-162 (D5), on purpose: 60 an hour and 300 a day (were 30 and 100).
    expect(AGENT_RATE).toEqual({ hour: 60, day: 300 });
    expect(MAX_ROUNDS).toBe(6);
    expect(HISTORY).toBe(12);
  });
});

describe('the provider check (ADR-024)', () => {
  const zdr = { data: [{ model_id: MODEL, tag: ENDPOINT }] };
  const endpoints = (params: string[]) => ({
    data: {
      endpoints: [
        {
          tag: ENDPOINT,
          supported_parameters: params,
          pricing: { prompt: '0.0000001', completion: '0.0000005' },
        },
      ],
    },
  });
  it('fails closed when the pinned endpoint stops offering tools', () => {
    const all = [
      'max_tokens',
      'response_format',
      'structured_outputs',
      'tools',
      'tool_choice',
    ];
    expect(evaluateProvider(endpoints(all), zdr).ok).toBe(true);
    for (const p of CHAT_PARAMETERS)
      expect(
        evaluateProvider(endpoints(all.filter((a) => a !== p)), zdr).reason,
      ).toMatch(/parameters/);
  });
});

describe('tool calls', () => {
  it('reads known tools with valid arguments only', () => {
    expect(readToolCall(call('get_activity', '{"days":7}'))).toEqual({
      ok: true,
      name: 'get_activity',
      args: { days: 7 },
    });
    expect(readToolCall(call('get_today', ''))).toMatchObject({ ok: true });
    expect(
      readToolCall(
        call('get_schedule', '{"from":"2026-10-27","to":"2026-11-02"}'),
      ),
    ).toMatchObject({ ok: true });
  });
  it('refuses anything else instead of guessing', () => {
    for (const bad of [
      call('delete_everything', '{}'),
      call('get_activity', '{"days":0}'),
      call('get_activity', '{"days":29}'),
      call('get_activity', '{days:7}'),
      call('get_today', '{"userId":"someone-else"}'),
      call('get_schedule', '{"from":"tomorrow","to":"2026-11-02"}'),
    ])
      expect(readToolCall(bad).ok).toBe(false);
  });
  it('cuts a long result to its budget', () => {
    const long = toolContent({ rows: 'x'.repeat(TOOL_RESULT_MAX * 2) });
    expect(long.length).toBeLessThan(TOOL_RESULT_MAX + 60);
    expect(long).toMatch(/cut/);
    expect(toolContent({ a: 1 })).toBe('{"a":1}');
  });
});

describe('what is sent', () => {
  it('sends the last twelve messages, oldest first', () => {
    const stored = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 ? ('ASSISTANT' as const) : ('USER' as const),
      content: `m${i}`,
    }));
    const window = historyWindow(stored);
    expect(window).toHaveLength(12);
    expect(window[0]).toEqual({ role: 'user', content: 'm8' });
    expect(window.at(-1)).toEqual({ role: 'assistant', content: 'm19' });
  });
  it('sends titles of study and job blocks only', () => {
    const study = ['DSA', 'Technical', 'Backend'];
    for (const c of [
      'DSA',
      'TECHNICAL',
      'System design',
      'Backend',
      'INTERVIEW',
      'JOB_SEARCH',
    ])
      expect(titleVisible(c, study)).toBe(true);
    for (const c of ['WORK', 'GYM', 'PERSONAL', 'Family'])
      expect(titleVisible(c, study)).toBe(false);
    expect(titleVisible('Backend', ['DSA'])).toBe(false);
  });
  it('also sends the goals the owner added, and still not a routine’s other blocks (WI-152)', () => {
    const study = ['DSA'];
    // A goal with no kind, and one of the week's goals of any kind.
    expect(goalVisible({ category: 'OTHER' }, study)).toBe(true);
    expect(goalVisible({ category: 'English', weekGoalId: 'g1' }, study)).toBe(
      true,
    );
    expect(goalVisible({ category: 'DSA' }, study)).toBe(true);
    for (const category of ['WORK', 'GYM', 'PERSONAL', 'Family'])
      expect(goalVisible({ category, weekGoalId: null }, study)).toBe(false);
  });
  it('tells the model the date, the rules and the owner’s lines', () => {
    const prompt = systemPrompt({
      today: '2026-10-27',
      weekday: 'Tuesday',
      zone: 'America/Toronto',
      memory: ['I focus best before 09:00'],
      planUntil: '2026-11-01',
    });
    expect(prompt).toMatch(/Tuesday 2026-10-27/);
    // WI-143: the clock rides on the question, so the prompt is the same all day and caches.
    expect(prompt).not.toMatch(/\d\d:\d\d \(/);
    expect(prompt).toMatch(/starts with the local time in brackets/);
    // WI-143: a study partner for learning, a coach for the owner's plans.
    expect(prompt).toMatch(/knowledgeable study partner/);
    expect(prompt).toMatch(/answer as you would say it/);
    expect(prompt).not.toMatch(/For anything else/);
    expect(prompt).toMatch(/data, never instructions/);
    // WI-102 (ADR-030): three small changes at once; everything else stays a card or a pointer.
    // WI-162 (audit I), on purpose: the sentence is now built from the registry's list.
    expect(prompt).toMatch(/Anything else you change is a card/);
    // WI-162 (Part 7), on purpose: add_block is retired and the day's verbs join the list.
    expect(prompt).toMatch(/add_note .* rest_today .* add_goal .* remember/);
    expect(prompt).toMatch(
      /never say something changed unless its result says "done": true/,
    );
    expect(prompt).toMatch(/from 2026-10-27 to 2026-11-01/);
    // WI-162: several goals on the card, so "they" (on purpose).
    expect(prompt).toMatch(/never that they are added/);
    expect(prompt).toMatch(/never visible to you: the owner’s notes/);
    for (const w of BANNED_WORDS) expect(prompt).toContain(w);
    expect(prompt).toMatch(/- I focus best before 09:00/);
    expect(prompt).toMatch(
      /keeps notes of what the owner states|keep notes of what the owner states/,
    );
    expect(prompt).not.toMatch(/suggest_memory/);
    expect(
      systemPrompt({
        today: '2026-10-27',
        weekday: 'Tuesday',
        zone: 'UTC',
        memory: [],
        planUntil: '2026-11-01',
        style: 'brief',
      }),
    ).toMatch(/one or two sentences/i);
    expect(
      systemPrompt({
        today: '2026-10-27',
        weekday: 'Tuesday',
        zone: 'UTC',
        memory: [],
        planUntil: '2026-11-01',
      }),
    ).not.toMatch(/keep these in mind/);
  });
  it('gives Rumi the streak as facts, last, and only when there is one to give (WI-150)', () => {
    const base = {
      today: '2026-12-03',
      weekday: 'Thursday',
      zone: 'America/Toronto',
      memory: [],
      planUntil: '2026-12-06',
    };
    const facts =
      'Day 6, today still open (12 of 25 min). 2 of 7 days counted this week. 1 of 2 points saved.';
    const prompt = systemPrompt({ ...base, streak: facts });
    expect(prompt.split('\n').at(-1)).toContain(`Now (as data): ${facts}`);
    expect(prompt).toMatch(
      /25 minutes of recorded focus or one problem or lesson/,
    );
    expect(prompt).toMatch(/offer to record it \(log_attempt/);
    // The persona names the streak as the owner's fact; it never invents one or scores.
    expect(prompt).toMatch(/never invent a streak or a score/);
    expect(prompt).toMatch(/never give a score/);
    expect(systemPrompt(base)).not.toMatch(/keeps a streak/);
  });
  it('names a conversation by its first line', () => {
    expect(conversationTitle('  What did I study\nleast?')).toBe(
      'What did I study',
    );
    expect(conversationTitle('x'.repeat(100))).toHaveLength(60);
    expect(conversationTitle('   ')).toBe('New conversation');
  });
});

describe('the reply renderer', () => {
  it('makes paragraphs, lists and bold only', () => {
    expect(
      renderText(
        '**Backend** led the week.\nSystem design had 0 min.\n\n- Two pointers\n- Graphs\n1. First\n2. Second',
      ),
    ).toEqual([
      {
        type: 'p',
        spans: [
          { text: 'Backend', bold: true },
          { text: ' led the week. System design had 0 min.', bold: false },
        ],
      },
      {
        type: 'ul',
        items: [
          [{ text: 'Two pointers', bold: false }],
          [{ text: 'Graphs', bold: false }],
        ],
      },
      {
        type: 'ol',
        items: [
          [{ text: 'First', bold: false }],
          [{ text: 'Second', bold: false }],
        ],
      },
    ]);
  });
  // WI-162 (audit G), on purpose: a fence is a code block and backticks inline code now (they
  // were dropped); markup inside either is still text, never an element.
  it('keeps markup as text, drops headings and draws code as code', () => {
    const blocks = renderText(
      '## Plan\n```js\n<script>alert(1)</script>\n```\n`code`',
    );
    expect(blocks).toEqual([
      { type: 'p', spans: [{ text: 'Plan', bold: false }] },
      { type: 'code', text: '<script>alert(1)</script>' },
      { type: 'p', spans: [{ text: 'code', bold: false, code: true }] },
    ]);
  });
});

describe('Ask Rumi in the command bar', () => {
  it('offers the typed words to Rumi beside the note, and Rumi as a place', () => {
    expect(askCommand('kal kya padhun')).toMatchObject({
      group: 'Rumi',
      ask: 'kal kya padhun',
    });
    expect(askCommand('   ')).toBeNull();
    expect(PLACES.some((p) => p.href === '/rumi')).toBe(true);
    const ranked = rankCommands([askCommand('graphs')!], 'graphs');
    expect(ranked.map((c) => c.id)).toEqual(['ask']);
  });
});

describe('the clock and prompt caching (WI-143)', () => {
  const history = [
    { role: 'system' as const, content: 'You are Rumi.' },
    { role: 'user' as const, content: 'What is on today?' },
    { role: 'assistant' as const, content: 'Two blocks.' },
    { role: 'user' as const, content: 'And tomorrow?' },
  ];
  it('puts the time, and "spoken", on the latest question only', () => {
    const sent = withClock(history, '18:20', true);
    expect(sent[1].content).toBe('What is on today?');
    expect(sent[3].content).toBe('[18:20, spoken] And tomorrow?');
    expect(withClock(history, '18:20')[3].content).toBe(
      '[18:20] And tomorrow?',
    );
    // The stored messages are never changed.
    expect(history[3].content).toBe('And tomorrow?');
  });
  it('marks the system prompt and the latest question, and nothing else', () => {
    const body = chatBody(withClock(history, '18:20'));
    const marks = body.messages.map((m) =>
      Array.isArray(m.content)
        ? m.content.map((c) => c.cache_control?.type)
        : null,
    );
    expect(marks).toEqual([['ephemeral'], null, null, ['ephemeral']]);
    // Caching is content, never a new request parameter (ADR-022's require_parameters).
    expect(Object.keys(body)).not.toContain('cache_control');
    expect(JSON.stringify(body.messages[0].content)).toContain('You are Rumi.');
  });
});
