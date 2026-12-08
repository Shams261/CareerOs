import { describe, expect, it } from 'vitest';
import {
  answerNote,
  answerPlan,
  applicationMove,
  dayJobSteps,
  roundOutcome,
  shownStage,
  splitMoves,
  stageChoices,
  stageWords,
} from '../src/features/jobs/domain';

/** WI-161: the Jobs redesign's rules, the owner's six decisions of 2026-12-07. */
const zone = 'America/Toronto';
// Mon 7 Dec 2026 10:00 Toronto.
const now = new Date('2026-12-07T15:00:00Z');
const today = '2026-12-07';
const at = (iso: string) => new Date(iso);
const app = (over: Record<string, unknown> = {}) => ({
  id: 'a',
  company: 'Acme',
  role: 'Backend',
  stage: 'APPLIED',
  actionOwner: 'NONE',
  nextAction: null as string | null,
  nextActionDate: null as Date | null,
  lastActivityAt: at('2026-12-01T15:00:00Z'),
  rounds: [] as {
    id: string;
    title: string;
    type: string;
    status: string;
    scheduledStart: Date;
    scheduledEnd: Date | null;
    timezone: string;
  }[],
  ...over,
});
const round = (over: Record<string, unknown> = {}) => ({
  id: 'r',
  title: 'Coding',
  type: 'CODING',
  status: 'SCHEDULED',
  scheduledStart: at('2026-12-09T19:00:00Z'),
  scheduledEnd: null,
  timezone: zone,
  ...over,
});

describe('five stages, one control (decision 2)', () => {
  it('shows the eleven stored stages as five, and history is untouched', () => {
    expect(shownStage('SAVED')).toBe('Saved');
    expect(shownStage('APPLIED')).toBe('Applied');
    for (const s of [
      'RECRUITER_SCREEN',
      'ASSESSMENT',
      'TECHNICAL',
      'SYSTEM_DESIGN',
      'BEHAVIORAL',
      'FINAL',
    ])
      expect(shownStage(s)).toBe('Interviewing');
    expect(shownStage('OFFER')).toBe('Offer');
    expect(shownStage('REJECTED')).toBe('Closed');
    expect(stageWords('WITHDRAWN')).toBe('Closed · Withdrawn');
    expect(stageWords('TECHNICAL')).toBe('Interviewing');
  });
  it('offers the other stages, never the one the application is in', () => {
    expect(stageChoices('TECHNICAL').map((c) => c.label)).toEqual([
      'Saved',
      'Applied',
      'Offer',
      'Closed: rejected',
      'Closed: withdrawn',
    ]);
    // Interviewing is stored as the loop's first stage.
    expect(
      stageChoices('APPLIED').find((c) => c.label === 'Interviewing')?.value,
    ).toBe('RECRUITER_SCREEN');
    // A rejected application can be withdrawn instead, or opened again.
    expect(stageChoices('REJECTED').map((c) => c.value)).toEqual([
      'SAVED',
      'APPLIED',
      'RECRUITER_SCREEN',
      'OFFER',
      'WITHDRAWN',
    ]);
  });
});

describe('How did it go? (decision 3)', () => {
  it('Through moves an application into Interviewing and asks for the next round', () => {
    expect(answerPlan('THROUGH', 'APPLIED', 'Screen', today)).toEqual({
      stage: 'RECRUITER_SCREEN',
      next: {
        nextAction: 'Book the next round',
        nextActionDate: '2026-12-10',
        actionOwner: 'ME',
      },
    });
    // Already interviewing: the stage stays.
    expect(answerPlan('THROUGH', 'SYSTEM_DESIGN', 'Coding', today).stage).toBe(
      null,
    );
  });
  it('Waiting waits on the company; Not through closes the application', () => {
    expect(answerPlan('WAITING', 'TECHNICAL', 'Coding', today)).toEqual({
      stage: null,
      next: {
        nextAction: 'Hear back after Coding',
        nextActionDate: '2026-12-12',
        actionOwner: 'COMPANY',
      },
    });
    expect(answerPlan('NOT_THROUGH', 'TECHNICAL', 'Coding', today)).toEqual({
      stage: 'REJECTED',
      next: null,
    });
  });
  it('reads the answer back from the history as one word', () => {
    expect(roundOutcome('COMPLETED', answerNote('Coding', 'THROUGH'))).toBe(
      'Through',
    );
    expect(
      roundOutcome('COMPLETED', answerNote('Life story', 'NOT_THROUGH')),
    ).toBe('Not through');
    // A result logged before WI-161, or a round's own words.
    expect(roundOutcome('COMPLETED', 'Coding: completed')).toBe('Done');
    expect(roundOutcome('CANCELLED', 'Coding: cancelled')).toBe('Cancelled');
    expect(roundOutcome('NO_SHOW', null)).toBe('No-show');
    expect(roundOutcome('SCHEDULED', null)).toBeNull();
  });
});

