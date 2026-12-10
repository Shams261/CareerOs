/**
 * The words the screen and Rumi's prompt share (WI-162, audit I): the pages by their names in
 * the menu, the plan card's button and receipt, the chat's own lines. One source, so Rumi never
 * names a page or a button the owner cannot find. Client-safe: no Zod, no server code. Covered
 * by tests/rumi-words.test.ts.
 */
import { weekdayDate } from '@/lib/time';

/** The pages as the menu names them. */
export const PAGE = {
  home: 'Home',
  goal: 'Goal',
  practice: 'Practice',
  progress: 'Progress',
  roadmap: 'Roadmap',
  jobs: 'Jobs',
  settings: 'Settings',
} as const;

/** The pages Rumi may send the owner to, in the menu's order, without the areas that are off. */
export const pagesFor = (a: { practice: boolean; jobs: boolean }) => [
  PAGE.home,
  PAGE.goal,
  ...(a.practice ? [PAGE.practice] : []),
  PAGE.progress,
  PAGE.roadmap,
  ...(a.jobs ? [PAGE.jobs] : []),
  PAGE.settings,
];

const goals = (n: number) => `${n} ${n === 1 ? 'goal' : 'goals'}`;

/** The plan card's one button: "Add 2 goals", or for a week not prepared yet, it says so. */
export const addGoalsLabel = (n: number, prepares = false) =>
  prepares ? `Prepare the week and add ${goals(n)}` : `Add ${goals(n)}`;
/** The plan card's heading: "Goals for Wed 9 Dec". */
export const goalsFor = (day: string) => `Goals for ${weekdayDate(day)}`;
/** The receipt's label once the card is applied: "Added 1 goal". */
export const addedGoals = (n: number) => (n ? `Added ${goals(n)}` : 'Added');
/** The link under a change: Home for today, Goal for another day. */
export const openFor = (day: string, today: string) =>
  day === today
    ? { href: '/today', label: `Open ${PAGE.home}` }
    : { href: `/calendar?date=${day}`, label: `Open ${PAGE.goal}` };

/** The composer's placeholder. */
export const ASK_PLACEHOLDER = 'Ask Rumi';
