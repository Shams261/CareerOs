import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/server/db', () => ({ db: () => null }));
import {
  currentStudy,
  type WorkLesson,
  type WorkProblem,
} from '../src/features/dsa/workspace';
import { practiceView } from '../src/features/dsa/practice-view';
import { upNextOf } from '../src/features/roadmap/up-next';
import { weekLabel } from '../src/features/roadmap/week-items-domain';
import {
  isWebUrl,
  webReferences,
  webUrl,
} from '../src/features/roadmap/web-link';
import {
  itemInput,
  itemReferencesInput,
  itemUrlInput,
  parseReferenceLines,
} from '../src/features/roadmap/domain';
import { removedItemPayload } from '../src/features/roadmap/undo';
import { itemRows } from '../src/features/roadmap/rows';
import { validateBundle, type Bundle } from '../src/features/curriculum/bundle';
import type { RoadmapItem } from '../src/generated/prisma/client';

/**
 * WI-167, the final audit's Practice and Roadmap findings (2026-12-12): a pattern is one topic
 * across the phases, so Start and Mark done sit on the row Start lands on and the banner never
 * says "Nothing left" while a phase has problems (T1-8); one rule for the next lesson (T1-11);
 * no tick on a roadmap row that is not done (T1-13); Done as the word (UX-11); the banner's
 * count kept on one line (UX-13); and only http(s) links in an item, at every way in and on
 * screen (SEC-6).
 */

// Two Pointers in Essentials (two problems) and Variations (three), Arrays in Essentials,
// Foundations of lessons alone.
const topics = [
  { id: 'tF', name: 'Foundations' },
  { id: 'tA', name: 'Arrays & Hashing' },
  { id: 'tP', name: 'Two Pointers' },
];
const problem = (over: Partial<WorkProblem> & { id: string }): WorkProblem => ({
  title: `Problem ${over.id}`,
  topicId: 'tP',
  difficulty: 'EASY',
  phase: 'ESSENTIALS',
  curriculumOrder: 0,
  confidence: 'YELLOW',
  attemptsCount: 0,
  nextRevisionAt: null,
  revisionOutcomes: [],
  ...over,
});
const lesson = (over: Partial<WorkLesson> & { id: string }): WorkLesson => ({
  title: `Lesson ${over.id}`,
  status: 'NOT_STARTED',
  role: 'EXPLANATION',
  topicId: 'tF',
  ordering: 0,
  estimateMinutes: null,
  nextRevisionAt: null,
  ...over,
});
const tried = { attemptsCount: 1 };
const problems = [
  problem({ id: 'a1', topicId: 'tA', curriculumOrder: 1 }),
  problem({ id: 'e1', curriculumOrder: 10, ...tried }),
  problem({ id: 'e2', curriculumOrder: 11, ...tried }),
  problem({ id: 'v1', curriculumOrder: 20, phase: 'VARIATIONS' }),
  problem({ id: 'v2', curriculumOrder: 21, phase: 'VARIATIONS' }),
  problem({ id: 'v3', curriculumOrder: 22, phase: 'VARIATIONS' }),
];
const lessons = [
  lesson({ id: 'guide', role: 'RESOURCE', ordering: 0 }),
  lesson({ id: 'f1', role: 'CONCEPT', ordering: 1, status: 'DONE' }),
  lesson({ id: 'f2', role: 'CONCEPT', ordering: 2 }),
];
const bank = { problems, topics, lessons };

/** The open phase's groups as the workspace lists them, for the two rows of Two Pointers. */
const group = (phase: 'ESSENTIALS' | 'VARIATIONS') => {
  const rows = problems.filter((p) => p.topicId === 'tP' && p.phase === phase);
  return {
    topic: { id: 'tP', name: 'Two Pointers' },
    label: 'Two Pointers',
    rows,
    learn: [],
    total: rows.length,
    solved: rows.filter((p) => p.attemptsCount > 0).length,
    due: 0,
  };
};
const phaseCounts = {
  ESSENTIALS: { total: 3, solved: 2 },
  VARIATIONS: { total: 3, solved: 0 },
  ADVANCED: { total: 0, solved: 0 },
};
const rowOf = (p: WorkProblem) => ({
  id: p.id,
  title: p.title,
  level: 'Easy' as const,
  solved: p.attemptsCount > 0,
  revision: null,
  url: null,
  platform: 'LeetCode',
});

