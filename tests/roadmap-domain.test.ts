import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCENARIOS,
  continueTarget,
  daysUntil,
  doneMessage,
  goalLine,
  nextItem,
  nextStatus,
  parseBulkLines,
  parseReferenceLines,
  parseScenarioLines,
  referenceLines,
  renderPrompt,
  revisionQueue,
  revisionState,
  roadmapProgress,
  scenarioLines,
  sectionSummary,
  targetLabel,
} from '../src/features/roadmap/domain';
import {
  itemLadder,
  itemLadderStart,
  itemStateText,
} from '../src/features/roadmap/ladder';

describe('parseBulkLines', () => {
  it('turns an outline into items and marks questions', () => {
    expect(
      parseBulkLines(
        '- Consistent hashing\n* ? Design a URL shortener\n\n1. CAP theorem\n2) How does a load balancer work?\n   ',
      ),
    ).toEqual([
      { title: 'Consistent hashing', kind: 'CONCEPT' },
      { title: 'Design a URL shortener', kind: 'QUESTION' },
      { title: 'CAP theorem', kind: 'CONCEPT' },
      { title: 'How does a load balancer work?', kind: 'QUESTION' },
    ]);
  });
  it('ignores empty input', () => {
    expect(parseBulkLines('\n  \n')).toEqual([]);
  });
});

describe('nextStatus', () => {
  it('moves forward and back without skipping done', () => {
    expect(nextStatus('start', 'NOT_STARTED')).toBe('IN_PROGRESS');
    expect(nextStatus('start', 'DONE')).toBe('DONE');
    expect(nextStatus('done', 'NOT_STARTED')).toBe('DONE');
    expect(nextStatus('reopen', 'DONE')).toBe('IN_PROGRESS');
    expect(nextStatus('unstart', 'IN_PROGRESS')).toBe('NOT_STARTED');
    expect(nextStatus('unstart', 'DONE')).toBe('NOT_STARTED');
    expect(nextStatus('asked', 'IN_PROGRESS')).toBe('IN_PROGRESS');
  });
});

describe('roadmapProgress and target labels', () => {
  it('counts without scoring', () => {
    expect(
      roadmapProgress([
        { status: 'DONE', askedInInterview: true },
        { status: 'IN_PROGRESS', askedInInterview: false },
        { status: 'NOT_STARTED', askedInInterview: true },
      ]),
    ).toEqual({ total: 3, done: 1, inProgress: 1, asked: 2 });
  });
  it("describes a target date in the owner's words", () => {
    expect(daysUntil('2026-11-01', '2026-10-21')).toBe(11);
    expect(targetLabel('2026-11-01', '2026-10-21')).toBe('11 days left');
    expect(targetLabel('2027-01-15', '2026-10-21')).toBe('12 weeks left');
    expect(targetLabel('2026-10-21', '2026-10-21')).toBe('Target is today');
    expect(targetLabel('2026-10-20', '2026-10-21')).toBe(
      'Target passed 1 day ago',
    );
    expect(targetLabel(null, '2026-10-21')).toBe('No target date');
  });
});

