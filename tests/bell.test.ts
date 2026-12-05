import { describe, expect, it } from 'vitest';
import {
  bellView,
  bellWhen,
  addCleared,
  readCleared,
  todoKey,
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
  it('counts unread notifications and the to-dos that were not cleared', () => {
    const todos = [
      { id: 'weekly', due: 1 },
      { id: 'job:1', due: 2 },
      { id: 'prep:2', due: 3 },
    ];
    const notes = [note('a'), note('b', now), note('c')];
    expect(bellView({ notes, todos, cleared: new Set() })).toMatchObject({
      unread: 2,
      count: 5,
      cleared: 0,
    });
    // "Clear" on one, then "Clear all".
    const one = bellView({ notes, todos, cleared: new Set(['job:1@2']) });
    expect(one.todos.map((t) => t.id)).toEqual(['weekly', 'prep:2']);
    expect(one).toMatchObject({ count: 4, cleared: 1 });
    const all = bellView({
      notes: notes.map((n) => ({ ...n, readAt: now })),
      todos,
      cleared: new Set(todos.map(todoKey)),
    });
    // Everything read and everything cleared: the bell shows no number.
    expect(all).toMatchObject({ count: 0, unread: 0, cleared: 3 });
    // A read notification stays in the list.
    expect(all.notes).toHaveLength(3);
  });

  it('clears one instance of a to-do: the same thing due again is a new one', () => {
    let cookie = addCleared(undefined, ['job:1@2']);
    cookie = addCleared(cookie, ['weekly@1', 'job:1@2']);
    expect(readCleared(cookie)).toEqual(new Set(['job:1@2', 'weekly@1']));
    // The follow-up comes due again on another date: it is back on the bell.
    const again = bellView({
      notes: [],
      todos: [{ id: 'job:1', due: 9 }],
      cleared: readCleared(cookie),
    });
    expect(again.count).toBe(1);
    // A missing cookie clears nothing, and the list is bounded.
    expect(readCleared(undefined).size).toBe(0);
    const many = addCleared(
      cookie,
      Array.from({ length: 200 }, (_, i) => `x:${i}@1`),
    );
    expect(readCleared(many).size).toBe(80);
    expect(readCleared(many).has('x:199@1')).toBe(true);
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
