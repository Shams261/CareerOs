import 'server-only';
/**
 * Stop (WI-162, audit U): the answers running now, by owner and question id, so the owner's
 * press stops the model call of that one question. Closing the tab is not a Stop: the answer
 * is still finished and stored (WI-121). One process serves the app (ADR-014).
 *
 * WI-167 (audit T2-3): the registry lives on `globalThis`, never in this module's scope. The
 * ask route (`/api/rumi/ask`, the server layer) and the Stop server action (imported from the
 * chat, the action layer) are bundled as two copies of this module, each with its own scope:
 * the build held two `new Map()`, so the Stop never found the run. A Stop that arrives before
 * its run is registered is kept for a moment and stops the run as it starts; one that arrives
 * after the answer ended finds nothing and changes nothing.
 */
type Registry = {
  running: Map<string, AbortController>;
  /** Stops pressed before their run was registered, with when they were pressed. */
  early: Map<string, number>;
};
const KEY = Symbol.for('silsila.rumi.stops');
const shared = globalThis as typeof globalThis & { [KEY]?: Registry };
const registry = (): Registry =>
  (shared[KEY] ??= { running: new Map(), early: new Map() });
/** How long a Stop pressed before its run started still stops it. */
export const EARLY_STOP_MS = 30_000;
const key = (userId: string, requestId: string) => `${userId}:${requestId}`;
const reason = () => new DOMException('Stopped by the owner', 'AbortError');

/** Registers one question's run; `release` when it ends, however it ends. */
export function stoppable(userId: string, requestId: string, now = Date.now()) {
  const { running, early } = registry();
  const k = key(userId, requestId);
  const controller = new AbortController();
  running.set(k, controller);
  const pressed = early.get(k);
  early.delete(k);
  if (pressed !== undefined && now - pressed < EARLY_STOP_MS)
    controller.abort(reason());
  return {
    signal: controller.signal,
    release: () => {
      if (running.get(k) === controller) running.delete(k);
    },
  };
}

/**
 * Stops the owner's question with this id; false when nothing of theirs is running (the press
 * is then kept for `EARLY_STOP_MS`, in case its run has not started yet).
 */
export function stopAnswer(
  userId: string,
  requestId: string,
  now = Date.now(),
) {
  const { running, early } = registry();
  const k = key(userId, requestId);
  const controller = running.get(k);
  if (controller) {
    controller.abort(reason());
    return true;
  }
  for (const [old, at] of early)
    if (now - at >= EARLY_STOP_MS) early.delete(old);
  early.set(k, now);
  return false;
}
