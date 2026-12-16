/**
 * The one line said when today starts to count (WI-183, the owner's ask of 2026-12-16: something
 * that makes the run worth keeping). Fixed lines filled from the count, never a model's text,
 * no score and no comparison with anyone (ADR-035). Pure and client-safe.
 */
export function cheerLine(run: number, best: number) {
  if (run <= 1) return 'Day 1. The chain starts today.';
  if (run === 2) return '2 days in a row. Come back tomorrow for three.';
  if (run === 7) return 'A full week in a row. Keep the chain going.';
  if (run % 7 === 0) return `${run / 7} weeks in a row. Keep the chain going.`;
  if (run > 3 && run >= best)
    return `${run} days in a row. None of your runs has been longer.`;
  return `${run} days in a row. Keep the chain going.`;
}
