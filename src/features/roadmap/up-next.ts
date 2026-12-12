/**
 * Which row of an item list reads "Up next" (WI-167, T1-11). Pure and client-safe.
 *
 * - `started` (a roadmap's part): the first row in progress, else the first not started, as the
 *   roadmap's Continue (`nextItem`) picks.
 * - `order` (a Practice pattern's lessons): the first lesson not done that is not a reading, in
 *   the list's order; the rule of Practice's Current study (`currentStudy` in
 *   `dsa/workspace.ts`, ADR-038), so the lesson list and Practice's Next name the same lesson.
 *
 * A row that follows a Practice problem is never Up next.
 */
export type UpNextRule = 'started' | 'order';

type Row = {
  id: string;
  /** A reading (a reference, the orientation guide): read once, never Next. */
  reading: boolean;
  problem: unknown;
};
type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';

export function upNextOf<R extends Row>(
  rows: readonly R[],
  statusOf: (r: R) => Status,
  rule: UpNextRule = 'started',
): string | null {
  if (rule === 'order')
    return (
      rows.find((r) => !r.problem && !r.reading && statusOf(r) !== 'DONE')
        ?.id ?? null
    );
  return (
    (
      rows.find((r) => !r.problem && statusOf(r) === 'IN_PROGRESS') ??
      rows.find((r) => !r.problem && statusOf(r) === 'NOT_STARTED')
    )?.id ?? null
  );
}
