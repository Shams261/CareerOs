/**
 * The active Target (WI-152, ADR-036). One rule, so Today, Goal and Rumi always name the same
 * one: the Target the owner chose, while it is active; else the active one whose date is
 * nearest and still to come; else an active one with no date. A Target whose date has passed
 * is never picked by itself (Today used to lead with one), and with no Target at all the day
 * is planned as before.
 *
 * Pure: dates are calendar labels (YYYY-MM-DD).
 */
type Lead = {
  id: string;
  status: string;
  targetDate: Date | null;
  priority: number;
  createdAt: Date;
};
const label = (d: Date) => d.toISOString().slice(0, 10);
const byOrder = (a: Lead, b: Lead) =>
  a.priority - b.priority || +a.createdAt - +b.createdAt;

export function leadGoal<T extends Lead>(
  goals: readonly T[],
  today: string,
  chosenId?: string | null,
): T | null {
  const active = goals.filter((g) => g.status === 'ACTIVE');
  const chosen = chosenId ? active.find((g) => g.id === chosenId) : undefined;
  if (chosen) return chosen;
  const upcoming = active
    .filter((g) => g.targetDate && label(g.targetDate) >= today)
    .sort(
      (a, b) =>
        label(a.targetDate!).localeCompare(label(b.targetDate!)) ||
        byOrder(a, b),
    );
  if (upcoming[0]) return upcoming[0];
  return active.filter((g) => !g.targetDate).sort(byOrder)[0] ?? null;
}
