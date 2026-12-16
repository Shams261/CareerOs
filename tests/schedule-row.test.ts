import { describe, it, expect } from 'vitest';
import {
  blockResolution,
  recordedMinutes,
  rowMeta,
  type RowBlock,
} from '../src/features/schedule/row';
import { localInstant } from '../src/lib/time';

const zone = 'America/Toronto';
const at = (time: string, day = '2026-10-22') => localInstant(day, time, zone);
const now = at('12:00');
const block = (over: Partial<RowBlock> = {}): RowBlock => ({
  id: 'b1',
  title: 'Reading',
  category: 'PERSONAL',
  status: 'PLANNED',
  plannedStart: at('07:00'),
  plannedEnd: at('07:45'),
  interviewRoundId: null,
  sessions: [],
  ...over,
});
const session = (start: string, end: string | null, id = 's1') => ({
  id,
  startedAt: at(start),
  endedAt: end ? at(end) : null,
});

describe('rowMeta', () => {
  it('reads the recorded length for a done block and "Completed" without a session', () => {
    expect(
      rowMeta(
        block({ status: 'COMPLETED', sessions: [session('07:00', '07:45')] }),
        null,
        now,
        zone,
      ),
    ).toBe('45 min recorded');
    expect(rowMeta(block({ status: 'COMPLETED' }), null, now, zone)).toBe(
      'Done',
    );
  });
  it('names the past states and the skip reason', () => {
    expect(rowMeta(block(), null, now, zone)).toBe(
      'Time passed, nothing recorded',
    );
    expect(
      rowMeta(
        block({ sessions: [session('07:00', '07:20')] }),
        null,
        now,
        zone,
      ),
    ).toBe('20 min recorded');
    expect(
      rowMeta(
        block({ status: 'SKIPPED', skipReason: 'travel' }),
        null,
        now,
        zone,
      ),
    ).toBe('Skipped: travel');
    expect(rowMeta(block({ status: 'SKIPPED' }), null, now, zone)).toBe(
      'Skipped',
    );
  });
  it('shows the context and the end for a block covering now, the length for one ahead', () => {
    expect(
      rowMeta(
        block({
          plannedStart: at('11:30'),
          plannedEnd: at('12:30'),
          description: 'Two pointers',
        }),
        null,
        now,
        zone,
      ),
    ).toBe('Two pointers · Until 12:30 PM');
    expect(
      rowMeta(
        block({
          plannedStart: at('17:00'),
          plannedEnd: at('18:00'),
          category: 'DSA',
        }),
        null,
        now,
        zone,
      ),
    ).toBe('1h');
    expect(
      rowMeta(
        block({ plannedStart: at('17:00'), plannedEnd: at('17:45') }),
        { company: 'Example Labs' },
        now,
        zone,
      ),
    ).toBe('Example Labs · 45 min');
  });
  it('counts a running session up to now and says "under a minute" only once it ended', () => {
    const running = block({
      status: 'IN_PROGRESS',
      plannedStart: at('11:00'),
      plannedEnd: at('13:00'),
      sessions: [session('11:40', null)],
    });
    expect(recordedMinutes(running, now)).toBe(20);
    expect(rowMeta(running, null, now, zone)).toBe('Until 1:00 PM');
    expect(
      rowMeta(
        block({ sessions: [session('07:00', '07:00')] }),
        null,
        now,
        zone,
      ),
    ).toBe('under a minute recorded');
  });
  it('handles a block that crosses midnight', () => {
    const b = block({
      plannedStart: at('23:00'),
      plannedEnd: at('01:00', '2026-10-23'),
    });
    expect(blockResolution(b, now)).toBe('upcoming');
    expect(rowMeta(b, null, now, zone)).toBe('2h');
  });
});

describe('WI-183: a goal’s time as a range, and no kind of work on its line', () => {
  it('says the AM or PM once when start and end share it', async () => {
    const { clockRange } = await import('../src/lib/time');
    const zone = 'America/Toronto';
    const at = (t: string) => new Date(`2026-12-16T${t}:00-05:00`);
    expect(clockRange(at('19:45'), at('20:15'), zone)).toBe('7:45 – 8:15 PM');
    expect(clockRange(at('11:30'), at('12:15'), zone)).toBe(
      '11:30 AM – 12:15 PM',
    );
    expect(clockRange(at('09:00'), at('09:00'), zone)).toBe('9:00 AM');
  });
  it('keeps the owner’s note and the company, never the category', () => {
    const zone = 'America/Toronto';
    const now = new Date('2026-12-16T12:00:00-05:00');
    const block = {
      title: 'Behavioural interview',
      category: 'Other',
      description: '',
      status: 'PLANNED',
      plannedStart: new Date('2026-12-16T19:45:00-05:00'),
      plannedEnd: new Date('2026-12-16T20:15:00-05:00'),
      skipReason: null,
      sessions: [],
    };
    expect(rowMeta(block as never, null, now, zone)).toBe('30 min');
    expect(
      rowMeta(
        { ...block, description: 'STAR stories' } as never,
        null,
        now,
        zone,
      ),
    ).toBe('STAR stories · 30 min');
  });
});
