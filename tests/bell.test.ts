import { describe, expect, it } from 'vitest';
import {
  bellView,
  bellWhen,
  readRest,
  writeRest,
  type BellNote,
} from '@/features/today/bell';

/** The bell (2026-12-04): notifications and to-dos are two lists with one honest number. */
const zone = 'America/Toronto';
const now = new Date('2026-12-04T20:00:00-05:00');
const note = (id: string, readAt: Date | null = null): BellNote => ({
  id,
  title: id,
  body: '',
  scheduledFor: now,
  readAt,
});

describe('the bell', () => {
  it('counts unread notifications and the to-dos that are not resting', () => {
    const todos = [{ id: 'weekly' }, { id: 'job:1' }, { id: 'prep:2' }];
    const notes = [note('a'), note('b', now), note('c')];
    const open = { all: false, ids: new Set<string>() };
    expect(bellView({ notes, todos, rest: open })).toMatchObject({
      unread: 2,
      count: 5,
      resting: 0,
    });
    // "Not today" on one, then "Hide all for today".
    const one = bellView({
      notes,
      todos,
      rest: { all: false, ids: new Set(['job:1']) },
    });
    expect(one.todos.map((t) => t.id)).toEqual(['weekly', 'prep:2']);
    expect(one).toMatchObject({ count: 4, resting: 1 });
    const all = bellView({
      notes: notes.map((n) => ({ ...n, readAt: now })),
      todos,
      rest: { all: true, ids: new Set(['*']) },
    });
    // Everything read and everything resting: the bell shows no number.
    expect(all).toMatchObject({ count: 0, unread: 0, resting: 3 });
    // A read notification stays in the list.
    expect(all.notes).toHaveLength(3);
  });

  it('rests a to-do only for the owner’s day it was pressed on', () => {
    let cookie = writeRest(undefined, '2026-12-04', 'job:1');
    cookie = writeRest(cookie, '2026-12-04', 'weekly');
    expect(readRest(cookie, '2026-12-04')).toEqual({
      all: false,
      ids: new Set(['job:1', 'weekly']),
    });
    // Tomorrow everything waits again; a damaged or missing cookie rests nothing.
    expect(readRest(cookie, '2026-12-05').ids.size).toBe(0);
    expect(readRest('nonsense', '2026-12-04')).toEqual({
      all: false,
      ids: new Set(),
    });
    expect(
      readRest(writeRest(cookie, '2026-12-04', '*'), '2026-12-04').all,
    ).toBe(true);
    // A new day starts a new list.
    expect(writeRest(cookie, '2026-12-05', 'prep:2')).toBe('2026-12-05|prep:2');
  });

  it('says when a notification came: the time today, Yesterday, else the day', () => {
    expect(bellWhen(new Date('2026-12-04T09:12:00-05:00'), now, zone)).toBe(
      '09:12',
    );
    expect(bellWhen(new Date('2026-12-03T21:00:00-05:00'), now, zone)).toBe(
      'Yesterday 21:00',
    );
    expect(bellWhen(new Date('2026-11-30T08:05:00-05:00'), now, zone)).toMatch(
      /^Mon.*30.*08:05$/,
    );
  });
});
