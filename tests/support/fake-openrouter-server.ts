/**
 * Local HTTP stand-in for OpenRouter (WI-031), for browser checks only. The app accepts the
 * OPENROUTER_API_URL override only for loopback URLs.
 *
 *   pnpm openrouter:fake   (PORT, default 4466)
 *
 * It serves the two public lists the provider check reads and answers chat completions with
 * a fixed, generic five-rung ladder about the topic it was sent, or a Listen script built from
 * the passages it was sent. An Ask Rumi request (one with tools, WI-040) gets a tool call
 * picked from the question's words, then a short answer that names what the tools returned.
 * It prints request counts
 * only, never what was sent. FAKE_OPENROUTER_MODE=invalid answers with a broken ladder;
 * FAKE_OPENROUTER_MODE=no-zdr leaves the pinned endpoint off the ZDR list.
 */
import { createServer, type IncomingMessage } from 'node:http';
import { ENDPOINT, MODEL } from '../../src/features/ai/domain';

const port = Number(process.env.PORT ?? 4466);
const mode = process.env.FAKE_OPENROUTER_MODE ?? 'ok';
let chats = 0;

async function read(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}
const endpoint = {
  tag: ENDPOINT,
  provider_name: 'Google',
  supported_parameters: [
    'max_tokens',
    'response_format',
    'structured_outputs',
    'tools',
    'tool_choice',
  ],
  pricing: { prompt: '0.0000001', completion: '0.0000005' },
};
function ladder(topic: string) {
  const t = topic || 'this topic';
  const rungs = [
    [
      'Starting point',
      `Explain ${t} as you would to an interviewer in two minutes.`,
    ],
    ['Scale', `What changes in ${t} when traffic grows tenfold?`],
    ['Failure', `A dependency of ${t} goes down. What do you do?`],
    ['New requirement', `Add a per-customer limit to ${t}. What moves?`],
    ['Trade-off', `Where would you trade accuracy for speed in ${t}?`],
  ];
  return {
    rungs: rungs.map(([change, question]) => ({
      question,
      change,
      points: [
        'States the goal and the constraint first',
        'Names one concrete mechanism and its cost',
        'Says how to test or observe it',
      ],
    })),
  };
}

/**
 * A Listen script (WI-037) from the passages it was sent: one line per passage, taken from
 * the passage itself so the cross-check keeps it, and one unsupported line it must drop.
 */
function listenScript(content: string) {
  let passages: { id: string; text: string }[] = [];
  try {
    passages = JSON.parse(content).passages ?? [];
  } catch {
    passages = [];
  }
  const lines = passages.slice(0, 8).map((p) => ({
    text: p.text.split(/(?<=[.!?])\s/)[0].slice(0, 300),
    sources: [p.id],
  }));
  lines.push({
    text: 'Quantum annealing guarantees zero downtime for every rollout.',
    sources: [passages[0]?.id ?? 'P1'],
  });
  return { lines };
}

