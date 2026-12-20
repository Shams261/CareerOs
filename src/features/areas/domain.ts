/**
 * Practice and Jobs as optional areas (WI-153). Each has a switch on the owner's row
 * (`User.practiceOn`, `User.jobsOn`); off hides the area everywhere it shows, and nothing is
 * ever deleted or changed by a switch. Pure and client-safe (no Zod): the navigation, the
 * command bar, the bell and Rumi all ask the same questions here.
 */
export type Areas = { practice: boolean; jobs: boolean };
/** The owner row's two switches; a row read before WI-153 has neither, so both are on. */
export type AreaFlags = {
  practiceOn?: boolean | null;
  jobsOn?: boolean | null;
};

export const ALL_AREAS: Areas = { practice: true, jobs: true };

/** The areas that are on for this owner. */
export const areasOf = (user?: AreaFlags | null): Areas => ({
  practice: user?.practiceOn !== false,
  jobs: user?.jobsOn !== false,
});

/** Each area's route and its words in Settings and on its own page while off. */
export const AREAS = {
  practice: {
    href: '/dsa',
    label: 'Practice',
    context: 'Coding problems, patterns and revision',
  },
  jobs: {
    href: '/jobs',
    label: 'Jobs',
    context: 'Applications, interview rounds and prep',
  },
} as const;
export type AreaKey = keyof typeof AREAS;

const under = (href: string, root: string) =>
  href === root ||
  href.startsWith(`${root}/`) ||
  href.startsWith(`${root}?`) ||
  href.startsWith(`${root}#`);

/** Whether a link may be shown: never into an area that is off. */
export const hrefShown = (href: string | null | undefined, a: Areas) =>
  !href ||
  !(
    (!a.practice && under(href, AREAS.practice.href)) ||
    (!a.jobs && under(href, AREAS.jobs.href))
  );

/** The menu in its order (WI-152). */
const MENU = [
  '/today',
  '/calendar',
  '/dsa',
  // Roadmap under Practice, Progress under both (WI-184, the owner's order of 2026-12-20).
  '/roadmap',
  '/progress',
  '/jobs',
  '/rumi',
  '/settings',
] as const;
type MenuHref = (typeof MENU)[number];

/**
 * The places the navigation lists. The phone bar holds Home, Goal, Practice and Progress;
 * with Practice off, Roadmap takes Practice's slot, so the bar keeps four places and More.
 */
export function navPlaces(a: Areas) {
  const menu = MENU.filter((href) => hrefShown(href, a));
  const bar: MenuHref[] = [
    '/today',
    '/calendar',
    a.practice ? '/dsa' : '/roadmap',
    '/progress',
  ];
  return { menu, bar, more: menu.filter((href) => !bar.includes(href)) };
}

/** Reminder kinds that belong to an area; while it is off the bell does not list them. */
export const hiddenNotificationTypes = (a: Areas) => [
  ...(a.practice ? [] : ['DSA_REVISION' as const]),
  ...(a.jobs ? [] : ['INTERVIEW' as const, 'JOB_FOLLOW_UP' as const]),
];

/**
 * What Rumi reads, naming only the areas that are on: "goals, study, practice and jobs" (the
 * screen's word since WI-162, never "schedule").
 */
export const rumiReads = (a: Areas) => {
  const parts = [
    'goals',
    'study',
    ...(a.practice ? ['practice'] : []),
    ...(a.jobs ? ['jobs'] : []),
  ];
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
};
