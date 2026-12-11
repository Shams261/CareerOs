import { describe, expect, it } from 'vitest';
import { practiceFormats, typeLabel } from '../src/features/jobs/formats';
import { interviewTypes, label } from '../src/features/jobs/domain';
import { searchQueries } from '../src/features/prep/domain';

describe('interview formats (WI-047)', () => {
  it('names every round type, keeping the older ones as round titles always read', () => {
    for (const t of interviewTypes) expect(typeLabel[t]).toBeTruthy();
    for (const t of [
      'RECRUITER',
      'ASSESSMENT',
      'CODING',
      'SYSTEM_DESIGN',
      'BEHAVIORAL',
      'HIRING_MANAGER',
      'FINAL',
      'OTHER',
    ] as const)
      expect(typeLabel[t]).toBe(label(t));
    expect(typeLabel.AI_ASSISTED).toBe('AI-assisted coding');
    expect(practiceFormats.every((f) => interviewTypes.includes(f))).toBe(true);
  });

  it('searches the formats of the loop with generic words only', () => {
    const q = searchQueries({
      company: 'Stripe',
      role: 'Software Engineer',
      roundTypes: ['CODING', 'DEBUGGING', 'CODE_REVIEW'],
    });
    expect(q).toContain(
      'Stripe Software Engineer debugging bug squash interview questions',
    );
    expect(q).toContain(
      'Stripe Software Engineer code review interview questions',
    );
  });
});