describe('T1-8: a pattern is one topic across the phases', () => {
  // WI-168 replaced `patternPhases` and the one row with buttons: Start without a phase (the
  // Topics form, a workspace from before WI-168) still lands where the pattern is worked.
  it('works a pattern in its first phase with something left, where Start with no phase lands', () => {
    const phaseOf = (id: string, over = {}) =>
      currentStudy({ ...bank, currentTopicId: id, ...over })?.phase;
    expect(phaseOf('tP')).toBe('VARIATIONS');
    expect(phaseOf('tA')).toBe('ESSENTIALS');
    expect(phaseOf('tF')).toBe('ESSENTIALS');
    // Every problem tried: the first phase with problems, as the banner shows it.
    const all = problems.map((p) => ({ ...p, ...tried }));
    expect(phaseOf('tP', { problems: all })).toBe('ESSENTIALS');
  });

  it('offers Start and Mark done on every phase row (WI-168), and bolds only the current one', () => {
    const view = (
      open: 'ESSENTIALS' | 'VARIATIONS',
      completed: ReadonlySet<string> = new Set(),
    ) =>
      practiceView({
        phases: phaseCounts,
        open,
        groups: [group(open)],
        currentTopicId: 'tP',
        currentPhase: 'VARIATIONS',
        completed,
        rowOf,
      }).patterns[0];
    expect(view('ESSENTIALS')).toMatchObject({
      done: 2,
      total: 2,
      current: false,
      phase: 'ESSENTIALS',
      complete: false,
    });
    expect(view('VARIATIONS')).toMatchObject({
      done: 0,
      total: 3,
      current: true,
      phase: 'VARIATIONS',
    });
    // A mark is the phase's alone.
    const marked = new Set(['tP:ESSENTIALS']);
    expect(view('ESSENTIALS', marked).complete).toBe(true);
    expect(view('VARIATIONS', marked).complete).toBe(false);
    // Without a current phase (an older caller), every row of the pattern is current.
    expect(
      practiceView({
        phases: phaseCounts,
        open: 'ESSENTIALS',
        groups: [group('ESSENTIALS')],
        currentTopicId: 'tP',
        completed: new Set(),
        rowOf,
      }).patterns[0],
    ).toMatchObject({ current: true, phase: 'ESSENTIALS' });
  });

  it('never says "Nothing left" of a pattern marked done while a phase has problems', () => {
    const marked = currentStudy({
      ...bank,
      currentTopicId: 'tP',
      completed: new Set(['tP']),
    });
    expect(marked).toMatchObject({
      chosen: true,
      marked: true,
      next: null,
      then: { topic: { id: 'tF' } },
    });
    const empty = currentStudy({
      ...bank,
      problems: problems.map((p) =>
        p.topicId === 'tP' ? { ...p, ...tried } : p,
      ),
      currentTopicId: 'tP',
    });
    expect(empty).toMatchObject({ marked: false, next: null });
    const page = readFileSync('src/app/dsa/page.tsx', 'utf8');
    expect(page).toMatch(
      /study\.marked\s*\?\s*`You marked \$\{study\.label\} done\.`/,
    );
  });
});

describe('T1-11: one rule for the next lesson', () => {
  const rows = lessons.map((l) => ({
    id: l.id,
    reading: l.role === 'RESOURCE',
    problem: null,
    status: l.status,
  }));
  it("names Practice's Next on a pattern's lesson list", () => {
    const study = currentStudy({ ...bank, currentTopicId: 'tF' });
    expect(study?.next).toMatchObject({ kind: 'lesson', id: 'f2' });
    expect(upNextOf(rows, (r) => r.status, 'order')).toBe('f2');
    // A later lesson started does not jump ahead of Practice's Next.
    const started = rows.map((r) =>
      r.id === 'f2'
        ? r
        : r.id === 'guide'
          ? { ...r, status: 'IN_PROGRESS' as const }
          : r,
    );
    expect(upNextOf(started, (r) => r.status, 'order')).toBe('f2');
  });
  it("keeps a roadmap part's Continue rule: the first started, else the first not started", () => {
    expect(upNextOf(rows, (r) => r.status)).toBe('guide');
    const started = rows.map((r) =>
      r.id === 'f2' ? { ...r, status: 'IN_PROGRESS' as const } : r,
    );
    expect(upNextOf(started, (r) => r.status, 'started')).toBe('f2');
    // A row that follows a Practice problem is never Up next.
    expect(
      upNextOf(
        [
          {
            id: 'q',
            reading: false,
            problem: {},
            status: 'NOT_STARTED' as const,
          },
        ],
        (r) => r.status,
        'order',
      ),
    ).toBeNull();
  });
  it('passes the rule from the lesson page', () => {
    expect(readFileSync('src/app/dsa/learn/[id]/page.tsx', 'utf8')).toContain(
      'nextRule="order"',
    );
  });
});

