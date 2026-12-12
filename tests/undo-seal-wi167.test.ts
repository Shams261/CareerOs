import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { claimUndo, sealUndo } from '../src/server/undo-seal';
import { sealed } from '../src/server/action';
import type { ActionState } from '../src/lib/action-state';

/**
 * WI-167 (the final audit's SEC-4): an Undo runs only as the server handed it out, once and
 * within fifteen minutes. A kind that creates a record needs the seal; the others check one
 * when it is sent.
 */
describe('the Undo seal', () => {
  const payload = { body: 'call the bank' };
  it('runs a sealed Undo once', () => {
    const seal = sealUndo('restore-note', payload);
    const first = claimUndo('restore-note', payload, seal);
    expect(first.ok).toBe(true);
    expect(claimUndo('restore-note', payload, seal).ok).toBe(false);
  });
  it('lets a failed Undo be pressed again', () => {
    const seal = sealUndo('restore-note', payload);
    const first = claimUndo('restore-note', payload, seal);
    if (first.ok) first.release();
    expect(claimUndo('restore-note', payload, seal).ok).toBe(true);
  });
  it('refuses a changed payload or kind, an old seal, and a creating kind with none', () => {
    const seal = sealUndo('restore-note', payload);
    expect(claimUndo('restore-note', { body: 'other' }, seal).ok).toBe(false);
    expect(claimUndo('restore-prep-item', payload, seal).ok).toBe(false);
    const old = sealUndo('restore-note', payload, Date.now() - 16 * 60_000);
    expect(claimUndo('restore-note', payload, old).ok).toBe(false);
    expect(claimUndo('restore-note', payload, undefined).ok).toBe(false);
    expect(claimUndo('restore-note', payload, 'a.b.c').ok).toBe(false);
  });
  it('still runs a removing kind built in the browser', () => {
    expect(claimUndo('remove-memory', { id: 'x' }, undefined).ok).toBe(true);
  });
  it('is added to every Undo an action answers with', () => {
    const state: ActionState = sealed<ActionState>({
      message: 'Deleted.',
      ok: true,
      undo: { kind: 'restore-note', payload },
    });
    expect(state.undo?.seal).toMatch(/^\d+\.[\w-]+\.[\w-]+$/);
    expect(claimUndo('restore-note', payload, state.undo?.seal).ok).toBe(true);
  });
});
