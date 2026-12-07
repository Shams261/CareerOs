import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('server-only', () => ({}));
// The owner is signed in, and every read of the database fails (a pooler timeout, a missing
// table): the streak cannot be read.
vi.mock('@/server/db', () => ({
  owner: async () => ({
    id: 'u1',
    timezone: 'America/Toronto',
    practiceOn: true,
    jobsOn: true,
  }),
  db: () => {
    throw Object.assign(new Error('relation "StreakRepair" does not exist'), {
      code: 'P2021',
    });
  },
}));
import { StreakChip } from '../src/features/streak/chip';
import { streakOrNull } from '../src/features/streak/service';
import { QuietBoundary } from '../src/components/quiet-boundary';

/**
 * WI-156 (ARCH-1): the streak is in the header of every page and in Rumi's brief. One failed
 * read used to show "Silsila could not be loaded" on every page; now the chip and the brief go
 * without it and the page stays.
 */
describe('a failed streak read leaves the page (WI-156, ARCH-1)', () => {
  it('the header’s chip renders nothing and the brief has no streak, logged by name only', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await StreakChip()).toBeNull();
    expect(await streakOrNull({ id: 'u1', timezone: 'America/Toronto' })).toBe(
      null,
    );
    // Logged by class and code, never by its text.
    expect(log).toHaveBeenCalledWith('[streak] read failed', 'Error', 'P2021');
    expect(JSON.stringify(log.mock.calls)).not.toContain('StreakRepair');
    log.mockRestore();
  });

  it('a part that fails shows its fallback, nothing by default, and the rest stays', () => {
    expect(QuietBoundary.getDerivedStateFromError()).toEqual({ failed: true });
    const part = new QuietBoundary({ name: 'Streak', children: 'chip' });
    expect(part.render()).toBe('chip');
    part.state = { failed: true };
    expect(part.render()).toBeNull();
    const section = new QuietBoundary({
      name: 'Your season',
      children: 'grid',
      fallback: 'This part couldn’t load.',
    });
    section.state = { failed: true };
    expect(section.render()).toBe('This part couldn’t load.');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    section.componentDidCatch(new TypeError('secret detail'));
    expect(log).toHaveBeenCalledWith('Your season failed', 'TypeError');
    log.mockRestore();
  });

  it('the layout puts the chip and Rumi’s brief each behind a boundary of their own', () => {
    const layout = readFileSync('src/app/layout.tsx', 'utf8');
    expect(layout).toMatch(
      /<QuietBoundary name="Streak">\s*<Suspense fallback=\{null\}>\s*<StreakChip \/>/,
    );
    expect(layout).toMatch(
      /<QuietBoundary name="Rumi">\s*<Suspense fallback=\{null\}>\s*<RumiWithBrief /,
    );
    // Neither reads the streak in a way that can throw.
    expect(layout).not.toMatch(/\bstreakFor\(/);
  });
});
