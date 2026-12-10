import { describe, expect, it } from 'vitest';
import {
  ALL_AREAS,
  areasOf,
  hiddenNotificationTypes,
  hrefShown,
  navPlaces,
  rumiReads,
  type Areas,
} from '../src/features/areas/domain';
import {
  forAreas,
  PLACES,
  rankCommands,
  type Command,
} from '../src/features/command/domain';
import { attentionItems } from '../src/features/today/domain';
import { setupSteps } from '../src/features/setup/domain';
import {
  chatBody,
  chatReservation,
  PERSONA,
  readToolCall,
  systemPrompt,
  toolsFor,
  TOOLS,
} from '../src/features/agent/domain';
import { localInstant } from '../src/lib/time';

/**
 * Practice and Jobs as optional areas (WI-153): off hides an area everywhere it shows. These
 * are the pure rules every surface asks: the navigation, the command bar, the bell, the setup
 * steps and Rumi.
 */
const NO_PRACTICE: Areas = { practice: false, jobs: true };
const NO_JOBS: Areas = { practice: true, jobs: false };
const NEITHER: Areas = { practice: false, jobs: false };

describe('areas', () => {
  it('reads the owner row; a row without the switches has both on', () => {
    expect(areasOf({ practiceOn: true, jobsOn: true })).toEqual(ALL_AREAS);
    expect(areasOf({ practiceOn: false, jobsOn: true })).toEqual(NO_PRACTICE);
    expect(areasOf({})).toEqual(ALL_AREAS);
    expect(areasOf(null)).toEqual(ALL_AREAS);
  });
  it('hides links into an area that is off, and only those', () => {
    for (const href of ['/dsa', '/dsa/abc', '/dsa#revision-queue', '/dsa?x=1'])
      expect(hrefShown(href, NO_PRACTICE)).toBe(false);
    for (const href of ['/jobs', '/jobs/abc#round-r1'])
      expect(hrefShown(href, NO_JOBS)).toBe(false);
    expect(hrefShown('/dsa', NO_JOBS)).toBe(true);
    expect(hrefShown('/jobs', NO_PRACTICE)).toBe(true);
    // A route that only starts with the same letters is another place.
    expect(hrefShown('/dsanity', NEITHER)).toBe(true);
    expect(hrefShown('/roadmap', NEITHER)).toBe(true);
    expect(hrefShown(null, NEITHER)).toBe(true);
  });
  it('names in Rumi’s line only what it reads', () => {
    // WI-162 (audit I): the screen's word, "goals", on purpose instead of "schedule".
    expect(rumiReads(ALL_AREAS)).toBe('goals, study, practice and jobs');
    expect(rumiReads(NO_PRACTICE)).toBe('goals, study and jobs');
    expect(rumiReads(NEITHER)).toBe('goals and study');
  });
  it('leaves the bell’s reminders of an area that is off', () => {
    expect(hiddenNotificationTypes(ALL_AREAS)).toEqual([]);
    expect(hiddenNotificationTypes(NO_PRACTICE)).toEqual(['DSA_REVISION']);
    expect(hiddenNotificationTypes(NO_JOBS)).toEqual([
      'INTERVIEW',
      'JOB_FOLLOW_UP',
    ]);
  });
});

describe('navigation per area', () => {
  it('lists every place with both on, as before', () => {
    const p = navPlaces(ALL_AREAS);
    expect(p.menu).toEqual([
      '/today',
      '/calendar',
      '/dsa',
      '/progress',
      '/roadmap',
      '/jobs',
      '/rumi',
      '/settings',
    ]);
    expect(p.bar).toEqual(['/today', '/calendar', '/dsa', '/progress']);
    expect(p.more).toEqual(['/roadmap', '/jobs', '/rumi', '/settings']);
  });
  it('with Practice off, Roadmap takes its slot in the phone bar', () => {
    const p = navPlaces(NO_PRACTICE);
    expect(p.menu).not.toContain('/dsa');
    expect(p.bar).toEqual(['/today', '/calendar', '/roadmap', '/progress']);
    expect(p.more).toEqual(['/jobs', '/rumi', '/settings']);
  });
  it('with Jobs off, Jobs is in neither the menu nor More', () => {
    const p = navPlaces(NO_JOBS);
    expect(p.menu).not.toContain('/jobs');
    expect(p.bar).toEqual(['/today', '/calendar', '/dsa', '/progress']);
    expect(p.more).toEqual(['/roadmap', '/rumi', '/settings']);
  });
  it('with both off, nothing of either is listed anywhere', () => {
    const p = navPlaces(NEITHER);
    for (const list of [p.menu, p.bar, p.more])
      expect(list.filter((h) => h === '/dsa' || h === '/jobs')).toEqual([]);
    expect(p.bar).toHaveLength(4);
  });
});

