import 'server-only';
/**
 * Stop (WI-162, audit U): the answers running now, by owner and question id, so the owner's
 * press stops the model call of that one question. Closing the tab is not a Stop: the answer
 * is still finished and stored (WI-121). One process serves the app (ADR-014), so the map is
 * the whole truth; a Stop that arrives after the answer ended finds nothing and changes nothing.
 */
const running = new Map<string, AbortController>();
const key = (userId: string, requestId: string) => `${userId}:${requestId}`;

/** Registers one question's run; `release` when it ends, however it ends. */
export function stoppable(userId: string, requestId: string) {
  const k = key(userId, requestId);
  const controller = new AbortController();
  running.set(k, controller);
  return {
    signal: controller.signal,
    release: () => {
      if (running.get(k) === controller) running.delete(k);
    },
  };
}

/** Stops the owner's question with this id; false when nothing of theirs is running. */
export function stopAnswer(userId: string, requestId: string) {
  const controller = running.get(key(userId, requestId));
  if (!controller) return false;
  controller.abort(new DOMException('Stopped by the owner', 'AbortError'));
  return true;
}
