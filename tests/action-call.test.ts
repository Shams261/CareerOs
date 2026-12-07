import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { notFound, redirect } from 'next/navigation';
import { callAction, NOT_SAVED_OFFLINE } from '../src/components/action-call';
import type { ActionState } from '../src/lib/action-state';

/**
 * WI-154 (ARCH-5): a press whose request never reaches the server, or never comes back, is
 * said beside the button. Before, the rejected call took the whole page down to the error
 * page, which then said nothing was lost although the answer was not saved.
 */
describe('a form action that fails on its way (WI-154)', () => {
  const form = () => {
    const f = new FormData();
    f.set('requestId', '4a7c2a43-5a2e-4f7a-9d55-0a4ef0b8b8a1');
    return f;
  };

  it('answers a dropped request as not saved, in the shared shape, and keeps the form', async () => {
    let seen: FormData | null = null;
    const offline = async (
      _: ActionState,
      f: FormData,
    ): Promise<ActionState> => {
      seen = f;
      throw new TypeError('Failed to fetch');
    };
    const sent = form();
    const result = await callAction(offline, { message: '' }, sent);
    expect(result).toEqual({ ok: false, message: NOT_SAVED_OFFLINE });
    expect(NOT_SAVED_OFFLINE).toBe('Not saved: no connection. Try again.');
    // The same fields went out, the request id with them, so a retry is deduplicated.
    expect(seen).toBe(sent);
    expect(sent.get('requestId')).toBe('4a7c2a43-5a2e-4f7a-9d55-0a4ef0b8b8a1');
    // A rejection that is not an Error at all is the same failure.
    await expect(
      callAction(() => Promise.reject('aborted'), { message: '' }, form()),
    ).resolves.toEqual({ ok: false, message: NOT_SAVED_OFFLINE });
  });

  it('passes an answer through unchanged, a refusal included', async () => {
    const saved: ActionState = { ok: true, message: 'Saved.' };
    await expect(
      callAction(async () => saved, { message: '' }, form()),
    ).resolves.toBe(saved);
    const refused: ActionState = { ok: false, message: 'Pick a later day.' };
    await expect(
      callAction(async () => refused, { message: '' }, form()),
    ).resolves.toBe(refused);
  });

  it('lets Next’s redirect and not-found through, as unstable_rethrow does', async () => {
    await expect(
      callAction(
        async () => redirect('/focus?block=b1'),
        { message: '' },
        form(),
      ),
    ).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT'),
    });
    await expect(
      callAction(async () => notFound(), { message: '' }, form()),
    ).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK;404'),
    });
  });

  it('is how every ActionForm calls its action, and a press before hydration never sends a GET', () => {
    const source = readFileSync('src/components/action-form.tsx', 'utf8');
    expect(source).toMatch(/await callAction\(action, previous, form\)/);
    expect(source).not.toMatch(/await action\(previous, form\)/);
    // A native submit before hydration posts: its fields never land in the address.
    expect(source).toMatch(/<form\s[^>]*method="post"/);
  });
});