describe('WI-012 tracker helpers', () => {
  const base = {
    priority: 2,
    ordering: 0,
    createdAt: new Date('2026-10-21T00:00:00Z'),
  };
  const items = [
    {
      id: 'a',
      title: 'Two Sum',
      section: 'Arrays',
      status: 'DONE' as const,
      ...base,
    },
    {
      id: 'b',
      title: '3Sum',
      section: 'Arrays',
      status: 'NOT_STARTED' as const,
      ...base,
      ordering: 1,
    },
    {
      id: 'c',
      title: 'Invert',
      section: 'Trees',
      status: 'IN_PROGRESS' as const,
      ...base,
      createdAt: new Date('2026-10-22T00:00:00Z'),
    },
  ];
  it('summarises sections in first-added order and picks the item to continue', () => {
    expect(sectionSummary(items)).toEqual([
      { name: 'Arrays', total: 2, done: 1 },
      { name: 'Trees', total: 1, done: 0 },
    ]);
    // In progress wins over not started even when it sits in a later section.
    expect(nextItem(items)?.id).toBe('c');
    expect(nextItem(items.filter((i) => i.id !== 'c'))?.id).toBe('b');
    expect(
      nextItem(items.map((i) => ({ ...i, status: 'DONE' as const }))),
    ).toBeNull();
  });
  it('passes over the roadmap guide while there is study left (WI-058)', () => {
    const guide = {
      ...items[1],
      id: 'g',
      title: 'Sources and how to study this roadmap',
      section: 'How to use this roadmap',
      status: 'NOT_STARTED' as const,
      createdAt: new Date('2026-10-01T00:00:00Z'),
    };
    const open = items.filter((i) => i.id !== 'c');
    expect(nextItem([guide, ...open])?.id).toBe('b');
    // Only the guide left: it is the next item after all.
    expect(
      nextItem([guide, ...open.map((i) => ({ ...i, status: 'DONE' as const }))])
        ?.id,
    ).toBe('g');
  });
  it('parses and prints scenario and reference lines', () => {
    const scenarios = parseScenarioLines(
      'start | Start | Teach it\n\nDoubt Mode | Doubt | Explain | with a pipe',
    );
    expect(scenarios).toEqual([
      { id: 'start', name: 'Start', intro: 'Teach it' },
      { id: 'doubt-mode', name: 'Doubt', intro: 'Explain | with a pipe' },
    ]);
    expect(scenarioLines(scenarios).split('\n')).toHaveLength(2);
    expect(() => parseScenarioLines('only-id')).toThrow('Scenario line');
    const refs = parseReferenceLines(
      'MDN HTTP | https://developer.mozilla.org/docs/Web/HTTP | Official docs\nhttps://example.com/plain',
    );
    expect(refs).toEqual([
      {
        label: 'MDN HTTP',
        url: 'https://developer.mozilla.org/docs/Web/HTTP',
        kind: 'Official docs',
      },
      {
        label: 'https://example.com/plain',
        url: 'https://example.com/plain',
        kind: undefined,
      },
    ]);
    expect(referenceLines(refs)).toContain(
      'MDN HTTP | https://developer.mozilla.org/docs/Web/HTTP | Official docs',
    );
    expect(() => parseReferenceLines('No url here')).toThrow('Reference line');
  });
  it('renders the study prompt from the template, the item and the scenario', () => {
    const text = renderPrompt(
      'Week {{section}} — {{topic}} ({{priority}}, {{estimate}})\n{{scope}}\n{{checkpoint}}\n{{references}}\n{{notes}}\n{{scenario}}{{extra}}\n{{unknown}}',
      { title: 'Backend' },
      {
        title: 'HTTP semantics',
        section: 'Week 1',
        scope: 'Methods, status codes',
        checkpoint: 'Explain retry risks',
        priority: 1,
        estimateMinutes: 45,
        references: [
          { label: 'MDN', url: 'https://mdn.example', kind: 'docs' },
        ],
        notes: null,
        url: 'https://example.com/x',
      },
      { id: 'doubt', name: 'Doubt', intro: 'Reteach it' },
      'Why is PUT idempotent?',
    );
    expect(text).toBe(
      [
        'Week Week 1 — HTTP semantics (P0, 45 minutes)',
        'Methods, status codes',
        'Explain retry risks',
        '- MDN: https://mdn.example (docs)',
        '- Link: https://example.com/x',
        '- none yet',
        'Reteach it',
        'ADDITIONAL CONTEXT / DOUBT / LINK:',
        'Why is PUT idempotent?',
        '',
        '{{unknown}}',
      ].join('\n'),
    );
    // No template: the built-in one carries the scenario and defaults for empty fields.
    const fallback = renderPrompt(
      null,
      { title: 'DSA' },
      { title: 'Tries', section: 'Patterns' },
      DEFAULT_SCENARIOS[0],
    );
    expect(fallback).toContain('Topic: Tries');
    expect(fallback).toContain('Not written down; use the topic title.');
    expect(fallback).toContain(DEFAULT_SCENARIOS[0].intro);
    expect(fallback).not.toContain('{{');
  });
});

