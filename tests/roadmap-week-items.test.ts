import { describe, expect, it } from 'vitest';
import {
  initialItem,
  kindBadge,
  linkTitle,
  neighbourSections,
  nextSectionWithMatch,
  scopeLines,
  weekSection,
  type PaneRow,
} from '@/features/roadmap/week-items-domain';

const row = (
  id: string,
  section: string,
  status: PaneRow['status'] = 'NOT_STARTED',
  shown = true,
): PaneRow => ({ id, section, status, shown });
const rows = [
  row('a', 'Week 1', 'DONE'),
  row('b', 'Week 1', 'IN_PROGRESS'),
  row('c', 'Week 1'),
  row('d', 'Week 2', 'NOT_STARTED', false),
  row('e', 'Week 2'),
];

describe('initialItem (WI-084, kept by WI-088)', () => {
  it('prefers the hash, then the section asked for, then Continue, then the first shown row', () => {
    expect(initialItem(rows, { hash: 'e', section: 'Week 1', next: 'b' })).toBe(
      'e',
    );
    expect(
      initialItem(rows, { hash: 'zz', section: 'Week 2', next: 'b' }),
    ).toBe('e');
    expect(
      initialItem(rows, { hash: null, section: 'Week 1', next: 'e' }),
    ).toBe('b');
    expect(initialItem(rows, { hash: null, section: 'Nope', next: 'c' })).toBe(
      'c',
    );
    expect(initialItem(rows, { hash: null, section: null, next: null })).toBe(
      'a',
    );
    expect(initialItem([], { hash: null, section: null, next: null })).toBe(
      null,
    );
  });
  it('skips a Continue item the filter hides', () => {
    expect(initialItem(rows, { hash: null, section: null, next: 'd' })).toBe(
      'a',
    );
  });
  it('opens a finished section on its first item', () => {
    expect(
      initialItem([row('x', 'S', 'DONE'), row('y', 'S', 'DONE')], {
        hash: null,
        section: 'S',
        next: null,
      }),
    ).toBe('x');
  });
});

describe('the task card (WI-085)', () => {
  it('splits scope into lines by newline, middle dot or a long comma list', () => {
    expect(scopeLines('A, B\nC · D')).toEqual(['A, B', 'C', 'D']);
    expect(
      scopeLines(
        'Methods, status codes, headers, content negotiation, conditional requests, ETag',
      ),
    ).toEqual([
      'Methods',
      'status codes',
      'headers',
      'content negotiation',
      'conditional requests',
      'ETag',
    ]);
    expect(
      scopeLines('Signal: Counting, de-duplication, O(1) lookup.'),
    ).toEqual(['Signal: Counting, de-duplication, O(1) lookup.']);
    expect(scopeLines('')).toEqual([]);
  });
  it('badges a reference by its kind and names a problem link', () => {
    expect(kindBadge('Video channel: find matching lecture')).toBe('VIDEO');
    expect(kindBadge('Official documentation')).toBe('DOCS');
    expect(kindBadge('Protocol standard')).toBe('SPEC');
    expect(kindBadge('Security guidance')).toBe('DOCS');
    expect(kindBadge(undefined)).toBe('LINK');
    expect(linkTitle('https://leetcode.com/problems/two-sum/')).toBe(
      'Open on LeetCode',
    );
    expect(linkTitle('https://example.org/x')).toBe('Open link');
    expect(linkTitle('not a url')).toBe('Open link');
  });
});

describe('the roadmap as weeks (WI-088)', () => {
  const sections = ['Week 1', 'Week 2', 'Week 3'];
  it('shows the section asked for, else the first with a match under a filter, else the current, else the first', () => {
    const input = { asked: null, filtered: false, rows, current: 'Week 2' };
    expect(weekSection(sections, { ...input, asked: 'Week 3' })).toBe('Week 3');
    expect(weekSection(sections, { ...input, asked: 'Nope' })).toBe('Week 2');
    expect(weekSection(sections, input)).toBe('Week 2');
    expect(weekSection(sections, { ...input, current: null })).toBe('Week 1');
    expect(weekSection([], { ...input, current: null })).toBeNull();
  });
  it('opens the first week with a shown row while a filter is on, unless a section is named', () => {
    const only2 = rows.map((r) => ({ ...r, shown: r.section === 'Week 2' }));
    expect(
      weekSection(sections, {
        asked: null,
        filtered: true,
        rows: only2,
        current: 'Week 1',
      }),
    ).toBe('Week 2');
    expect(
      weekSection(sections, {
        asked: 'Week 1',
        filtered: true,
        rows: only2,
        current: null,
      }),
    ).toBe('Week 1');
    // Nothing matches anywhere: the current week, so the page can say so.
    expect(
      weekSection(sections, {
        asked: null,
        filtered: true,
        rows: rows.map((r) => ({ ...r, shown: false })),
        current: 'Week 3',
      }),
    ).toBe('Week 3');
  });
  it('finds the next week with a match, wrapping round, for the filtered count (WI-089)', () => {
    const only2 = rows.map((r) => ({ ...r, shown: r.section === 'Week 2' }));
    expect(nextSectionWithMatch(sections, only2, 'Week 1')).toBe('Week 2');
    expect(nextSectionWithMatch(sections, only2, 'Week 3')).toBe('Week 2');
    expect(nextSectionWithMatch(sections, only2, 'Week 2')).toBeNull();
    expect(nextSectionWithMatch(sections, rows, null)).toBe('Week 1');
    expect(
      nextSectionWithMatch(
        sections,
        rows.map((r) => ({ ...r, shown: false })),
        'Week 1',
      ),
    ).toBeNull();
  });
  it('names the weeks before and after', () => {
    expect(neighbourSections(sections, 'Week 2')).toEqual({
      prev: 'Week 1',
      next: 'Week 3',
    });
    expect(neighbourSections(sections, 'Week 1').prev).toBeNull();
    expect(neighbourSections(sections, 'Week 3').next).toBeNull();
    expect(neighbourSections(sections, null)).toEqual({
      prev: null,
      next: null,
    });
  });
});