describe('command bar per area', () => {
  const commands: Command[] = [
    ...PLACES,
    {
      id: 'jobs:add-application',
      group: 'Jobs',
      verb: 'Add application',
      title: '',
      href: '/jobs',
    },
    {
      id: 'practice:attempt:p1',
      group: 'Practice',
      verb: 'Record an attempt',
      title: 'Two Sum',
      href: '/dsa/p1#attempt-heading',
    },
    // A lesson shown in Practice keeps the Roadmap group but opens in Practice.
    {
      id: 'item:l1',
      group: 'Roadmap',
      verb: 'Open',
      title: 'Sliding window',
      href: '/dsa/learn/l1',
    },
    {
      id: 'item:i1',
      group: 'Roadmap',
      verb: 'Open',
      title: 'HTTP semantics',
      href: '/roadmap/rm?section=Week%201#item-i1',
    },
  ];
  const ids = (a: Areas) => forAreas(commands, a).map((c) => c.id);
  it('keeps everything with both on', () => {
    expect(ids(ALL_AREAS)).toEqual(commands.map((c) => c.id));
  });
  it('with Practice off: no Practice group, place, drill or lesson', () => {
    const kept = ids(NO_PRACTICE);
    for (const id of [
      'go:/dsa',
      'go:/dsa/drill',
      'practice:attempt:p1',
      'item:l1',
    ])
      expect(kept).not.toContain(id);
    for (const id of ['go:/jobs', 'jobs:add-application', 'item:i1'])
      expect(kept).toContain(id);
  });
  it('with Jobs off: no Jobs group or place', () => {
    const kept = ids(NO_JOBS);
    for (const id of ['go:/jobs', 'jobs:add-application'])
      expect(kept).not.toContain(id);
    for (const id of ['go:/dsa', 'practice:attempt:p1', 'item:l1'])
      expect(kept).toContain(id);
  });
  it('a search finds nothing of an area that is off', () => {
    const groups = rankCommands(forAreas(commands, NEITHER), 'practice').map(
      (c) => c.group,
    );
    expect(groups).not.toContain('Practice');
    expect(
      rankCommands(forAreas(PLACES, NEITHER), 'jobs').map((c) => c.href),
    ).toEqual([]);
  });
});

