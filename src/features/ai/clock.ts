/**
 * The clocks of a streamed model call (WI-162, ARCH-2): one to the first chunk, one between
 * chunks, one in all. Whichever runs out first aborts the request with an error named for it
 * (`NoFirstChunk`, `IdleTimeout`, `TotalTimeout`), which the ledger records as the failure.
 * Pure apart from its timers; covered by tests/ai-stream.test.ts.
 */
export function streamClock(ms: {
  first: number;
  idle: number;
  total: number;
}) {
  const controller = new AbortController();
  let reason: string | null = null;
  const stop = (name: string) => () => {
    if (reason) return;
    reason = name;
    const error = new Error(`${name} after the clock ran out`);
    error.name = name;
    controller.abort(error);
  };
  const first = setTimeout(stop('NoFirstChunk'), ms.first);
  const total = setTimeout(stop('TotalTimeout'), ms.total);
  let idle: ReturnType<typeof setTimeout> | undefined;
  return {
    signal: controller.signal,
    /** A chunk arrived: the first clock stops and the idle clock starts again. */
    beat() {
      clearTimeout(first);
      clearTimeout(idle);
      idle = setTimeout(stop('IdleTimeout'), ms.idle);
    },
    done() {
      clearTimeout(first);
      clearTimeout(idle);
      clearTimeout(total);
    },
    /** The clock that ran out, or null. */
    get reason() {
      return reason;
    },
  };
}
