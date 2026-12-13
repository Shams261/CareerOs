import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { claimUndo, markFresh, sealUndo } from '../src/server/undo-seal';

/** WI-169: an Undo from before Start fresh cannot bring back part of the cleared stretch. */
describe('Undo after Start fresh', () => {
  const t0 = 1_800_000_000_000;
  it('refuses a seal handed out before the press, and takes one handed out after', () => {
    const user = `u-${Math.random()}`;
    const before = sealUndo('restore-note', { id: 'n1' }, t0);
    markFresh(user, t0 + 1000);
    expect(
      claimUndo('restore-note', { id: 'n1' }, before, t0 + 2000, user).ok,
    ).toBe(false);
    const after = sealUndo('restore-note', { id: 'n2' }, t0 + 3000);
    expect(
      claimUndo('restore-note', { id: 'n2' }, after, t0 + 4000, user).ok,
    ).toBe(true);
  });
  it('refuses an unsealed removing Undo for fifteen minutes after the press', () => {
    const user = `u-${Math.random()}`;
    markFresh(user, t0);
    expect(
      claimUndo('remove-note', { id: 'n' }, undefined, t0 + 60_000, user).ok,
    ).toBe(false);
    expect(
      claimUndo('remove-note', { id: 'n' }, undefined, t0 + 16 * 60_000, user)
        .ok,
    ).toBe(true);
  });
  it('leaves another owner alone', () => {
    markFresh('someone', t0);
    const seal = sealUndo('restore-note', { id: 'x' }, t0 - 1000);
    expect(claimUndo('restore-note', { id: 'x' }, seal, t0, 'another').ok).toBe(
      true,
    );
  });
});