describe('T1-13: a roadmap row is ticked only when done', () => {
  it('says which day of this week, with no tick', () => {
    expect(weekLabel('2026-12-12')).toBe('This week · Sat');
    expect(weekLabel(null)).toBe('This week');
    expect(weekLabel('2026-12-12')).not.toContain('✓');
  });
});

describe('UX-11 and UX-13: the words and the count', () => {
  it('says Mark done and Done, never Mark complete or Completed, on screen', () => {
    const groups = readFileSync('src/features/dsa/pattern-groups.tsx', 'utf8');
    expect(groups).toContain("'Mark done'");
    expect(groups).not.toMatch(/'Mark complete'|`Mark complete/);
    const ladder = readFileSync('src/features/dsa/ladder.tsx', 'utf8');
    expect(ladder).toContain('<option value="done">Done</option>');
    expect(ladder).toContain('<option value="open">Not done</option>');
    expect(ladder).not.toMatch(/>\s*(Not )?[Cc]ompleted\s*</);
  });
  it('keeps "3 of 4 done" on one line in both banners', () => {
    expect(readFileSync('src/app/dsa/page.tsx', 'utf8')).toMatch(
      /whitespace-nowrap[^"]*">\s*· \{study\.done\} of \{study\.total\}/,
    );
    // Roadmap's count is the shared Tally since WI-184 (bold number), still inside the
    // no-wrap span and itself no-wrap.
    expect(readFileSync('src/app/roadmap/page.tsx', 'utf8')).toMatch(
      /whitespace-nowrap[^"]*">\s*· <Tally done=\{study\.done\} total=\{study\.total\}/,
    );
    expect(readFileSync('src/components/tally.tsx', 'utf8')).toContain(
      'whitespace-nowrap',
    );
  });
});

describe('SEC-6: only http(s) links in a roadmap item', () => {
  const bad = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<b>x</b>',
    'vbscript:x',
    'file:///etc/passwd',
    '//evil.example/x',
    'https://',
    '',
  ];
  it('takes http and https addresses only', () => {
    expect(isWebUrl('https://leetcode.com/problems/two-sum/')).toBe(true);
    expect(isWebUrl('http://example.com')).toBe(true);
    for (const v of bad) expect(isWebUrl(v), v).toBe(false);
    expect(isWebUrl(null)).toBe(false);
    expect(webUrl('javascript:alert(1)')).toBeNull();
    expect(
      webReferences([
        { label: 'Docs', url: 'https://nodejs.org/api/' },
        { label: 'Bad', url: 'javascript:alert(1)' },
        { label: 'No url' },
        'text',
      ]),
    ).toEqual([{ label: 'Docs', url: 'https://nodejs.org/api/' }]);
    expect(webReferences({ label: 'x' })).toEqual([]);
  });

  it('refuses another scheme in the form and in a restore', () => {
    expect(() => parseReferenceLines('Bad | javascript:alert(1)')).toThrow(
      /https:\/\/url/,
    );
    expect(() => parseReferenceLines('Empty | https://')).toThrow(
      /https:\/\/url/,
    );
    expect(parseReferenceLines('Docs | https://nodejs.org/api/')).toEqual([
      { label: 'Docs', url: 'https://nodejs.org/api/' },
    ]);
    const form = {
      id: 'i',
      title: 'Item',
      section: 'Part',
      kind: 'CONCEPT',
      url: 'javascript:alert(1)',
      link: '',
    };
    expect(itemInput.safeParse(form).success).toBe(false);
    expect(
      itemInput.safeParse({ ...form, url: 'https://example.com' }).success,
    ).toBe(true);
    expect(itemUrlInput.safeParse('javascript:alert(1)').success).toBe(false);
    expect(itemUrlInput.safeParse('https://example.com').success).toBe(true);
    expect(
      itemReferencesInput.safeParse([
        { label: 'Bad', url: 'javascript:alert(1)' },
      ]).success,
    ).toBe(false);
  });

  const bundle = (url: string | undefined, refUrl: string): Bundle => ({
    format: 'silsila-roadmap-bundle',
    version: 1,
    builtAt: '2026-12-12',
    roadmaps: [
      {
        title: 'Engineering',
        sections: [
          {
            name: 'Part 1',
            items: [
              {
                slug: 'one',
                title: 'One',
                kind: 'CONCEPT',
                priority: 2,
                url,
                references: [{ label: 'Ref', url: refUrl }],
              },
            ],
          },
        ],
      },
    ],
    dsa: { topics: [], problems: [] },
  });
  it('refuses a bundle (the import and the publish) with another scheme', () => {
    expect(
      validateBundle(bundle('https://a.example', 'https://b.example')),
    ).toEqual([]);
    expect(
      validateBundle(bundle('javascript:alert(1)', 'https://b.example')),
    ).toEqual(['Engineering: one has a link that is not http(s)']);
    expect(validateBundle(bundle(undefined, 'data:text/html,x'))).toEqual([
      'Engineering: one has a reference that is not http(s)',
    ]);
  });

  const item = (over: Partial<RoadmapItem> = {}) =>
    ({
      id: 'item-1',
      userId: 'u',
      roadmapId: 'r',
      section: 'Part 1',
      kind: 'CONCEPT',
      title: 'One',
      notes: null,
      url: 'javascript:alert(1)',
      slug: null,
      scope: null,
      checkpoint: null,
      priority: 2,
      estimateMinutes: null,
      references: [
        { label: 'Docs', url: 'https://nodejs.org/api/' },
        { label: 'Bad', url: 'javascript:alert(2)' },
      ],
      sourceRef: null,
      nextRevisionAt: null,
      revisionStage: 0,
      lastRevisedAt: null,
      revisionStartedOn: null,
      revisionOutcomes: [],
      status: 'NOT_STARTED',
      completedAt: null,
      askedInInterview: false,
      askedNote: null,
      ordering: 0,
      learningTopicId: null,
      dsaProblemId: null,
      dsaTopicId: null,
      practiceRole: null,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      updatedAt: new Date('2026-12-01T00:00:00Z'),
      ...over,
    }) as RoadmapItem;

  it("carries only http(s) links in a removed item's Undo", () => {
    const p = removedItemPayload(item(), {
      weekGoalIds: [],
      blockIds: [],
      cards: [],
    });
    expect(p.url).toBeNull();
    expect(p.references).toEqual([
      { label: 'Docs', url: 'https://nodejs.org/api/' },
    ]);
    const kept = removedItemPayload(
      item({ url: 'https://example.com/a', references: null }),
      { weekGoalIds: [], blockIds: [], cards: [] },
    );
    expect(kept).toMatchObject({
      url: 'https://example.com/a',
      references: null,
    });
  });

  it('draws a stored link with another scheme as plain text, never a link', () => {
    const [row] = itemRows({
      user: {
        id: 'u',
        timezone: 'America/Toronto',
        practiceOn: true,
        jobsOn: true,
      } as never,
      items: [{ ...item(), learningTopic: null, dsaProblem: null }],
      roadmap: { title: 'Engineering', revisionOn: false } as never,
      today: '2026-12-12',
      grill: false,
      week: new Map(),
      cards: [],
    });
    expect(row.readHref).toBe('https://nodejs.org/api/');
    expect(row.links).toEqual([
      {
        href: null,
        label: 'javascript:alert(1)',
        under: null,
        kind: 'Open',
      },
      {
        href: 'https://nodejs.org/api/',
        label: 'Docs',
        under: null,
        kind: 'Open',
      },
      { href: null, label: 'Bad', under: null, kind: 'Open' },
    ]);
    expect(row.links.every((l) => !l.href || isWebUrl(l.href))).toBe(true);
    const list = readFileSync('src/features/roadmap/item-list.tsx', 'utf8');
    expect(list).toMatch(/\{l\.href \? \(\s*<a/);
  });
});
