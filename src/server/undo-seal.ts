import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * The Undo seal (WI-167, the final audit's SEC-4). An Undo travels to the browser as its kind
 * and payload; before this, any kind and payload sent back ran, so a re-created note or prep
 * item could be made again and again. Now the server seals what it hands out: an HMAC over the
 * kind, the payload, an expiry and a nonce, with a key that lives only in this process. A sealed
 * Undo runs once, within fifteen minutes; a restart forgets the key, which only ends the Undos
 * still on screen. The kinds that create a record need a seal; the rest check one when sent.
 */
// One key and one list per process: the build bundles this module more than once (an action
// called from a client component sits in another layer than a page's), so they live on
// `globalThis`, as Rumi's stop registry does (WI-167, T2-3).
type SealState = {
  key: Buffer;
  used: Map<string, number>;
  fresh?: Map<string, number>;
};
const shared = globalThis as typeof globalThis & {
  [k: symbol]: SealState | undefined;
};
const SLOT = Symbol.for('silsila.undo.seal');
const state: SealState = (shared[SLOT] ??= {
  key: randomBytes(32),
  used: new Map(),
});
const KEY = state.key;
const used = state.used;
/** WI-169: when each owner last pressed Start fresh, in this process. */
const fresh = (state.fresh ??= new Map<string, number>());
const TTL_MS = 15 * 60_000;

/** The kinds that create a record again (or add rows) and so must run once only. */
const CREATING_UNDO = new Set([
  'restore-note',
  'restore-prep-item',
  'restore-memory',
  'restore-priority',
  'restore-card',
  'restore-block',
  'restore-roadmap-item',
  'restore-reminder',
  'restore-answer',
  'restore-stage',
  'restore-follow-up',
  'restore-week-goal',
  'restore-round-status',
]);

const mac = (kind: string, payload: unknown, exp: number, nonce: string) =>
  createHmac('sha256', KEY)
    .update(`${kind}\n${JSON.stringify(payload ?? null)}\n${exp}\n${nonce}`)
    .digest('base64url');

/** The seal for one Undo handed to the browser. */
export function sealUndo(kind: string, payload: unknown, now = Date.now()) {
  const exp = now + TTL_MS;
  const nonce = randomBytes(12).toString('base64url');
  return `${exp}.${nonce}.${mac(kind, payload, exp, nonce)}`;
}

/**
 * Checks a seal and claims it. Returns a release function (call it when the Undo failed, so
 * the owner can press it again), or the reason it is refused.
 */
export function claimUndo(
  kind: string,
  payload: unknown,
  seal: string | undefined,
  now = Date.now(),
  userId?: string,
): { ok: true; release: () => void } | { ok: false } {
  // WI-169: an Undo handed out before the owner's last Start fresh would bring back part of
  // the stretch that was cleared. A sealed one says when it was handed out; an unsealed one
  // cannot, so it is refused while any Undo from before the press could still be on screen.
  const freshAt = userId ? fresh.get(userId) : undefined;
  const recent = freshAt !== undefined && now - freshAt < TTL_MS;
  if (!seal) return CREATING_UNDO.has(kind) || recent ? { ok: false } : free;
  const [expText, nonce, given] = seal.split('.');
  const exp = Number(expText);
  if (!nonce || !given || !Number.isFinite(exp) || exp < now)
    return { ok: false };
  if (freshAt !== undefined && exp - TTL_MS <= freshAt) return { ok: false };
  const want = Buffer.from(mac(kind, payload, exp, nonce));
  const got = Buffer.from(given);
  if (want.length !== got.length || !timingSafeEqual(want, got))
    return { ok: false };
  for (const [n, e] of used) if (e < now) used.delete(n);
  if (used.has(nonce)) return { ok: false };
  used.set(nonce, exp);
  return { ok: true, release: () => used.delete(nonce) };
}
const free = { ok: true as const, release: () => undefined };

/** WI-169: Start fresh was pressed; every Undo handed out before now is refused. */
export function markFresh(userId: string, now = Date.now()) {
  fresh.set(userId, now);
}
