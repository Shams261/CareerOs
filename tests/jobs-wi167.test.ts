import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  STAGE_UNDO_NOTES,
  reach,
  reachedStages,
  type FunnelApp,
  type StageEntry,
} from '../src/features/jobs/funnel';
import { companyInitial } from '../src/features/jobs/domain';

/**
 * WI-167: the final audit's Jobs findings (output/review-10/t2/findings.json), each reproduced
 * here before its fix.
 */
const created = (stage: string): StageEntry => ({
  fromStage: null,
  toStage: stage,
  note: null,
});
const move = (from: string, to: string, note: string | null = null) => ({
  fromStage: from,
  toStage: to,
  note,
});
const app = (over: Partial<FunnelApp>): FunnelApp => ({
  stage: 'APPLIED',
  appliedOn: '2026-12-07',
  addedOn: '2026-12-07',
  history: [],
  rounds: [],
  ...over,
});

describe('T2-4: the funnel leaves out a stage move that was undone', () => {
  it('reproduces the audit: Offer then Undo counted as Offer before the fix', () => {
    const entries = [
      created('APPLIED'),
      move('APPLIED', 'OFFER'),
      move('OFFER', 'APPLIED', 'Stage change undone'),
    ];
    // The history as it was read before: every toStage, the undone Offer included.
    expect(reach(app({ history: entries.map((e) => e.toStage) }))).toBe(4);
    // Net of the Undo: Applied only.
    expect(reachedStages(entries)).toEqual(['APPLIED']);
    expect(reach(app({ history: reachedStages(entries) }))).toBe(0);
  });

  it('takes out How did it go?’s Undo too, and only the move it reverses', () => {
    expect(STAGE_UNDO_NOTES).toEqual(['Stage change undone', 'Result undone']);
    expect(
      reachedStages([
        created('APPLIED'),
        move('APPLIED', 'RECRUITER_SCREEN'),
        move('RECRUITER_SCREEN', 'TECHNICAL'),
        move('TECHNICAL', 'RECRUITER_SCREEN', 'Result undone'),
      ]),
    ).toEqual(['APPLIED', 'RECRUITER_SCREEN']);
  });

  it('keeps a move the owner reversed by hand: what it reached was reached', () => {
    const entries = [
      created('APPLIED'),
      move('APPLIED', 'FINAL'),
      move('FINAL', 'APPLIED'),
    ];
    expect(reachedStages(entries)).toEqual(['APPLIED', 'FINAL', 'APPLIED']);
    expect(reach(app({ history: reachedStages(entries) }))).toBe(3);
  });

  it('pairs each Undo with the latest move it reverses, once', () => {
    // Offer, undone; Offer again, kept.
    const entries = [
      created('APPLIED'),
      move('APPLIED', 'OFFER'),
      move('OFFER', 'APPLIED', 'Stage change undone'),
      move('APPLIED', 'OFFER'),
    ];
    expect(reachedStages(entries)).toEqual(['APPLIED', 'OFFER']);
    // A close undone: the rejection goes, the stage before stays.
    expect(
      reachedStages([
        created('TECHNICAL'),
        move('TECHNICAL', 'REJECTED'),
        move('REJECTED', 'TECHNICAL', 'Stage change undone'),
      ]),
    ).toEqual(['TECHNICAL']);
    // An Undo with nothing before it to reverse takes nothing out.
    expect(
      reachedStages([
        created('APPLIED'),
        move('FINAL', 'APPLIED', 'Stage change undone'),
      ]),
    ).toEqual(['APPLIED', 'APPLIED']);
  });

  it('the stage Undo writes the notes the funnel reads', () => {
    const applications = readFileSync(
      'src/features/jobs/applications.ts',
      'utf8',
    );
    const answer = readFileSync('src/features/jobs/answer.ts', 'utf8');
    expect(applications).toContain('STAGE_UNDO_NOTES[0]');
    expect(answer).toContain('STAGE_UNDO_NOTES[1]');
    expect(applications).not.toMatch(/'Stage change undone'/);
    expect(answer).not.toMatch(/'Result undone'/);
  });
});

describe('T2-12: a company that starts with an emoji keeps its initial whole', () => {
  it('reproduces the audit: charAt(0) gave half a surrogate pair', () => {
    expect('🚀 Co'.charAt(0)).toBe('\ud83d');
    expect(companyInitial('🚀 Co')).toBe('🚀');
  });

  it('takes the first whole character, letters upper-cased', () => {
    expect(companyInitial('  acme ')).toBe('A');
    expect(companyInitial('🇨🇦 Maple')).toBe('🇨🇦');
    expect(companyInitial('👩‍💻 Devs')).toBe('👩‍💻');
    expect(companyInitial('عربي')).toBe('ع');
    expect(companyInitial('   ')).toBe('?');
  });

  it('every tile on /jobs draws it, none takes the first UTF-16 unit', () => {
    const source = readFileSync('src/features/jobs/components.tsx', 'utf8');
    expect(source.match(/companyInitial\(app\.company\)/g)).toHaveLength(2);
    expect(source).not.toContain('charAt(0)');
  });
});

describe('T2-16: the open list’s search finds a closed application', () => {
  it('reproduces the audit: the search had no closed names to look in', () => {
    const page = readFileSync('src/app/jobs/page.tsx', 'utf8');
    expect(page).toContain('<JobSearch closed={data.closedNames} />');
    const search = readFileSync('src/features/jobs/search.tsx', 'utf8');
    expect(search).toContain('No open application matches · ');
    expect(search).toContain('href="/jobs?view=closed"');
  });
});
