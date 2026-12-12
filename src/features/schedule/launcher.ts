import { blockResolution, type BlockLike } from './row';
/**
 * What is on now or next (WI-020), Today's launcher rule. It lives here since WI-162 so Rumi's
 * `get_goals` reads the same rule as Home without importing Today; Today re-exports it.
 * Covered by tests/today-domain.test.ts.
 */
export type RunningLike = {
  id: string;
  startedAt: Date;
  category: string;
  taskId: string | null;
  title: string | null;
  /** The session's notes, for the intention line on the launcher (WI-060). */
  notes?: string | null;
};

const ELIGIBLE = ['PLANNED', 'IN_PROGRESS'];

export type LauncherState =
  | { kind: 'running'; session: RunningLike; block: BlockLike | null }
  | { kind: 'current'; block: BlockLike; next: BlockLike | null }
  | { kind: 'next'; block: BlockLike }
  | { kind: 'reconcile'; blocks: BlockLike[] }
  | { kind: 'done' };

const byStart = (a: BlockLike, b: BlockLike) =>
  +a.plannedStart - +b.plannedStart || a.id.localeCompare(b.id);
/** Past blocks still waiting for a decision: not completed, skipped or cancelled. */
const unresolved = (blocks: BlockLike[], now: Date) =>
  blocks
    .filter((b) => ELIGIBLE.includes(b.status) && b.plannedEnd <= now)
    .sort(byStart);

/**
 * What the launcher shows, in priority order: a running session (from the session record),
 * the eligible block covering now (earliest start, then id), the next eligible block,
 * earlier blocks that need an update, else nothing left.
 */
export function launcherState(
  blocks: BlockLike[],
  running: RunningLike | null,
  now: Date,
): LauncherState {
  if (running)
    return {
      kind: 'running',
      session: running,
      block: blocks.find((b) => b.id === running.taskId) ?? null,
    };
  const eligible = blocks.filter((b) => ELIGIBLE.includes(b.status));
  // WI-167 (the final audit's T1-7): a goal that is on now leads over one that was paused;
  // the paused one keeps its Resume on its row. Only when every goal on now is paused does the
  // paused one lead.
  const covering = eligible
    .filter((b) => b.plannedStart <= now && b.plannedEnd > now)
    .sort(byStart);
  const current =
    covering.find((b) => blockResolution(b, now) !== 'paused') ?? covering[0];
  const upcoming = eligible.filter((b) => b.plannedStart > now).sort(byStart);
  if (current)
    return {
      kind: 'current',
      block: current,
      next: nextAfter(eligible, current.id, now),
    };
  if (upcoming[0]) return { kind: 'next', block: upcoming[0] };
  const pending = unresolved(blocks, now);
  if (pending.length) return { kind: 'reconcile', blocks: pending };
  return { kind: 'done' };
}

/**
 * The goal after the one in hand (WI-167, T1-7): another goal that is on now and not paused,
 * else the next to start. A goal already on is never skipped for a later one.
 */
export function nextAfter<B extends BlockLike>(
  blocks: B[],
  exceptId: string | null,
  now: Date,
): B | null {
  return (
    blocks
      .filter(
        (b) =>
          ELIGIBLE.includes(b.status) &&
          b.id !== exceptId &&
          b.plannedEnd > now &&
          (b.plannedStart > now || blockResolution(b, now) !== 'paused'),
      )
      .sort(byStart)[0] ?? null
  );
}