describe('roadmap revision', () => {
  it('starts the ladder on Done: +3, +7 and +14 days, none completed (WI-159, ADR-040)', () => {
    // Replaces the 7/14/30/60 schedule: the ladder is Practice's, and the stored date is its
    // earliest open step, so the readers that filter on it still find what is due.
    expect(itemLadderStart('2026-10-21')).toEqual({
      revisionStartedOn: new Date('2026-10-21'),
      revisionOutcomes: ['', '', ''],
      revisionStage: 0,
      nextRevisionAt: new Date('2026-10-24'),
    });
    const ladder = itemLadder(
      {
        status: 'DONE',
        completedAt: new Date('2026-10-21T16:00:00Z'),
        ...itemLadderStart('2026-10-21'),
      },
      { revisionOn: true },
      '2026-10-28',
      'America/Toronto',
    )!;
    expect(ladder.steps.map((s) => [s.day, s.due])).toEqual([
      ['2026-10-24', true],
      ['2026-10-28', true],
      ['2026-11-04', false],
    ]);
    expect(ladder.dueStep).toBe(1);
  });
  it('classifies due dates as labels and queues the most overdue first', () => {
    const at = (d: string) => new Date(d);
    const items = [
      { id: 'a', status: 'DONE' as const, nextRevisionAt: at('2026-10-21') },
      { id: 'b', status: 'DONE' as const, nextRevisionAt: at('2026-10-19') },
      { id: 'c', status: 'DONE' as const, nextRevisionAt: at('2026-10-25') },
      {
        id: 'd',
        status: 'IN_PROGRESS' as const,
        nextRevisionAt: at('2026-10-19'),
      },
      { id: 'e', status: 'DONE' as const, nextRevisionAt: null },
    ];
    expect(items.map((i) => revisionState(i, '2026-10-21'))).toEqual([
      'due',
      'overdue',
      'upcoming',
      'none',
      'none',
    ]);
    expect(revisionQueue(items, '2026-10-21').map((i) => i.id)).toEqual([
      'b',
      'a',
    ]);
    // A roadmap whose revision is off has nothing due, whatever is stored (WI-159).
    expect(
      revisionState(
        { ...items[0], roadmap: { revisionOn: false } },
        '2026-10-21',
      ),
    ).toBe('none');
    expect(
      revisionState(
        { ...items[0], roadmap: { revisionOn: true } },
        '2026-10-21',
      ),
    ).toBe('due');
    // The DSA curriculum in Practice revises its lessons without a switch (ADR-038).
    expect(
      revisionState(
        { ...items[0], roadmap: { key: 'dsa-patterns', surface: 'PRACTICE' } },
        '2026-10-21',
      ),
    ).toBe('due');
  });
});

describe('overview lines (WI-023)', () => {
  it('reads a goal as one record line without a pace', () => {
    const line = goalLine(
      {
        title: 'Offer from a product company',
        targetDate: new Date('2026-12-20T00:00:00Z'),
        roadmap: { total: 716, done: 41 },
        week: { actual: 370 },
      },
      '2026-10-23',
      (m) => `${Math.floor(m / 60)}h ${m % 60}m`,
    );
    expect(line).toBe(
      'Offer from a product company · 8 weeks left · 41 of 716 items done · 6h 10m this week',
    );
    expect(
      goalLine(
        {
          title: 'Gym',
          targetDate: null,
          roadmap: { total: 0, done: 0 },
          week: { actual: 0 },
        },
        '2026-10-23',
        String,
      ),
    ).toBe('Gym · No target date');
  });
  it('picks the first live roadmap with something to continue', () => {
    expect(
      continueTarget([
        {
          id: 'a',
          archivedAt: new Date(),
          next: { id: 'i0', title: 'Old', section: 'S' },
        },
        { id: 'b', archivedAt: null, next: null },
        {
          id: 'c',
          archivedAt: null,
          next: { id: 'i1', title: 'Two pointers', section: 'Week 1' },
        },
      ]),
    ).toEqual({
      roadmapId: 'c',
      title: 'Two pointers',
      href: '/roadmap/c?section=Week%201#item-i1',
    });
    expect(continueTarget([])).toBeNull();
  });
});

