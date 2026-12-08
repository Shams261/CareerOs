import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
vi.mock('server-only', () => ({}));
const { reads } = vi.hoisted(() => ({ reads: { count: 0 } }));
vi.mock('@/server/db', () => ({
  db: () => ({
    interviewPrepItem: {
      findMany: async () => {
        reads.count++;
        return [];
      },
    },
  }),
}));
import {
  activityNote,
  applicationMove,
  followUpVersion,
  ownerLabel,
} from '../src/features/jobs/domain';
import { InterviewMentions } from '../src/features/jobs/summary';

const src = (path: string) =>
  readFileSync(join(__dirname, '..', 'src', path), 'utf8');

/** WI-160: the Jobs fixes that are rules or markup rather than database writes. */
describe('Jobs fixes (WI-160)', () => {
  const now = new Date('2026-09-24T14:00:00Z'),
    zone = 'America/Toronto';
  const base = {
    id: 'a1',
    stage: 'TECHNICAL',
    actionOwner: 'ME',
    nextAction: null as string | null,
    nextActionDate: null as Date | null,
    rounds: [] as {
      id: string;
      title: string;
      type: string;
      status: string;
      scheduledStart: Date;
      scheduledEnd: Date | null;
      timezone: string;
    }[],
    role: 'Backend Engineer',
    lastActivityAt: new Date('2026-09-21T14:00:00Z'),
  };

  it('says a closed application once, and names the interview a move is about (D, M)', () => {
    expect(
      applicationMove({ ...base, stage: 'REJECTED' }, now, zone),
    ).toMatchObject({ title: 'Closed · Rejected', detail: '' });
    const r = {
      id: 'r1',
      title: 'System design',
      type: 'SYSTEM_DESIGN',
      status: 'SCHEDULED',
      scheduledStart: new Date('2026-09-25T14:00:00Z'),
      scheduledEnd: null,
      timezone: zone,
    };
    expect(applicationMove({ ...base, rounds: [r] }, now, zone)).toMatchObject({
      title: 'Prepare System design',
      roundId: 'r1',
    });
    // An overdue follow-up is not about the round: the row names the round after it.
    expect(
      applicationMove(
        {
          ...base,
          rounds: [r],
          nextAction: 'Send follow-up',
          nextActionDate: new Date('2026-09-22'),
        },
        now,
        zone,
      ).roundId,
    ).toBeUndefined();
  });

  it('shows an old next action’s note day first, in the page’s words, without touching other notes (L)', () => {
    expect(
      activityNote(
        'FOLLOW_UP_SET',
        'Send thank-you note · due 2026-12-09 · my action',
      ),
    ).toBe('Send thank-you note · due Wed 9 Dec · your move');
    expect(
      activityNote(
        'FOLLOW_UP_SET',
        'Wait · due 2026-12-14 · waiting on company',
      ),
    ).toBe('Wait · due Mon 14 Dec · their move');
    // The owner's own note is theirs: never rewritten.
    expect(activityNote('NOTE', 'my action plan for 2026-12-09')).toBe(
      'my action plan for 2026-12-09',
    );
    expect(activityNote('FOLLOW_UP_SET', 'due 2026-13-45')).toBe(
      'due 2026-13-45',
    );
    expect(ownerLabel('NONE')).toBe('Not set');
  });

  it('names the next action the page drew, so Done can tell it changed (O)', () => {
    const drawn = {
      nextAction: 'Email Sam',
      nextActionDate: new Date('2026-12-09'),
      actionOwner: 'ME',
    };
    expect(followUpVersion(drawn)).toBe('Email Sam|2026-12-09|ME');
    expect(followUpVersion({ ...drawn, actionOwner: 'COMPANY' })).not.toBe(
      followUpVersion(drawn),
    );
  });

  it('reads no interview mentions while Jobs is off (P)', async () => {
    reads.count = 0;
    expect(
      await InterviewMentions({
        user: { id: 'u1', jobsOn: false },
        learningTopicId: 't1',
      }),
    ).toBeNull();
    expect(reads.count).toBe(0);
    await InterviewMentions({ user: { id: 'u1' }, learningTopicId: 't1' });
    expect(reads.count).toBe(1);
    // Both pages that show them hand the owner over, so the switch decides on each.
    for (const page of [
      'app/learn/topics/[id]/page.tsx',
      'app/dsa/[id]/page.tsx',
    ])
      expect(src(page)).toMatch(/<InterviewMentions\s+user=\{user\}/);
  });

  it('keeps the markup fixes: wrapping prep items, a stage moved by its button, no squeezed rows (C, D, J, M)', () => {
    // C: a prep item's title wraps inside the card; nothing in its row refuses to shrink.
    const check = src('features/jobs/prep-check.tsx');
    expect(check).not.toContain('flex-[1_0_auto]');
    expect(check).toContain('phone:min-h-11');
    // J: choosing a stage never saves it on a focus or an arrow key; a press does. Since
    // WI-161 the stage is one menu of buttons, each a submit of its own (no select at all).
    const stage = src('features/jobs/stage-menu.tsx');
    expect(stage).not.toMatch(/requestSubmit|onChange|<select/);
    expect(stage).toMatch(/<button type="submit"/);
    // D: a row's words take the room; no column beside them.
    // Since WI-161 the row is a card: the initial, the words, the one button; on a phone
    // only the decorative chevron is hidden, never a column of words.
    const row = src('features/jobs/components.tsx');
    expect(row).toMatch(/grid-cols-\[2\.5rem_minmax\(0,1fr\)_auto\]/);
    expect(row.match(/phone:hidden/g)?.length).toBe(
      row.match(/className="text-meta phone:hidden"/g)?.length,
    );
    // H: the prep forms' link choices are not sent with the application page.
    expect(src('features/jobs/page-data.ts')).not.toMatch(/\blinks\b/);
    expect(src('features/jobs/prep-form.tsx')).toContain('useLinkOptions');
    // M: the error page sends to Home, and the two menus have their own names.
    expect(src('app/error.tsx')).toContain('Back to Home');
    const nav = src('components/navigation.tsx');
    expect(nav).toContain('aria-label="Main navigation"');
    expect(nav).toContain('aria-label="Bottom navigation"');
  });
});
