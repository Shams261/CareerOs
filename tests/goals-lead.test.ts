import { describe, expect, it } from 'vitest';
import { leadGoal } from '../src/features/goals/lead';

/**
 * The active Target (WI-152): one rule for Today, Goal and Rumi. Before it, Today led with the
 * goal of the earliest date, which was one that had already passed.
 */
describe('the active Target', () => {
  const TODAY = '2026-12-04';
  const goal = (
    id: string,
    targetDate: string | null,
    extra: Partial<{
      status: string;
      priority: number;
      createdAt: string;
    }> = {},
  ) => ({
    id,
    status: extra.status ?? 'ACTIVE',
    targetDate: targetDate ? new Date(targetDate) : null,
    priority: extra.priority ?? 2,
    createdAt: new Date(extra.createdAt ?? '2026-10-01T00:00:00Z'),
  });

  it('is the nearest upcoming one, never one whose date has passed', () => {
    const goals = [
      goal('passed', '2026-11-15'),
      goal('offer', '2026-12-31'),
      goal('later', '2027-03-01'),
      goal('undated', null, { priority: 1 }),
    ];
    expect(leadGoal(goals, TODAY)?.id).toBe('offer');
    // A date that is today is still to come.
    expect(leadGoal([goal('today', TODAY), ...goals], TODAY)?.id).toBe('today');
  });

  it('is the one the owner chose, while it is active', () => {
    const goals = [
      goal('offer', '2026-12-31'),
      goal('later', '2027-03-01'),
      goal('passed', '2026-11-15'),
      goal('done', '2026-12-10', { status: 'COMPLETED' }),
    ];
    expect(leadGoal(goals, TODAY, 'later')?.id).toBe('later');
    // The owner may keep working toward a date that has passed: it is their choice.
    expect(leadGoal(goals, TODAY, 'passed')?.id).toBe('passed');
    // A choice that is no longer active, or no longer there, falls back to the rule.
    expect(leadGoal(goals, TODAY, 'done')?.id).toBe('offer');
    expect(leadGoal(goals, TODAY, 'gone')?.id).toBe('offer');
  });

  it('falls back to a target without a date, then to none', () => {
    const undated = [
      goal('second', null, { priority: 2, createdAt: '2026-10-02T00:00:00Z' }),
      goal('first', null, { priority: 1 }),
      goal('passed', '2026-11-15'),
    ];
    expect(leadGoal(undated, TODAY)?.id).toBe('first');
    // Only passed or closed targets: none leads, and the day is planned as before.
    expect(leadGoal([goal('passed', '2026-11-15')], TODAY)).toBeNull();
    expect(
      leadGoal([goal('archived', '2026-12-31', { status: 'ARCHIVED' })], TODAY),
    ).toBeNull();
    expect(leadGoal([], TODAY)).toBeNull();
  });

  it('breaks a tie on the date by priority, then by age', () => {
    const goals = [
      goal('b', '2026-12-31', { priority: 2 }),
      goal('a', '2026-12-31', { priority: 1 }),
      goal('c', '2026-12-31', {
        priority: 1,
        createdAt: '2026-11-01T00:00:00Z',
      }),
    ];
    expect(leadGoal(goals, TODAY)?.id).toBe('a');
  });
});