describe('the roadmap in use (WI-158, PM-4)', () => {
  const next = (id: string) => ({ id, title: `Item ${id}`, section: 'Week 1' });
  const at = (iso: string) => new Date(iso);
  const roadmaps = [
    {
      id: 'backend',
      archivedAt: null,
      next: next('b1'),
      items: [{ completedAt: null, lastRevisedAt: null }],
    },
    {
      id: 'pse',
      archivedAt: null,
      next: next('p5'),
      key: 'practical-software-engineering',
      surface: 'ROADMAP',
      items: [
        { completedAt: at('2026-12-04T15:00:00Z'), lastRevisedAt: null },
        { completedAt: null, lastRevisedAt: at('2026-12-05T15:00:00Z') },
      ],
    },
    {
      id: 'design',
      archivedAt: null,
      next: next('d1'),
      items: [{ completedAt: at('2026-11-01T15:00:00Z'), lastRevisedAt: null }],
    },
    {
      id: 'old',
      archivedAt: at('2026-12-06T00:00:00Z'),
      next: next('o1'),
      items: [{ completedAt: at('2026-12-06T15:00:00Z'), lastRevisedAt: null }],
    },
  ];
  it('opens the roadmap with the latest mark, not the first in the list', () => {
    expect(continueTarget(roadmaps)).toEqual({
      roadmapId: 'pse',
      title: 'Item p5',
      href: '/roadmap/pse?section=Week%201#item-p5',
    });
  });
  it("counts a week's goal, a session or an attempt on its items", () => {
    expect(
      continueTarget(
        roadmaps,
        new Map([['design', at('2026-12-06T09:00:00Z')]]),
      )?.roadmapId,
    ).toBe('design');
  });
  it('with no mark anywhere, keeps the list order; an archived or finished one never opens', () => {
    const quiet = roadmaps.map((r) => ({
      ...r,
      items: r.items.map(() => ({ completedAt: null, lastRevisedAt: null })),
    }));
    expect(continueTarget(quiet)?.roadmapId).toBe('backend');
    expect(
      continueTarget([{ ...roadmaps[1], next: null }, roadmaps[3]]),
    ).toBeNull();
  });
});

describe('the answer to Done (WI-158, ARCH-9; WI-159)', () => {
  it('names the first revision only when Done started a ladder', () => {
    // A reading, a problem's item and a roadmap whose revision is off start none.
    expect(doneMessage(null)).toBe('Done.');
    expect(doneMessage('2026-12-07')).toBe('Done. Revision 1 on Thu 10 Dec.');
  });
});

describe("a row's state in words (WI-158, UX-6; WI-159)", () => {
  const zone = 'America/Toronto';
  const on = { revisionOn: true };
  const base = {
    status: 'DONE' as string,
    completedAt: new Date('2026-10-30T16:00:00Z') as Date | null,
    nextRevisionAt: null as Date | null,
    revisionStartedOn: null as Date | null,
    revisionOutcomes: [] as string[],
  };
  const text = (i: typeof base & { practiceRole?: string }, r = on) =>
    itemStateText(i, itemLadder(i, r, '2026-12-07', zone), '2026-12-07', zone);
  it('says Due today or Due since, never overdue', () => {
    const since = { ...base, ...itemLadderStart('2026-12-02') };
    expect(text(since)).toEqual({ text: 'Due since 5 Dec', due: true });
    const today = { ...base, ...itemLadderStart('2026-12-04') };
    expect(text(today)).toEqual({ text: 'Due today', due: true });
    // The same ladder on a roadmap whose revision is off: just done.
    expect(text(since, { revisionOn: false })).toEqual({
      text: 'Done 30 Oct',
      due: false,
    });
  });
  it('says Done with its day, Started, and nothing for an item not started', () => {
    expect(text({ ...base, ...itemLadderStart('2026-12-06') })).toEqual({
      text: 'Done 30 Oct',
      due: false,
    });
    // A reading with a stored date is never due (ADR-038).
    expect(
      text({
        ...base,
        practiceRole: 'RESOURCE',
        nextRevisionAt: new Date('2026-12-01'),
      }),
    ).toEqual({ text: 'Done 30 Oct', due: false });
    expect(text({ ...base, status: 'IN_PROGRESS', completedAt: null })).toEqual(
      {
        text: 'Started',
        due: false,
      },
    );
    expect(
      text({ ...base, status: 'NOT_STARTED', completedAt: null }),
    ).toBeNull();
  });
});