describe('the bell per area', () => {
  const zone = 'America/Toronto';
  const day = '2026-10-21';
  const at = (time: string) => localInstant(day, time, zone);
  const input = {
    now: at('12:00'),
    zone,
    interviews: [
      {
        id: 'r1',
        title: 'Coding',
        type: 'CODING',
        meetingUrl: null,
        applicationId: 'a1',
        company: 'Example Labs',
        scheduledStart: at('16:00'),
        scheduledEnd: at('17:00'),
        openPrep: 2,
      },
    ],
    jobs: [
      {
        app: {
          id: 'a2',
          company: 'Over Co',
          nextAction: 'Send availability',
          nextActionDate: new Date('2026-10-19T00:00:00Z'),
        },
        reasons: [{ kind: 'FOLLOW_UP_OVERDUE' as const, days: 2 }],
      },
    ],
    practice: [
      {
        id: 'p1',
        title: 'Two Sum',
        confidence: 'YELLOW',
        nextRevisionAt: new Date('2026-10-20T00:00:00Z'),
      },
    ],
    roadmap: [
      {
        id: 'l1',
        title: 'Sliding window',
        section: 'Arrays',
        nextRevisionAt: new Date('2026-10-21T00:00:00Z'),
        practiceRole: 'CONCEPT',
        roadmap: {
          id: 'dsa',
          title: 'DSA',
          key: 'dsa-patterns',
          surface: 'PRACTICE',
        },
      },
      {
        id: 'i1',
        title: 'HTTP semantics',
        section: 'Week 1',
        nextRevisionAt: new Date('2026-10-21T00:00:00Z'),
        roadmap: { id: 'rm', title: 'Backend' },
      },
    ],
    notifications: [
      {
        id: 'n1',
        type: 'INTERVIEW',
        title: 'Interview today',
        scheduledFor: at('09:00'),
        dedupeKey: `u:INTERVIEW:r1:${at('16:00').toISOString()}:day`,
      },
      {
        id: 'n2',
        type: 'JOB_FOLLOW_UP',
        title: 'Follow up',
        scheduledFor: at('09:00'),
        dedupeKey: 'u:JOB_FOLLOW_UP:a2:2026-10-19',
      },
      {
        id: 'n3',
        type: 'DSA_REVISION',
        title: 'Revise Two Sum',
        scheduledFor: at('09:00'),
        dedupeKey: 'u:DSA_REVISION:p1:2026-10-21',
      },
    ],
    weeklyDue: false,
  };
  const sources = (areas?: Areas) =>
    attentionItems({ ...input, areas }).map((i) => `${i.label}:${i.id}`);
  it('lists every area with both on (the default)', () => {
    const all = sources();
    expect(all).toEqual(sources(ALL_AREAS));
    expect(all.some((s) => s.startsWith('Jobs:prep:'))).toBe(true);
    expect(all.some((s) => s.startsWith('Jobs:job:'))).toBe(true);
    expect(all.filter((s) => s.startsWith('Practice:'))).toHaveLength(2);
    expect(all.some((s) => s.startsWith('Roadmap:'))).toBe(true);
  });
  it('with Practice off: no Practice revision or lesson row and no revision reminder', () => {
    const rows = sources(NO_PRACTICE);
    expect(rows.filter((s) => s.startsWith('Practice:'))).toEqual([]);
    expect(rows).not.toContain('Reminder:notification:n3');
    expect(rows.some((s) => s.startsWith('Roadmap:'))).toBe(true);
    expect(rows.some((s) => s.startsWith('Jobs:'))).toBe(true);
  });
  it('with Jobs off: no interview or follow-up row, and no reminder of either', () => {
    const items = attentionItems({ ...input, areas: NO_JOBS });
    expect(items.filter((i) => i.label === 'Jobs')).toEqual([]);
    const reminders = items.flatMap((i) => i.notificationIds);
    expect(reminders).not.toContain('n1');
    expect(reminders).not.toContain('n2');
    expect(items.filter((i) => i.label === 'Practice')).toHaveLength(2);
  });
});

describe('setup steps per area', () => {
  const facts = {
    goalDate: false,
    routines: 0,
    calendar: null,
    devices: 0,
    applications: 0,
  };
  it('asks for a real application only while Jobs is on', () => {
    expect(setupSteps(facts).some((s) => s.key === 'jobs')).toBe(true);
    expect(
      setupSteps({ ...facts, jobs: true }).some((s) => s.key === 'jobs'),
    ).toBe(true);
    const off = setupSteps({ ...facts, jobs: false });
    expect(off.some((s) => s.key === 'jobs')).toBe(false);
    expect(off.length).toBe(setupSteps(facts).length - 1);
  });
});