type ChatIn = {
  role: string;
  content: string | null;
  tool_call_id?: string;
};
/** The tool a question asks for, by its words, as the model would choose it. */
function pickTool(question: string, system: string) {
  const q = question.toLowerCase();
  const today = /Today is \w+ (\d{4}-\d{2}-\d{2})/.exec(system)?.[1];
  const last = /from \d{4}-\d{2}-\d{2} to (\d{4}-\d{2}-\d{2})/.exec(
    system,
  )?.[1];
  // WI-162 (Part 10.2): the acceptance run's eighteen sentences, by their words.
  const tomorrow = today
    ? new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10)
    : undefined;
  const hinglishGoal =
    /(kal )?(?:subah (\d{1,2}) baje ka )?goal add karo:\s*(.+)/.exec(q);
  if (hinglishGoal)
    return [
      'add_goal',
      {
        title: hinglishGoal[3].trim(),
        ...(hinglishGoal[1] && tomorrow ? { day: tomorrow } : {}),
        ...(hinglishGoal[2]
          ? { start: `${hinglishGoal[2].padStart(2, '0')}:00` }
          : {}),
      },
    ] as const;
  // The question reaches the model with its clock ("[15:54] …"); the title leaves it out.
  const later =
    /(?:\[\d{2}:\d{2}\]\s*)?(.+?) wala goal kal ke liye add karo/.exec(q);
  if (later && tomorrow)
    return ['add_goal', { title: later[1].trim(), day: tomorrow }] as const;
  const baad = /(\d+) minute baad yaad dilana ki (.+)/.exec(q);
  if (baad)
    return [
      'set_reminder',
      { words: baad[2].trim(), minutes: Number(baad[1]) },
    ] as const;
  const roz = /roz subah (\d{1,2}) baje (.+?) ka routine/.exec(q);
  const morning =
    /routine every morning at (\d{1,2})(?::(\d{2}))? for (.+)/.exec(q);
  if (roz || morning)
    return [
      'add_routine',
      {
        title: (roz ? roz[2] : morning![3]).trim(),
        days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
        start: `${(roz ? roz[1] : morning![1]).padStart(2, '0')}:${morning?.[2] ?? '00'}`,
        minutes: 60,
      },
    ] as const;
  const jobs = /add (\w+), (.+?), to my jobs/.exec(q);
  if (jobs)
    return [
      'add_application',
      {
        company: jobs[1][0].toUpperCase() + jobs[1].slice(1),
        role: jobs[2].trim(),
      },
    ] as const;
  // WI-162 (Part 8): a one-off reminder and a routine, by their words.
  const reminder = /remind me in (\d+) min(?:ute)?s?:?\s*(?:to\s+)?(.+)/.exec(
    q,
  );
  if (reminder)
    return [
      'set_reminder',
      { words: reminder[2].trim(), minutes: Number(reminder[1]) },
    ] as const;
  const routine =
    /routine every (day|weekday)s? at (\d{1,2})(?::(\d{2}))?:?\s*(?:for\s+)?(.+)/.exec(
      q,
    );
  if (routine)
    return [
      'add_routine',
      {
        title: routine[4].trim(),
        days:
          routine[1] === 'day'
            ? ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
            : ['mon', 'tue', 'wed', 'thu', 'fri'],
        start: `${routine[2].padStart(2, '0')}:${routine[3] ?? '00'}`,
        minutes: 60,
      },
    ] as const;
  // WI-162 (Part 7): the day's verbs, by their words.
  const titled = /add a goal:\s*(.+)/.exec(q);
  if (titled) return ['add_goal', { title: titled[1].trim() }] as const;
  const logged = /log (\d+) min(?:ute)?s? (?:of )?(.+)/.exec(q);
  if (logged)
    return [
      'log_work',
      { title: logged[2].trim(), minutes: Number(logged[1]) },
    ] as const;
  const started = /start (\d+) min(?:ute)?s? (?:of )?(.+)/.exec(q);
  if (started)
    return [
      'start_goal',
      { title: started[2].trim(), minutes: Number(started[1]) },
    ] as const;
  const kept = /remember that (.+)|yaad rakhna ki (.+)/.exec(q);
  if (kept) return ['remember', { text: (kept[1] ?? kept[2]).trim() }] as const;
  const week =
    /this week'?s goals:\s*(.+)|is hafte ke[^:]*goal[^:]*:\s*(.+)/.exec(q);
  if (week)
    return [
      'add_goals',
      {
        goals: (week[1] ?? week[2])
          .split(/,| and /)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 7)
          .map((title) => ({ title })),
      },
    ] as const;
  if (
    /what should i do (right )?now|mark .+ done|\+\d+ on|move my next goal|start a \d+ minute session/.test(
      q,
    )
  )
    return ['get_goals', {}] as const;
  // WI-118: "I applied to Litware as a platform engineer" adds an application (at once since
  // WI-162).
  if (/applied to|add (an )?application/.test(q))
    return [
      'add_application',
      { company: 'Litware', role: 'Platform engineer' },
    ] as const;
  if (/plan|kal|tomorrow/.test(q) && today) {
    const next = new Date(`${today}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const tomorrow = next.toISOString().slice(0, 10);
    const day = last && tomorrow > last ? today : tomorrow;
    return [
      'propose_blocks',
      {
        day,
        blocks: [
          {
            title: 'Graphs: BFS practice',
            kind: 'DSA',
            start: '06:30',
            end: '08:00',
            reason: 'Your recorded study is strongest early',
          },
          {
            title: 'System design: caching',
            kind: 'Technical',
            start: '20:00',
            end: '21:00',
            reason: 'Technical: 0 min in the last 7 days',
          },
        ],
      },
    ] as const;
  }
  // WI-103: "move …" reads today first; the move card follows once the read is back.
  if (/\bmove\b|shift/.test(q)) return ['get_today', {}] as const;
  // WI-102: "note …" or "yaad rakh …" becomes a note in the owner's words.
  if (/note|yaad rakh/.test(q))
    return [
      'add_note',
      {
        body: (q.match(/(?:note|yaad rakh)\s*:?\s*(.+)/)?.[1] ?? q).slice(
          0,
          200,
        ),
      },
    ] as const;
  // WI-162 (Part 6): the week is read as Home and Progress show it.
  if (/this week|is hafte|my goals/.test(q)) return ['get_goals', {}] as const;
  if (/today|aaj|now|start/.test(q)) return ['get_today', {}] as const;
  if (/roadmap|revision|revise/.test(q)) return ['get_roadmaps', {}] as const;
  if (/job|interview|prep|company/.test(q)) return ['get_jobs', {}] as const;
  if (/practice|problem|dsa/.test(q)) return ['get_practice', {}] as const;
  return ['get_activity', { days: 7 }] as const;
}
/** Rumi's notes (WI-100): one line when the owner states a habit or a rest day, else none. */
function memoriesFrom(content: string) {
  let texts: string[] = [];
  try {
    texts = (JSON.parse(content).ownerMessages ?? []) as string[];
  } catch {
    texts = [];
  }
  const last = (texts.at(-1) ?? '').toLowerCase();
  if (/rest day/.test(last))
    return {
      memories: [
        { kind: 'HABIT', text: 'Rest day is Saturday', expiresInDays: null },
      ],
    };
  if (/usually|prefer|best/.test(last))
    return {
      memories: [
        {
          kind: 'PREFERENCE',
          text: 'Studies best before 09:00',
          expiresInDays: null,
        },
      ],
    };
  return { memories: [] };
}
/** Rumi's line (WI-101): one plain sentence per part, with no number the checks could reject. */
function lineFrom(content: string) {
  let part = 'morning';
  try {
    part = JSON.parse(content).part ?? 'morning';
  } catch {
    part = 'morning';
  }
  // WI-110: the week's summary, two sentences without a number.
  if (part === 'week')
    return {
      line: 'A steady week with study on most evenings. Next week, keep the same evening start.',
    };
  return {
    line:
      part === 'midday'
        ? 'A study block is still ahead this afternoon; the first ten minutes are the whole start.'
        : part === 'evening'
          ? 'Today is recorded as it was; tomorrow starts with the first block on your plan.'
          : 'Your plan for today is set; begin with the first block when you are ready.',
  };
}
/** Ask Rumi: a tool call first; once a tool answered, a short reply naming its fields. */
function agentAnswer(messages: ChatIn[], final: boolean) {
  const lastUser = messages.map((m) => m.role).lastIndexOf('user');
  const results = messages.slice(lastUser + 1).filter((m) => m.role === 'tool');
  // WI-162: answers that end badly, on request, for the browser checks of Part 3.1.
  const asked = (messages[lastUser]?.content ?? '').toLowerCase();
  if (/force a cut/.test(asked))
    return {
      message: {
        content:
          'Consistent hashing places servers and keys on one ring. A key belongs to the next server clockwise, so adding a server moves only the keys between it and the one before. Hot ke',
      },
      finish_reason: 'length',
    };
  // WI-162 (Part 7): a goal without a title is asked about, never invented.
  if (/add a goal/.test(asked) && !/add a goal:/.test(asked) && !final)
    return {
      message: {
        content: 'What is the goal? Tell me what it is and I will add it.',
      },
      finish_reason: 'stop',
    };
  // WI-162 (Part 10.2): a study question answered from knowledge, with no read, so the saved
  // answer path can be seen on the dev server.
  if (/with a small code example/.test(asked) && !final)
    return {
      message: {
        content:
          'Binary search halves the range each step:\n\n```python\ndef find(xs, x):\n    lo, hi = 0, len(xs) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if xs[mid] == x:\n            return mid\n        lo, hi = (mid + 1, hi) if xs[mid] < x else (lo, mid - 1)\n    return -1\n```',
      },
      finish_reason: 'stop',
    };
  if (/force an empty answer/.test(asked))
    return { message: { content: '' }, finish_reason: 'stop' };
  // WI-162 (Part 4): an answer with code, a link and an ISO day, for the renderer's check.
  if (/show me code/.test(asked))
    return {
      message: {
        content:
          'Revise it on 2026-11-17. A **two-pointer** scan, see https://example.com/two-pointers:\n\n```python\ndef pair(nums, target):\n    i, j = 0, len(nums) - 1\n    while i < j:\n        s = nums[i] + nums[j]\n        if s == target:\n            return i, j\n        i, j = (i + 1, j) if s < target else (i, j - 1)\n```\n\nCall `pair([1, 2, 4], 6)`.',
      },
      finish_reason: 'stop',
    };
  // WI-103: after reading today, a move card for the first block with an id, to tomorrow
  // morning (on a Sunday, late tonight, as the plan stops at Sunday).
  const question = (messages[lastUser]?.content ?? '').toLowerCase();
  if (results.length === 1 && !final && /\bmove\b|shift/.test(question)) {
    let first: string | undefined;
    try {
      const blocks = JSON.parse(results[0].content ?? '{}').goals as {
        id?: string;
        title?: string;
      }[];
      // The block the question names by its first word, else the first one with an id.
      first = (
        blocks.find(
          (b) =>
            b.id &&
            b.title &&
            question.includes(b.title.split(/[:\s]/)[0].toLowerCase()),
        ) ?? blocks.find((b) => b.id)
      )?.id;
    } catch {
      first = undefined;
    }
    const system = messages[0]?.content ?? '';
    const today = /Today is \w+ (\d{4}-\d{2}-\d{2})/.exec(system)?.[1];
    if (first && today) {
      const sunday = /Today is Sunday/.test(system);
      const next = new Date(`${today}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const args = sunday
        ? { blockId: first, day: today, start: '23:40', end: '23:55' }
        : {
            blockId: first,
            day: next.toISOString().slice(0, 10),
            start: '06:00',
            end: '06:30',
          };
      return {
        message: {
          content: null,
          tool_calls: [
            {
              id: `call_${chats}`,
              type: 'function',
              function: { name: 'move_block', arguments: JSON.stringify(args) },
            },
          ],
        },
        finish_reason: 'tool_calls',
      };
    }
  }
  // WI-162 (Part 7): after get_goals, the verb the question asked for, on the goal it read.
  if (
    results.length === 1 &&
    !final &&
    /what should i do (right )?now|mark .+ done|\+\d+ on|move my next goal|start a \d+ minute session/.test(
      question,
    )
  ) {
    type Goal = {
      goalId: string;
      title: string;
      kind: string;
      done: boolean;
      progress?: string;
    };
    let read: {
      week?: { goals?: Goal[] };
      now?: { on?: { blockId: string }; next?: { blockId: string } } | null;
    } = {};
    try {
      read = JSON.parse(results[0].content ?? '{}');
    } catch {
      read = {};
    }
    const goals = read.week?.goals ?? [];
    const named = (list: Goal[]) =>
      list.find((g) =>
        question.includes(g.title.split(/\s/)[0].toLowerCase()),
      ) ?? list[0];
    let call: [string, Record<string, unknown>] | null = null;
    const nextDay = (name: string) => {
      const system = messages[0]?.content ?? '';
      const today = /Today is \w+ (\d{4}-\d{2}-\d{2})/.exec(system)?.[1];
      if (!today) return null;
      const want = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ].indexOf(name);
      for (let i = 1; i < 7; i++) {
        const d = new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000);
        if (d.getUTCDay() === want) return d.toISOString().slice(0, 10);
      }
      return null;
    };
    const moveTo = /move my next goal to (\w+)/.exec(question);
    if (moveTo) {
      const open = goals.find((g) => !g.done && g.kind === 'own');
      const to = nextDay(moveTo[1]);
      call =
        open && to ? ['move_goal', { goalId: open.goalId, day: to }] : null;
    } else if (/start a (\d+) minute session/.test(question)) {
      const at = read.now?.on ?? read.now?.next;
      const n = Number(/start a (\d+) minute session/.exec(question)![1]);
      call = at ? ['start_goal', { blockId: at.blockId, minutes: n }] : null;
    } else if (/what should i do (right )?now/.test(question)) {
      const at = read.now?.on ?? read.now?.next;
      const open = goals.find((g) => !g.done);
      call = at
        ? ['offer_start', { blockId: at.blockId }]
        : open
          ? ['offer_start', { goalId: open.goalId }]
          : null;
    } else if (/\+(\d+) on/.test(question)) {
      const counted = named(goals.filter((g) => !g.done && g.progress));
      const n = Number(/\+(\d+) on/.exec(question)![1]);
      call = counted
        ? ['add_units', { goalId: counted.goalId, count: n }]
        : null;
    } else {
      const own = named(
        goals.filter((g) => !g.done && g.kind === 'own' && !g.progress),
      );
      call = own ? ['finish_goal', { goalId: own.goalId }] : null;
    }
    if (call)
      return {
        message: {
          content: null,
          tool_calls: [
            {
              id: `call_${chats}`,
              type: 'function',
              function: { name: call[0], arguments: JSON.stringify(call[1]) },
            },
          ],
        },
        finish_reason: 'tool_calls',
      };
  }
  if (!results.length && !final) {
    const [name, args] = pickTool(
      messages[lastUser]?.content ?? '',
      messages[0]?.content ?? '',
    );
    return {
      message: {
        content: null,
        tool_calls: [
          {
            id: `call_${chats}`,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      },
      finish_reason: 'tool_calls',
    };
  }
  let keys: string[] = [];
  try {
    keys = Object.keys(JSON.parse(results[0]?.content ?? '{}'));
  } catch {
    keys = [];
  }
  return {
    message: {
      content: [
        `**From your records:** I read ${keys.slice(0, 4).join(', ') || 'nothing useful'}.`,
        '',
        '- This is the local stand-in, so the numbers are not read out.',
        '- Ask about today, your roadmap, practice or jobs to try another tool.',
      ].join('\n'),
    },
    finish_reason: 'stop',
  };
}

/** A prep doc (WI-042) from what it was sent: every point cites the first sources. */
function prepDoc(content: string) {
  let input: {
    sources?: { id: string }[];
    roadmap?: { id: string }[];
    problems?: { id: string }[];
  } = {};
  try {
    input = JSON.parse(content);
  } catch {
    input = {};
  }
  const s = (input.sources ?? []).map((x) => x.id);
  const r = (input.roadmap ?? []).map((x) => x.id);
  const p = (input.problems ?? []).map((x) => x.id);
  return {
    process: [
      {
        text: 'A recruiter screen, then a coding round, then a system design round.',
        sources: s.slice(0, 2),
      },
      {
        text: 'Expect about four weeks from first call to decision.',
        sources: ['S99'],
      },
    ],
    rounds: [
      {
        name: 'Coding',
        tests: ['Arrays and graphs', 'Talking through trade-offs'],
        sources: s.slice(1, 2),
      },
      {
        name: 'System design',
        tests: ['Caching and queues', 'Scaling reads'],
        sources: s.slice(0, 1),
      },
    ],
    topics: [
      {
        name: 'Graphs',
        why: 'Coding rounds often use BFS and DFS.',
        sources: s.slice(0, 1),
        links: [...r.slice(0, 1), ...p.slice(0, 1), 'R999'],
      },
      {
        name: 'Caching',
        why: 'System design asks about read-heavy services.',
        sources: s.slice(1, 3),
        links: r.slice(1, 2),
      },
    ],
    plan: [1, 2, 3, 4, 5, 6, 7].map((day) => ({
      day,
      focus: day % 2 ? 'Graphs practice' : 'System design: caching',
      links: day % 2 ? p.slice(0, 1) : r.slice(1, 2),
    })),
    questions: [
      'How is the team’s on-call shared?',
      'What does a strong first year look like?',
    ],
    // WI-105: what the round asks, and the study order.
    asks: [
      { text: 'Graph traversal under time pressure.', sources: s.slice(0, 1) },
    ],
    order: [
      {
        name: 'Graphs',
        why: 'Asked in the coding round.',
        sources: s.slice(0, 1),
        links: p.slice(0, 1),
      },
      {
        name: 'Caching',
        why: 'The design round leans on it.',
        sources: s.slice(1, 2),
        links: r.slice(0, 1),
      },
    ],
  };
}
/** An invite (WI-105): one coding round on a fixed future day, and graphs as its topic. */
function inviteFrom() {
  const d = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  return {
    rounds: [
      {
        type: 'CODING',
        date: d,
        start: '10:00',
        minutes: 60,
        aiPolicy: 'NOT_ALLOWED',
      },
    ],
    topics: ['graphs'],
  };
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  const json = (status: number, data: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  if (req.method === 'GET' && url.pathname === '/api/v1/endpoints/zdr')
    return json(200, {
      data: mode === 'no-zdr' ? [] : [{ model_id: MODEL, tag: ENDPOINT }],
    });
  if (
    req.method === 'GET' &&
    url.pathname === `/api/v1/models/${MODEL}/endpoints`
  )
    return json(200, { data: { id: MODEL, endpoints: [endpoint] } });
  if (req.method === 'POST' && url.pathname === '/api/v1/chat/completions') {
    chats++;
    const body = JSON.parse(await read(req)) as {
      messages: { role: string; content: string }[];
      response_format?: { json_schema?: { name?: string } };
      tools?: unknown[];
      tool_choice?: string;
    };
    // WI-143: a message cached by Rumi arrives as content blocks; read it as its text.
    body.messages = body.messages.map((m) => ({
      ...m,
      content: Array.isArray(m.content)
        ? (m.content as { text?: string }[]).map((p) => p.text ?? '').join('')
        : m.content,
    }));
    const plugins = (body as { plugins?: { id: string }[] }).plugins;
    if (plugins?.some((p) => p.id === 'web')) {
      // A search (WI-042): a short summary citing three generic pages, one on the company's site.
      console.info(`[fake-openrouter] chat ${chats}`);
      await new Promise((r) => setTimeout(r, 300));
      const query = body.messages[1]?.content ?? '';
      const company = query.split(' ')[0]?.toLowerCase() || 'company';
      const n = chats;
      return json(200, {
        provider: 'Google',
        usage: { prompt_tokens: 1200, completion_tokens: 180, cost: 0.0072 },
        choices: [
          {
            message: {
              content: `- The loop has a recruiter screen, a coding round and a system design round.\n- Interviewers look for clear trade-offs.`,
              annotations: [
                `https://${company}.jobs/interview-process-${n % 3}`,
                `https://interview-guides.example.org/${company}-${n}`,
                `https://engineering-blog.example.com/loops-${n % 2}`,
              ].map((url, i) => ({
                type: 'url_citation',
                url_citation: {
                  url,
                  title: `Result ${i + 1} for ${query.slice(0, 40)}`,
                },
              })),
            },
            finish_reason: 'stop',
          },
        ],
      });
    }
    // WI-107: the week draft, two days of next week in the evening.
    if (
      body.tools &&
      /Draft the owner's study goals for next week/.test(
        body.messages[0]?.content ?? '',
      )
    ) {
      let days: string[] = [];
      try {
        days = (
          JSON.parse(body.messages[1]?.content ?? '{}').days as {
            day: string;
          }[]
        ).map((d) => d.day);
      } catch {
        days = [];
      }
      const call = (day: string, title: string, i: number) => ({
        id: `call_draft_${i}`,
        type: 'function',
        function: {
          name: 'propose_blocks',
          arguments: JSON.stringify({
            day,
            blocks: [
              {
                title,
                kind: 'DSA',
                start: '21:00',
                end: '21:45',
                reason: 'Weekly mix: DSA problems',
              },
            ],
          }),
        },
      });
      return json(200, {
        provider: 'Google',
        usage: { prompt_tokens: 2500, completion_tokens: 300, cost: 0.0004 },
        choices: [
          {
            message: {
              content: 'A steady week: short DSA goals in the evening.',
              tool_calls: [
                call(days[0], 'Graphs: BFS', 0),
                call(days[2], 'Heaps: top k', 1),
              ],
            },
            finish_reason: 'tool_calls',
          },
        ],
      });
    }
    if (body.tools) {
      console.info(`[fake-openrouter] chat ${chats}`);
      await new Promise((r) => setTimeout(r, 400));
      const answer = {
        provider: 'Google',
        usage: { prompt_tokens: 900, completion_tokens: 120, cost: 0.00015 },
        choices: [agentAnswer(body.messages, body.tool_choice === 'none')],
      };
      if (!(body as { stream?: boolean }).stream) return json(200, answer);
      // WI-119: the same answer as server-sent events, a few words at a time.
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (chunk: unknown) =>
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      res.write(': OPENROUTER PROCESSING\n\n');
      const choice = answer.choices[0] as {
        message: { content?: string | null; tool_calls?: unknown[] };
        finish_reason?: string;
      };
      const words = (choice.message.content ?? '').split(/(?<= )/);
      for (const w of words) {
        send({ provider: 'Google', choices: [{ delta: { content: w } }] });
        await new Promise((r) => setTimeout(r, 15));
      }
      for (const [index, call] of (choice.message.tool_calls ?? []).entries())
        send({
          provider: 'Google',
          choices: [
            { delta: { tool_calls: [{ index, ...(call as object) }] } },
          ],
        });
      send({
        provider: 'Google',
        usage: answer.usage,
        choices: [{ delta: {}, finish_reason: choice.finish_reason ?? 'stop' }],
      });
      res.write('data: [DONE]\n\n');
      return res.end();
    }
    // WI-108: feedback on a mock interview answer, one paragraph, never a score.
    if (/running a mock interview/.test(body.messages[0]?.content ?? '')) {
      return json(200, {
        provider: 'Google',
        usage: { prompt_tokens: 1200, completion_tokens: 120, cost: 0.0002 },
        choices: [
          {
            message: {
              content:
                'You named the right pattern and kept it short. Say the time and space cost out loud, and how you would test it. A likely follow-up: what changes if the input does not fit in memory?',
            },
            finish_reason: 'stop',
          },
        ],
      });
    }
    const format = body.response_format?.json_schema?.name;
    let topic = '';
    try {
      topic = JSON.parse(body.messages[1]?.content ?? '{}').topic ?? '';
    } catch {
      topic = '';
    }
    console.info(`[fake-openrouter] chat ${chats}`);
    await new Promise((r) => setTimeout(r, 600));
    return json(200, {
      provider: 'Google',
      usage: { prompt_tokens: 420, completion_tokens: 610, cost: 0.000347 },
      choices: [
        {
          message: {
            content:
              mode === 'invalid'
                ? '{"rungs":[]}'
                : JSON.stringify(
                    format === 'listen'
                      ? listenScript(body.messages[1]?.content ?? '{}')
                      : format === 'prep_doc'
                        ? prepDoc(body.messages[1]?.content ?? '{}')
                        : format === 'memories'
                          ? memoriesFrom(body.messages[1]?.content ?? '{}')
                          : format === 'line'
                            ? lineFrom(body.messages[1]?.content ?? '{}')
                            : format === 'invite'
                              ? inviteFrom()
                              : ladder(topic),
                  ),
          },
        },
      ],
    });
  }
  json(404, { error: 'not found' });
}).listen(port, '127.0.0.1', () =>
  console.info(
    `[fake-openrouter] listening on http://127.0.0.1:${port}/api/v1`,
  ),
);