describe('one Your move list (decision 1)', () => {
  it('gives every move its one button and puts the company’s moves apart', () => {
    const ended = app({
      id: 'ended',
      company: 'Ended',
      stage: 'TECHNICAL',
      rounds: [round({ scheduledStart: at('2026-12-04T15:00:00Z') })],
    });
    const soon = app({
      id: 'soon',
      company: 'Soon',
      stage: 'TECHNICAL',
      rounds: [round({ scheduledStart: at('2026-12-08T19:00:00Z') })],
    });
    const late = app({
      id: 'late',
      company: 'Late',
      actionOwner: 'ME',
      nextAction: 'Follow up with Sophie',
      nextActionDate: at('2026-12-02'),
    });
    const offer = app({
      id: 'offer',
      company: 'Offer Co',
      stage: 'OFFER',
      actionOwner: 'ME',
      nextAction: 'Decide on the offer',
      nextActionDate: at('2026-12-11'),
    });
    const theirs = app({
      id: 'theirs',
      company: 'Theirs',
      actionOwner: 'COMPANY',
      nextAction: 'Hear back',
      nextActionDate: at('2026-12-12'),
    });
    // The company did not answer by the day: it is the owner's to follow up.
    const silent = app({
      id: 'silent',
      company: 'Silent',
      actionOwner: 'COMPANY',
      nextAction: 'Hear back',
      nextActionDate: at('2026-12-05'),
    });
    const none = app({ id: 'none', company: 'Blank' });
    const closed = app({ id: 'closed', company: 'Gone', stage: 'REJECTED' });
    const kind = (a: ReturnType<typeof app>) =>
      applicationMove(a, now, zone).kind;
    expect(kind(ended)).toBe('result');
    expect(kind(soon)).toBe('prepare');
    expect(kind(late)).toBe('step');
    expect(kind(offer)).toBe('offer');
    expect(kind(theirs)).toBe('wait');
    expect(kind(silent)).toBe('step');
    expect(kind(none)).toBe('none');
    expect(kind(closed)).toBe('closed');
    const { mine, theirs: waiting } = splitMoves(
      [theirs, none, offer, soon, late, closed, ended, silent],
      now,
      zone,
    );
    // The urgent first (late, overdue and today), then by when; a closed one is in neither.
    expect(mine.map((r) => r.app.id)).toEqual([
      'late',
      'ended',
      'silent',
      'soon',
      'offer',
      'none',
    ]);
    expect(waiting.map((r) => r.app.id)).toEqual(['theirs']);
  });
});

describe('job steps on Home and Goal (decision 4)', () => {
  const steps = [
    app({
      id: 'mine',
      company: 'Mine',
      actionOwner: 'ME',
      nextAction: 'Send the take-home',
      nextActionDate: at('2026-12-07'),
    }),
    app({
      id: 'late',
      company: 'Late',
      actionOwner: 'ME',
      nextAction: 'Follow up',
      nextActionDate: at('2026-12-02'),
    }),
    app({
      id: 'offer',
      company: 'Offer Co',
      stage: 'OFFER',
      actionOwner: 'COMPANY',
      nextAction: null,
      nextActionDate: at('2026-12-11'),
    }),
    app({
      id: 'theirs',
      company: 'Theirs',
      actionOwner: 'COMPANY',
      nextAction: 'Hear back',
      nextActionDate: at('2026-12-07'),
    }),
    app({
      id: 'closed',
      company: 'Closed',
      stage: 'WITHDRAWN',
      actionOwner: 'ME',
      nextAction: 'Old step',
      nextActionDate: at('2026-12-07'),
    }),
  ];
  it('today: the owner’s step due today and the late ones, latest first; never the company’s or a closed one', () => {
    const list = dayJobSteps(steps, today, today);
    expect(list.map((s) => [s.app.id, s.late])).toEqual([
      ['late', 5],
      ['mine', 0],
    ]);
  });
  it('a later day: its own steps, and an offer’s answer on its day whoever owns it', () => {
    const list = dayJobSteps(steps, '2026-12-11', today);
    expect(list).toMatchObject([
      { app: { id: 'offer' }, title: 'Answer the offer', offer: true, late: 0 },
    ]);
    // A day already past shows nothing late; only today does.
    expect(dayJobSteps(steps, '2026-12-02', today)).toMatchObject([
      { app: { id: 'late' }, late: 0 },
    ]);
  });
});
