/**
 * The page Rumi is opened on (WI-117): the drawer sends only the path, and the server reads
 * the record it names for the owner alone, so "this problem" or "this application" means the
 * one on screen. Also the questions Rumi suggests on each page. Covered by
 * tests/agent-page.test.ts.
 */

export type Place =
  | 'today'
  | 'plan'
  | 'roadmap'
  | 'practice'
  | 'jobs'
  | 'progress'
  | 'review'
  | 'other';
/**
 * WI-162 (audit R): what the drawer says it is looking at ("About: Clipboard Health ·
 * Applied"), and the record's state its questions follow.
 */
export type About = { label: string; upcoming?: boolean };
export type PageRef =
  | { kind: 'problem'; id: string }
  | { kind: 'application'; id: string }
  | { kind: 'roadmap'; id: string }
  | { kind: 'place'; place: Place };

const ID = /^[A-Za-z0-9_-]{8,40}$/;
const PLACES: Record<string, Place> = {
  today: 'today',
  calendar: 'plan',
  roadmap: 'roadmap',
  dsa: 'practice',
  jobs: 'jobs',
  review: 'review',
  // WI-157: the week is closed on Progress, which has questions of its own (WI-162).
  progress: 'progress',
};
/** "/dsa/abc…" is a problem, "/jobs/abc…" (and its prep pages) an application, "/roadmap/abc…" a roadmap. */
export function pageRef(path: string | null | undefined): PageRef {
  const [, first, second] = (path ?? '').split('/');
  const place = PLACES[first ?? ''] ?? 'other';
  if (
    second &&
    ID.test(second) &&
    !['drill', 'deck', 'look-back'].includes(second)
  ) {
    if (first === 'dsa') return { kind: 'problem', id: second };
    if (first === 'jobs') return { kind: 'application', id: second };
    if (first === 'roadmap') return { kind: 'roadmap', id: second };
  }
  return { kind: 'place', place };
}

const BY_PLACE: Record<Place, readonly string[]> = {
  // WI-150: the coach's four on Today and anywhere without its own questions.
  // WI-162 (Part 7): questions that show what Rumi can do, not only what it can read.
  today: [
    'What should I do now?',
    'Add a goal for tomorrow at 9',
    'Mark my current goal done',
    'I did some work. Log it for me.',
  ],
  plan: [
    'Plan tomorrow for me',
    'Where is free time this week for study?',
    'What did I study least in the last 7 days?',
    'Plan next week for me, starting Monday',
  ],
  roadmap: [
    'What should I study next on my roadmap?',
    'Which roadmap items are due for revision?',
    'Plan this week’s roadmap study for me',
    'What did I study least in the last 7 days?',
  ],
  practice: [
    'Which problem should I do next?',
    'Which problems are due for revision?',
    'Which pattern am I weakest at?',
    'Plan a practice goal for me today',
  ],
  jobs: [
    'Which application needs me next?',
    'How should I prepare for my next interview?',
    'How is my interview prep going?',
    'Plan interview prep for this week',
  ],
  progress: [
    'How is my week going?',
    'Sum up my week in two lines',
    'What did I study least this week?',
    'Plan next week for me, starting Monday',
  ],
  review: [
    'Sum up my week in two lines',
    'What did I study least this week?',
    'Plan next week for me, starting Monday',
    'Which roadmap items are due for revision?',
  ],
  other: [
    'What should I do now?',
    'Add a goal for tomorrow at 9',
    'Mark my current goal done',
    'I did some work. Log it for me.',
  ],
};
/**
 * Four questions for the page Rumi is opened on; a record's own page leads with it, and they
 * follow its state (WI-162): an application with no interview to come is not asked about one.
 */
export function promptsFor(
  ref: PageRef,
  about: About | null = null,
): readonly string[] {
  if (ref.kind === 'application' && about && !about.upcoming)
    return [
      'What should I do next for this application?',
      'Write my follow-up step',
      ...BY_PLACE.jobs.slice(0, 1),
      'How is my interview prep going?',
    ];
  if (ref.kind === 'problem')
    return [
      'Give me a hint for this problem, without the code',
      'What pattern is this problem?',
      'When should I revise this problem?',
      ...BY_PLACE.practice.slice(0, 1),
    ];
  if (ref.kind === 'application')
    return [
      'How should I prepare for this application’s next round?',
      'What should I do next for this application?',
      'Plan prep time for this interview this week',
      ...BY_PLACE.jobs.slice(0, 1),
    ];
  if (ref.kind === 'roadmap')
    return [
      'What should I study next on this roadmap?',
      'Which items here are due for revision?',
      'Plan time for this roadmap this week',
      ...BY_PLACE.roadmap.slice(1, 2),
    ];
  return BY_PLACE[ref.place];
}
