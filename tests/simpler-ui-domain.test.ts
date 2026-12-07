import { describe, expect, it } from 'vitest';
import { CONFIDENCE_WORD, confidenceWord } from '../src/features/dsa/words';
import { STATUS_FILTERS } from '../src/features/dsa/domain';
import { BANNED_WORDS } from '../src/lib/copy';

describe('WI-063 plain words', () => {
  it('says how sure the owner is instead of a colour', () => {
    expect(confidenceWord('RED')).toBe('Shaky');
    expect(confidenceWord('YELLOW')).toBe('Okay');
    expect(confidenceWord('GREEN')).toBe('Solid');
  });

  // WI-155 (the owner's brief of 2026-12-06): Practice no longer shows Shaky, Okay or Solid,
  // so its one filter is solved or not and a revision due; it still never says a colour.
  it('filters Practice in plain words, never a colour', () => {
    expect(Object.values(STATUS_FILTERS)).toEqual([
      'Any status',
      'Not solved',
      'Solved',
      'Revision due',
    ]);
    for (const word of Object.values(STATUS_FILTERS))
      expect(word).not.toMatch(/red|yellow|green/i);
  });

  it('keeps the words out of the banned list', () => {
    for (const word of Object.values(CONFIDENCE_WORD))
      expect(
        BANNED_WORDS.some((b) => word.toLowerCase().includes(b.toLowerCase())),
      ).toBe(false);
  });
});
