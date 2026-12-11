import { type Format } from '../jobs/formats';

/**
 * The weekly mix (WI-048): a small, fixed week of practice that covers the formats of
 * 2025–2026 interviews, instead of 716 items. Each row counts what this week already holds and
 * points at the next item in the owner's own material. Counts toward a plan, never a score.
 */
export const WEEKLY_MIX: readonly { format: Format; target: number }[] = [
  { format: 'CODING', target: 3 },
  { format: 'CODE_REVIEW', target: 1 },
  { format: 'DEBUGGING', target: 1 },
  { format: 'PRACTICAL', target: 1 },
  { format: 'SYSTEM_DESIGN', target: 1 },
  { format: 'BEHAVIORAL', target: 2 },
];