describe('Rumi per area', () => {
  const names = (a?: Areas) => toolsFor(a).map((t) => t.function.name);
  const base = {
    today: '2026-12-06',
    weekday: 'Sunday',
    zone: 'America/Toronto',
    memory: [],
    planUntil: '2026-12-06',
    streak: 'Day 3, today open.',
  };
  it('the persona is one person working towards their own goals', () => {
    expect(PERSONA).toMatch(/one person working towards their own goals/);
    expect(PERSONA).not.toMatch(/software engineer|interviews/);
  });
  it('offers every tool with both on, in the same order as before', () => {
    expect(names()).toEqual(TOOLS.map((t) => t.function.name));
    expect(names(ALL_AREAS)).toEqual(TOOLS.map((t) => t.function.name));
    expect(chatBody([]).tools).toEqual(TOOLS);
  });
  it('with Practice off: no practice tool, and no practice line', () => {
    const tools = names(NO_PRACTICE);
    for (const t of ['get_practice', 'find_problems', 'log_attempt'])
      expect(tools).not.toContain(t);
    expect(tools).toContain('get_jobs');
    const prompt = systemPrompt({ ...base, areas: NO_PRACTICE });
    expect(prompt).not.toMatch(/log_attempt|find_problems|practice problems/);
    expect(prompt).not.toMatch(/one problem or lesson/);
    expect(prompt).toMatch(/one goal done/);
    // WI-162 (audit I), on purpose: the pages by the menu's names.
    expect(prompt).toMatch(
      /The pages are Home, Goal, Progress, Roadmap, Jobs and Settings\./,
    );
    // Jobs is still on: the engineer preparing for interviews stays.
    expect(prompt).toMatch(/software engineer preparing for interviews/);
    expect(
      chatBody([], false, NO_PRACTICE).tools.map((t) => t.function.name),
    ).toEqual(tools);
  });
  it('with Jobs off: no jobs tool, and no jobs line', () => {
    const tools = names(NO_JOBS);
    for (const t of [
      'get_jobs',
      'get_prep_docs',
      'change_stage',
      'add_application',
      'add_round',
    ])
      expect(tools).not.toContain(t);
    expect(tools).toContain('get_practice');
    const prompt = systemPrompt({ ...base, areas: NO_JOBS });
    expect(prompt).not.toMatch(
      /get_jobs|get_prep_docs|change_stage|add_application|add_round|Prepare with Rumi/,
    );
    expect(prompt).toMatch(
      /The pages are Home, Goal, Practice, Progress, Roadmap and Settings\./,
    );
    expect(prompt).toMatch(/log_attempt/);
  });
  it('with both off the prompt is neutral: no engineer, no interviews', () => {
    const prompt = systemPrompt({ ...base, areas: NEITHER });
    expect(prompt).not.toMatch(/software engineer|interview/i);
    expect(prompt).not.toMatch(/\bjobs?\b|Practice/);
    expect(prompt).toMatch(/one person working towards their own goals/);
    // WI-162 (audit I), on purpose: the cards are one list from the registry.
    expect(prompt).toMatch(
      // WI-162 (Parts 7 and 8), on purpose: four cards join the end of the list.
      /applies: move_block \([^)]*\), delete_block \([^)]*\), write_review \([^)]*\), mark_item \([^)]*\), set_goal \([^)]*\), add_goals \([^)]*\), add_units \([^)]*\), add_routine \([^)]*\) and offer_start \([^)]*\)\./,
    );
  });
  it('with both on the prompt keeps its lines as before', () => {
    const prompt = systemPrompt(base);
    expect(prompt).toBe(systemPrompt({ ...base, areas: ALL_AREAS }));
    // WI-162 (audit I), on purpose: the cards are one list from the registry, in its order,
    // and a goal is named as the screen names it.
    expect(prompt).toMatch(
      /applies: move_block \([^)]*\), delete_block \([^)]*\), change_stage \([^)]*\), log_attempt \([^)]*\), write_review/,
    );
    expect(prompt).toMatch(
      /Name a goal, application, round, problem or roadmap item only by an id/,
    );
    expect(prompt).toMatch(
      /The pages are Home, Goal, Practice, Progress, Roadmap, Jobs and Settings\./,
    );
  });
  it('refuses a call to a tool of an area that is off', () => {
    const call = (name: string) => ({
      id: 'c1',
      type: 'function' as const,
      function: { name, arguments: '{}' },
    });
    expect(readToolCall(call('get_jobs')).ok).toBe(true);
    expect(readToolCall(call('get_jobs'), NO_JOBS).ok).toBe(false);
    expect(readToolCall(call('get_practice'), NO_PRACTICE).ok).toBe(false);
    expect(readToolCall(call('get_practice'), NO_JOBS).ok).toBe(true);
  });
  it('reserves for the tools that are sent', () => {
    expect(chatReservation([], NEITHER)).toBeLessThan(chatReservation([]));
  });
});
