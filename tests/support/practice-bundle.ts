import type { Bundle } from '../../scripts/lib/roadmap-bundle';
import {
  LESSONS,
  PATTERNS,
  PROBLEMS,
  SUPPLEMENTS,
} from '../../src/features/dsa/manifest';

/**
 * The published DSA curriculum in miniature (WI-147), for the database tests and the e2e
 * journey: the 47 legacy lessons and all 219 baseline problems as the bundle had them before
 * the manifest (problems under their old patterns, nothing classified), beside one roadmap
 * that has nothing to do with DSA. Titles are made from slugs; no study text is included.
 */
const supplements = new Set(SUPPLEMENTS.map((s) => s.slug));
const legacyLessons = [...LESSONS].filter(([slug]) => !supplements.has(slug));
/** The pattern a problem was filed under before the manifest moved it. */
const legacyTopic = (pattern: string) =>
  pattern === 'Intervals'
    ? 'Greedy & Intervals'
    : pattern === 'Expand Around Center'
      ? 'Two Pointers'
      : pattern;
const title = (slug: string) => slug.replace(/-/g, ' ');
export const practiceLink = (slug: string) =>
  `https://leetcode.com/problems/${slug}/`;

export const practiceBundle: Bundle = {
  format: 'silsila-roadmap-bundle',
  version: 1,
  builtAt: '2026-10-22T08:46:08.994Z',
  roadmaps: [
    {
      title: 'DSA patterns',
      sections: [
        {
          name: 'Lessons',
          items: legacyLessons.map(([slug]) => ({
            slug,
            title: title(slug),
            kind: 'CONCEPT' as const,
            priority: 1,
          })),
        },
        {
          name: 'Problems',
          items: PROBLEMS.map(([slug, number]) => ({
            slug: `core-${slug}`,
            title: `${number}. ${title(slug)}`,
            kind: 'QUESTION' as const,
            priority: 1,
            url: practiceLink(slug),
            problemUrl: practiceLink(slug),
          })),
        },
      ],
    },
    {
      title: 'Backend engineering',
      sections: [
        {
          name: 'Basics',
          items: [
            { slug: 'caching', title: 'Caching', kind: 'CONCEPT', priority: 1 },
          ],
        },
      ],
    },
  ],
  dsa: {
    topics: PATTERNS.map((p, i) => ({ name: p.topic, ordering: i })),
    problems: PROBLEMS.map(([slug, number, , pattern]) => ({
      title: title(slug),
      problemUrl: practiceLink(slug),
      difficulty: 'MEDIUM' as const,
      topic: legacyTopic(pattern),
      notes: `LeetCode ${number} · Core list`,
    })),
  },
};
