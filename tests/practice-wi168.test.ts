import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  currentStudy,
  curriculumNext,
  isMarked,
  markKey,
  type WorkLesson,
  type WorkProblem,
} from '../src/features/dsa/workspace';
import { nextAction } from '../src/features/dsa/recommend';

/**
 * WI-168, the final audit's T1-8 finished: a pattern is one topic across the phases, and the
 * owner's Start and Mark done name the pattern in a phase. Start on any phase's row makes that
 * pattern in that phase the current study; Mark done marks that phase alone; the walk passes
 * over a pattern only in the phases it is marked done in.
 */

// Two Pointers in Essentials (two problems, both tried) and Variations (three untried); Arrays
// in Essentials; Foundations of lessons alone.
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
type Input = Parameters<typeof currentStudy>[0];
const study = (over: Partial<Input> = {}) =>
  currentStudy({ problems, topics, lessons, currentTopicId: null, ...over });

describe('WI-168: a mark names the pattern in a phase', () => {
  it('keys a mark by pattern and phase; a workspace without phases keeps Essentials', () => {
    expect(markKey('tP', 'VARIATIONS')).toBe('tP:VARIATIONS');
    expect(markKey('tP', null)).toBe('tP:ESSENTIALS');
    const marks = new Set([markKey('tP', 'VARIATIONS')]);
    expect(isMarked(marks, 'tP', 'VARIATIONS')).toBe(true);
    expect(isMarked(marks, 'tP', 'ESSENTIALS')).toBe(false);
    expect(isMarked(marks, 'tP', null)).toBe(false);
    // A bare topic id is the whole pattern, in every phase.
    expect(isMarked(new Set(['tP']), 'tP', 'ADVANCED')).toBe(true);
  });
});

describe('WI-168: Start lands on the pattern in the phase pressed', () => {
  it('shows the chosen phase, its count and its next, even with nothing left in it', () => {
    expect(
      study({ currentTopicId: 'tP', currentPhase: 'VARIATIONS' }),
    ).toMatchObject({
      phase: 'VARIATIONS',
      chosen: true,
      done: 0,
      total: 3,
      next: { id: 'v1' },
      then: null,
      marked: false,
    });
    // Essentials is all tried: the banner stays on it and offers the next by the walk.
    expect(
      study({ currentTopicId: 'tP', currentPhase: 'ESSENTIALS' }),
    ).toMatchObject({
      phase: 'ESSENTIALS',
      chosen: true,
      done: 2,
      total: 2,
      next: null,
      marked: false,
      then: { topic: { id: 'tF' }, label: 'Foundations', phase: 'ESSENTIALS' },
    });
  });

  it('falls back to where the pattern is worked without a phase, or in a phase it is not in', () => {
    expect(study({ currentTopicId: 'tP' })?.phase).toBe('VARIATIONS');
    expect(
      study({ currentTopicId: 'tP', currentPhase: 'ADVANCED' }),
    ).toMatchObject({ phase: 'VARIATIONS', next: { id: 'v1' } });
    // A pattern of lessons alone is in its lessons' phase whatever is asked.
    expect(
      study({ currentTopicId: 'tF', currentPhase: 'VARIATIONS' }),
    ).toMatchObject({ phase: 'ESSENTIALS', next: { id: 'f2' } });
  });
});

describe('WI-168: Mark done marks one phase', () => {
  it('says the chosen phase is marked and offers the next, the other phase untouched', () => {
    const completed = new Set([markKey('tP', 'VARIATIONS')]);
    expect(
      study({ currentTopicId: 'tP', currentPhase: 'VARIATIONS', completed }),
    ).toMatchObject({
      phase: 'VARIATIONS',
      next: null,
      marked: true,
      then: { topic: { id: 'tF' }, phase: 'ESSENTIALS' },
    });
    expect(
      study({ currentTopicId: 'tP', currentPhase: 'ESSENTIALS', completed }),
    ).toMatchObject({ phase: 'ESSENTIALS', marked: false });
    // Without a phase: Variations is marked, Essentials has nothing left, so it reads
    // Essentials, not marked, and offers the next pattern.
    expect(study({ currentTopicId: 'tP', completed })).toMatchObject({
      phase: 'ESSENTIALS',
      marked: false,
      next: null,
      then: { topic: { id: 'tF' } },
    });
  });

  it('passes over a pattern in the phases it is marked done in only', () => {
    const marks = (...keys: string[]) => ({ completed: new Set(keys) });
    expect(study(marks(markKey('tF', 'ESSENTIALS')))).toMatchObject({
      label: 'Arrays & Hashing',
      phase: 'ESSENTIALS',
      next: { id: 'a1' },
    });
    // Marked in Essentials, Two Pointers is still offered in Variations.
    expect(
      study(
        marks(
          markKey('tF', 'ESSENTIALS'),
          markKey('tA', 'ESSENTIALS'),
          markKey('tP', 'ESSENTIALS'),
        ),
      ),
    ).toMatchObject({
      label: 'Two Pointers',
      phase: 'VARIATIONS',
      next: { id: 'v1' },
    });
    // A mark in another phase hides nothing here.
    expect(study(marks(markKey('tF', 'ADVANCED')))?.label).toBe('Foundations');
  });

  it('carries the offered phase into the next item and the one recommendation', () => {
    const input = {
      problems,
      topics,
      lessons,
      currentTopicId: 'tA',
      currentPhase: 'ESSENTIALS' as const,
      completed: new Set([
        markKey('tA', 'ESSENTIALS'),
        markKey('tF', 'ESSENTIALS'),
      ]),
    };
    expect(currentStudy(input)?.then).toMatchObject({
      topic: { id: 'tP' },
      phase: 'VARIATIONS',
    });
    expect(curriculumNext(input)).toMatchObject({ id: 'v1' });
    expect(nextAction({ ...input, day: '2026-12-12' })).toMatchObject({
      id: 'v1',
    });
  });
});

describe('WI-168: the page sends the phase of the row', () => {
  it('posts the phase with Start and Mark done on every row, and the banner’s Start', () => {
    const groups = readFileSync('src/features/dsa/pattern-groups.tsx', 'utf8');
    expect(groups).toContain(
      '<input type="hidden" name="phase" value={g.phase} />',
    );
    expect(groups).not.toMatch(/g\.here/);
    const page = readFileSync('src/app/dsa/page.tsx', 'utf8');
    expect(page).not.toContain('patternPhases');
    expect(page).toMatch(/name="phase"\s*value=\{study\.then\.phase\}/);
    expect(page).toMatch(/currentPhase,\s*completed,/);
  });
});
