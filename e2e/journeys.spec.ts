import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { appEnv } from './env';

/**
 * The core journeys of a fresh workspace (WI-052), in order, as the owner signed in through the
 * fake Google: setup, a goal with no target or roadmap from its first press to its last unit
 * (WI-152), a goal through Focus, the roadmap, a job loop, Rumi's plan and Settings.
 * Each page is checked with axe (WCAG 2.2 AA) and at phone width for horizontal overflow.
 */
test.describe.configure({ mode: 'serial' });

/** Ids the curriculum journey hands to the ones after it. */
const pse = { id: '' };

async function accessible(page: Page) {
  // Next streams the <title> after the body; judge the page once it has one.
  await expect(page).toHaveTitle(/\S/);
  // The header stays at the top of every page (2026-12-05). Scrolled, it lies over whatever
  // passes under it, and the target-size rule would then judge a control by the part the
  // header hides. The page is judged from its top, where nothing is under the header.
  await page.evaluate(() => window.scrollTo(0, 0));
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target).join(' ')}`,
    ),
  ).toEqual([]);
}

async function fitsPhone(page: Page, path: string) {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(path);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

/**
 * Done opens only once a goal's time is over (WI-182), and a journey cannot wait for it: the
 * running goal's time is ended in the journeys' own database, and the page read again.
 */
async function timeOver(page: Page) {
  execFileSync('pnpm', ['exec', 'tsx', 'scripts/e2e-time-over.ts'], {
    encoding: 'utf8',
    env: { ...process.env, E2E_DATABASE_URL: appEnv.DATABASE_URL },
  });
  await page.reload();
}

/** The week's count is on Goal since WI-178 (Home shows the two goals, not the week): read it
 * there and come back. */
async function weekCount(page: Page, text: string | RegExp) {
  const back = page.url();
  await page.goto('/calendar');
  await expect(
    page.getByRole('region', { name: /This week’s goals/ }),
  ).toContainText(text);
  await page.goto(back);
}

test('a new workspace starts with the welcome and its three steps', async ({
  page,
}) => {
  // An empty account (WI-153): the timezone with Practice and Jobs, an optional Target and
  // the first goal, on one screen; the first goal is its one primary action.
  await page.goto('/today');
  const welcome = page.getByRole('region', {
    name: 'Start small. Build your rhythm.',
  });
  await expect(welcome).toBeVisible();
  for (const step of [
    'Your timezone',
    'Your long-term goal',
    'Your first goal',
  ])
    await expect(
      welcome.getByRole('heading', { name: new RegExp(`^${step}`) }),
    ).toBeVisible();
  await expect(
    welcome.getByRole('button', { name: 'Set a long-term goal' }),
  ).toBeVisible();
  await expect(
    welcome.getByRole('button', { name: /Add my first goal/ }),
  ).toBeVisible();
  // Step 1: the zone comes from the browser and can be changed; both areas start on. The
  // journeys after this one read the owner's days in Toronto, so that zone is saved.
  const zone = welcome.getByRole('form', { name: 'Your timezone' });
  await expect(zone.getByLabel('Timezone')).not.toHaveValue('');
  await expect(zone.getByLabel(/I practise coding problems/)).toBeChecked();
  await expect(zone.getByLabel(/I'm looking for a job/)).toBeChecked();
  await zone.getByLabel('Timezone').selectOption('America/Toronto');
  await zone.getByRole('button', { name: 'Save' }).click();
  await expect(zone).toContainText('Saved. Your days follow America/Toronto.');
  await expect(
    page.getByRole('link', { name: 'Practice' }).first(),
  ).toBeVisible();
  await expect(welcome).toBeVisible();
  await accessible(page);
  await fitsPhone(page, '/today');
});

test('a student adds a goal with no target or roadmap, logs two of five, moves the rest and finishes it', async ({
  page,
}) => {
  // WI-152, the release demo as one journey. Nothing but a title is required: no Target, no
  // roadmap, no kind, no time. Today, the week's count and Progress are read at each step.
  const goal = 'Finish five maths questions';
  const sunday = new Date(`${ownerDay(0)}T12:00:00Z`).getUTCDay() === 0;
  // A count is Goal's (WI-178: Home's Add a goal asks only what, when and how long).
  await page.goto('/calendar');
  const add = page.getByRole('form', { name: 'Add a goal', exact: true });
  await add.getByLabel(/^A goal for/).fill(goal);
  await add.getByLabel('Day').selectOption({ label: 'Today' });
  await add.getByRole('button', { name: /^Add a time or a count/ }).click();
  await add.getByLabel(/^How many\?/).fill('5');
  await add.getByLabel('Of what').fill('questions');
  await accessible(page);
  await add
    .getByRole('button', { name: 'Add to the week’s goals', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: /week’s goals/ }),
  ).toContainText(goal);
  // Start on Home: its occurrence for today and its session begin together.
  await page.goto('/today');
  await page.getByRole('button', { name: `Start: ${goal}` }).click();
  await page.waitForURL(/\/focus\?block=/);
  await expect(
    page.getByRole('heading', { name: goal, level: 1 }),
  ).toBeVisible();
  const focus = page.url();

  // Today while it runs: one occurrence and one timer, however often the page is opened.
  await page.goto('/today');
  await expect(page.locator('li[data-row]', { hasText: goal })).toHaveCount(1);
  await expect(
    page.getByRole('region', { name: 'Current focus' }),
  ).toContainText('In session');
  await weekCount(page, '0 of 1 done');
  await page.goto(focus);
  // Done opens once the goal's time is over (WI-182, the owner's rule of 2026-12-16): a session
  // just started offers no Done, says when it opens, and offers Adjust time.
  await expect(page.getByRole('button', { name: /^Done/ })).toHaveCount(0);
  await expect(
    page.getByText(/^Done opens when this goal’s timer ends/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Adjust time/ }),
  ).toBeVisible();
  await timeOver(page);
  await page.getByRole('button', { name: /^Done/ }).click();
  await page.waitForURL(/\/today/);

  // The session is acknowledged as work, not as the goal: nothing is logged on it yet.
  const banner = page.getByRole('status', { name: 'Goal done' });
  await expect(banner).toContainText(`Worked on: ${goal}`);
  await expect(banner).toContainText('0 of 5 questions');
  // The goal is still today's, with its one Start, its count and its Move.
  const hero = page.getByRole('region', { name: 'Next goal' });
  await expect(hero).toContainText(goal);
  await expect(hero).toContainText('0 of 5 questions');
  await expect(
    page.getByRole('button', { name: `Start: ${goal}` }),
  ).toHaveCount(1);
  await accessible(page);
  // On a phone the goal and its one action are on the first screen, under a header that
  // still shows the date beside the bell.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(
    page.getByRole('button', { name: `Start: ${goal}` }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole('button', { name: /Open another day$/ }),
  ).toContainText(/\w{3} \d+ \w{3}/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();

  // Two were done away from the app: recorded without a timer. The goal stays open.
  // One press is one more (2026-12-05): two questions are two presses.
  await hero.getByRole('button', { name: `+1 done: ${goal}` }).click();
  await expect(hero).toContainText('1 of 5 questions');
  await hero.getByRole('button', { name: `+1 done: ${goal}` }).click();
  await expect(banner).toContainText(
    `Logged: ${goal} · 2 of 5 questions · 3 left`,
  );
  await expect(hero).toContainText('2 of 5 questions');
  await weekCount(page, '0 of 1 done');
  // Logged work counts the day.
  await expect(
    page.getByRole('link', { name: /^Streak: day \d+\s*, today counts/ }),
  ).toBeVisible();
  // Progress counts the week in one line (WI-157): the goal once, beside the days counted;
  // the goal itself and its units are Goal's.
  await page.goto('/progress');
  const progress = page.getByRole('region', { name: 'This week', exact: true });
  await expect(progress).toContainText(/0 of 1 goal · \d of 7 days counted/);

  // The other three move to tomorrow. What was done today stays on today.
  await page.goto('/today');
  await hero.getByRole('button', { name: `Move: ${goal}` }).click();
  await hero.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(hero).toHaveCount(0);
  const anyTime = page.getByRole('list', { name: 'Goals for any time' });
  await expect(anyTime).toContainText(goal);
  await expect(anyTime).toContainText('2 done today');
  await expect(page.locator('li[data-row]', { hasText: goal })).toContainText(
    'Done',
  );
  await accessible(page);
  await fitsPhone(page, '/today');

  // Tomorrow's three are finished from the week's list: the goal is done, counted once.
  const tomorrow = ownerDay(1);
  await page.goto(`/today?date=${tomorrow}`);
  await expect(
    page.getByRole('list', { name: 'Goals for any time' }),
  ).toContainText(goal);
  await page.goto(`/calendar?date=${tomorrow}`);
  const week = page.getByRole('region', { name: /week’s goals/ });
  await expect(week).toContainText('2 of 5 questions');
  // On a Sunday tomorrow is next week: the goal was carried there, with what was done.
  if (sunday) await expect(week).toContainText('carried');
  // Tomorrow's goal is done tomorrow (WI-180, the owner's rule of 2026-12-15): today it offers
  // no +1 done, and the week still counts it open.
  await expect(
    week.getByRole('button', { name: `+1 done: ${goal}` }),
  ).toHaveCount(0);
  await expect(week).toContainText('0 of 1 done');
  await accessible(page);
});

test('the first routine fills the week from Goal', async ({ page }) => {
  // Every day, early enough to never sit on today's clock.
  await page.goto('/calendar');
  await expect(
    page.getByRole('heading', { name: 'Goal', level: 1 }),
  ).toBeVisible();
  // The goals are optional (two since WI-178): the page offers them and plans the week without.
  await expect(
    page
      .getByRole('region', { name: 'Your goals' })
      .getByRole('button', { name: 'Set a long-term goal' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add a routine' }).click();
  const routine = page.getByRole('form', { name: 'Add routine' });
  await routine.getByLabel('Title').fill('Morning DSA');
  for (const day of ['Sat', 'Sun']) await routine.getByLabel(day).check();
  await routine.getByLabel('Start time').fill('05:00');
  await routine.getByLabel('End time').fill('05:30');
  await routine.getByRole('button', { name: 'Add routine' }).click();
  // The routine is listed at once; it fills the days still to come, never a time that passed.
  await expect(page.getByRole('dialog', { name: 'Routines' })).toContainText(
    /Morning DSA.*5:00 AM–5:30 AM/,
  );
  await page.keyboard.press('Escape');
  // Routines open from the head of the week's card, which says how many there are (WI-183).
  await expect(
    page
      .getByRole('region', { name: /week’s goals/ })
      .getByRole('button', { name: /^Routines · \d+/ }),
  ).toBeVisible();
  await accessible(page);
  await page.goto('/today');
  await expect(
    page.getByRole('heading', { name: "Today's goals" }),
  ).toBeVisible();
  await accessible(page);
});

test('a goal for today runs through Focus to Done', async ({ page }) => {
  await page.goto('/today');
  await page.getByRole('button', { name: 'Add a goal' }).first().click();
  const form = page.getByRole('form', { name: 'Add a goal' });
  await form.getByLabel('What is the goal?').fill('Graphs: BFS practice');
  // A time is optional; with one the goal is on the day's list at that time.
  await form.getByLabel(/^Start time/).fill('00:05');
  await form.getByRole('button', { name: 'Add goal' }).click();
  const row = page.locator('li[data-row]', {
    hasText: 'Graphs: BFS practice',
  });
  // A goal whose time has passed may be the large first row; its place in the list is kept.
  await expect(row).toHaveCount(1);

  // Focus for that block: Start begins at once (WI-066); a direct link still asks to Begin.
  const blockId = (await row.getAttribute('id'))!.replace('block-', '');
  await page.goto(`/focus?block=${blockId}`);
  await page
    .getByLabel('Intention (optional)')
    .fill('Level-order with a queue');
  await page.getByRole('button', { name: /^Begin/ }).click();
  await expect(page.getByRole('button', { name: /^Pause/ })).toBeVisible();
  await accessible(page);
  await timeOver(page);
  await page.getByRole('button', { name: /^Done/ }).click();
  await page.waitForURL(/\/today/);
  await expect(
    page.locator('li[data-row]', { hasText: 'Graphs: BFS practice' }),
  ).toContainText('Done');
  // The finished goal is acknowledged once, by name (WI-152).
  await expect(page.getByRole('status', { name: 'Goal done' })).toContainText(
    'Goal done: Graphs: BFS practice',
  );
});

test('Home’s trail: the day’s goals are its stops, and a stop leads to its row', async ({
  page,
}) => {
  // WI-170 (ADR-045): the stops are the goals Home's list counts.
  await page.goto('/today');
  const trail = page.getByRole('region', { name: 'Today’s trail' });
  await expect(trail).toBeVisible();
  const stops = trail.getByRole('button', { name: /stop \d+/ });
  // The stops are buttons over the picture, drawn with the page.
  await expect(stops.first()).toBeVisible();
  // The Daily Express (2026-12-13): its name, and the next stop by its goal, never "1 of 3".
  await expect(
    trail.getByRole('heading', { name: 'The Daily Express' }),
  ).toBeVisible();
  await expect(trail).toContainText(
    /Next stop: |Still open: |On now: |Every stop reached today/,
  );
  await stops.first().click();
  const card = trail.getByRole('dialog');
  await expect(card).toBeVisible();
  await accessible(page);
  await card.getByRole('button', { name: /in my day/ }).click();
  await expect(page.locator('[data-trail-found]')).toHaveCount(1);
  await fitsPhone(page, '/today');
});

test('Goal’s Weekly Express: a station is a choice, the arrows move it, Pause holds the picture', async ({
  page,
}) => {
  // WI-170 (the owner's choice of 2026-12-13): the week as a train; the stations are a radio
  // group, the train runs to the one chosen, and the motion can be paused.
  await page.goto('/calendar');
  const express = page.getByRole('region', { name: 'The Weekly Express' });
  await expect(express).toBeVisible();
  const stations = express.getByRole('radiogroup', {
    name: 'The week’s stations',
  });
  const radios = stations.getByRole('radio');
  await expect(radios).toHaveCount(7);
  // One station is chosen at first (today, or the week's last kept day); one Tab stop.
  await expect(stations.locator('[aria-checked="true"]')).toHaveCount(1);
  await radios.first().click();
  await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
  await expect(express.getByRole('status')).toContainText('day 1 of 7');
  await expect(express).toContainText('Monday');
  await page.keyboard.press('ArrowRight');
  await expect(radios.nth(1)).toBeFocused();
  await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(express).toContainText('Tuesday');
  await express.getByRole('button', { name: 'Pause the animation' }).click();
  await expect(express).toHaveAttribute('data-paused', '');
  await express.getByRole('button', { name: 'Play the animation' }).click();
  await expect(express).not.toHaveAttribute('data-paused', '');
  await accessible(page);
  await fitsPhone(page, '/calendar');
});

test.describe('the landing page, signed out (WI-172)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('says what Silsila is, keeps sign-in the owner’s, and reads nothing private', async ({
    page,
  }) => {
    const res = await page.goto('/');
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Plan once\. Show up daily\./,
      }),
    ).toBeVisible();
    // The three steps.
    for (const step of [
      'Set a long-term goal',
      'Choose this week’s goals',
      'Show up daily, one tap',
    ])
      await expect(page.getByRole('heading', { name: step })).toBeVisible();
    // Who it is for now, under the promise (WI-173).
    await expect(page.getByText('Opening to more people soon')).toBeVisible();
    // One way in, at the top right (WI-173: the owner's review, "two Sign in on one page"), and
    // the week as a live example under the hero (WI-175): a station is a choice.
    await expect(
      page.getByRole('heading', { name: 'Your week as a train' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(1);
    const week = page.getByRole('region', { name: 'The Weekly Express' });
    await week.getByRole('radio').first().click();
    await expect(week.getByRole('radio').first()).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await accessible(page);
    await fitsPhone(page, '/');
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    // Where the password goes, said plainly (WI-177).
    await expect(
      page.getByText('Silsila never asks for or sees your password.'),
    ).toBeVisible();
    // A private page still asks for sign-in.
    await page.goto('/today');
    await expect(page).toHaveURL(/\/login/);
  });
});

test('the owner opening / sees the landing with Open Silsila (WI-175)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open Silsila' }).click();
  await expect(page).toHaveURL(/\/today$/);
  // Home with the app's own shell: the landing's plain layout is not kept (a full load).
  await expect(
    page.getByRole('complementary', { name: 'Workspace' }),
  ).toBeVisible();
});

test('a roadmap item is added and marked done', async ({ page }) => {
  await page.goto('/roadmap');
  // The Target moved to Goal (WI-152): this page is the roadmaps alone; its title is in the
  // header's band with Add a roadmap beside it (WI-159, U).
  await expect(
    page.getByRole('heading', { name: 'Roadmap', level: 1 }),
  ).toBeVisible();
  // The header's button; an empty workspace also offers it as its one primary.
  await page.getByRole('button', { name: 'Add a roadmap' }).first().click();
  const create = page.getByRole('form', { name: 'New roadmap' });
  await create.getByLabel('Title').fill('System design');
  await create.getByRole('button', { name: 'Create roadmap' }).click();
  // Created, it opens as its own page with Add items open (WI-159, Y).
  await page.waitForURL(/\/roadmap\/[a-z0-9]+(#add-items)?$/);
  const add = page.getByRole('form', { name: 'Add items' });
  await expect(add).toBeVisible();
  await add.getByLabel('Part').fill('Building blocks');
  await add
    .getByRole('textbox', { name: /^Items, one per line/ })
    .fill('Consistent hashing\n? Design a rate limiter');
  await add.getByRole('button', { name: 'Add items' }).click();
  await expect(add).toContainText('2 items added.');
  await page.keyboard.press('Escape');
  // The new part is the page: its name, its count, its rows.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Building blocks' }),
  ).toBeVisible();
  await expect(page.getByText('0 done · 2 left')).toBeVisible();
  // The first item still to do is open on arrival: Done when, Start, Done and ⋯ (WI-159).
  const first = page.locator('[data-week-item]', {
    hasText: 'Consistent hashing',
  });
  await expect(first).toHaveAttribute('data-open', 'true');
  await expect(
    first.getByRole('button', { name: /Not started: Consistent hashing/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(
    first.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  // No priority badge, no "Not started" pill, no revision line (WI-159, X).
  await expect(first).not.toContainText(/P0|P1|Revision 7 days/);
  // One word for finishing, as on Home and Goal (WI-159's polish): Done.
  await expect(first.getByRole('button', { name: 'Mark done' })).toHaveCount(0);
  await first.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('1 done · 1 left')).toBeVisible();
  await expect(first).toHaveAttribute('data-status', 'done');
  // Done leaves the row where it is and marks the next one Up next; its answer floats in view
  // with Undo (WI-089, WI-159).
  await expect(first).toHaveAttribute('data-open', 'true');
  const second = page.locator('[data-week-item]', {
    hasText: 'Design a rate limiter',
  });
  await expect(second).toHaveAttribute('data-up-next', 'true');
  await expect(second).toContainText('Up next');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeInViewport();
  // The browser tab names the part (WI-089).
  await expect(page).toHaveTitle(/^Building blocks · System design/);
  await accessible(page);
  await fitsPhone(page, page.url().replace(/^https?:\/\/[^/]+/, ''));

  // WI-146: on a phone the open item's ⋯ wraps to the start of its row; its list used to open
  // leftward from there, off the screen. It must open fully inside the viewport.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const open = page.locator('[data-week-item][data-open]');
  await open.getByRole('button', { name: /^More for / }).click();
  // The row has two menus since WI-159's polish (More prompts and ⋯): the one open.
  const menu = open.locator('[data-ui="more-menu-items"]:visible');
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  await expect(menu.getByRole('button', { name: 'Edit' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.setViewportSize(size);
});

test('a problem is added without a link and an attempt is recorded', async ({
  page,
}) => {
  await page.goto('/dsa');
  // An empty workspace starts with its first topic.
  await page
    .getByRole('form', { name: 'Add pattern' })
    .getByLabel('Pattern')
    .fill('Arrays');
  await page.getByRole('button', { name: 'Add pattern' }).click();
  await expect(
    page.getByRole('heading', { name: 'Practice', level: 1 }),
  ).toBeVisible();
  // Add a problem needs a title and a pattern only (WI-091); no pattern is chosen for the
  // owner (WI-155). The form opens in a modal (WI-093).
  await page.getByRole('button', { name: 'Add a problem' }).click();
  const add = page.getByRole('form', { name: 'Add problem' });
  await add.getByLabel('Title').fill('Two Sum');
  await add.getByLabel('Pattern').selectOption({ label: 'Arrays' });
  await add.getByRole('button', { name: 'Add problem' }).click();
  const row = page.locator('[data-problem]', { hasText: 'Two Sum' });
  await expect(row).toBeVisible();
  // The grid (WI-155): name, difficulty, Solved once it has an attempt, the revision state.
  await expect(row).toContainText('Medium');
  await expect(row).not.toContainText('Solved');
  await accessible(page);
  await row.getByRole('link', { name: 'Two Sum' }).click();
  await expect(
    page.getByRole('heading', { name: 'Two Sum', level: 1 }),
  ).toBeVisible();
  // Before the first solve there are no revision dates (WI-155).
  await expect(
    page.getByText('Revision dates start when you solve it.'),
  ).toBeVisible();
  // One press saves the attempt (WI-149); How did it go? is always on the page (WI-155).
  await page.getByRole('button', { name: 'With hints', exact: true }).click();
  await expect(page.getByText(/Saved: with hints\./)).toBeVisible();
  // The first attempt starts the three revisions, 3, 7 and 14 days on (WI-094, WI-155).
  const step1 = page.locator('[data-revision-step="1"]');
  await expect(step1).toContainText('Revision 1');
  await expect(page.locator('[data-revision-step]')).toHaveCount(3);
  // Only the owner sets a step's status: Completed, and back (WI-155).
  const status1 = page.getByLabel('Revision 1 status');
  await expect(status1).toHaveValue('open');
  await status1.selectOption('done');
  await expect(page.getByText('Revision 1 completed.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Revision 1 status')).toHaveValue('done');
  await page.getByLabel('Revision 1 status').selectOption('open');
  await expect(page.getByText('Revision 1 not completed.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Revision 1 status')).toHaveValue('open');
  // What I learned is the problem's own note.
  const learned = page.getByRole('textbox', { name: 'What I learned' });
  await learned.fill('Check the empty input first.');
  await page
    .getByRole('form', { name: 'What I learned' })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(
    page.getByRole('form', { name: 'What I learned' }).getByText('Saved.'),
  ).toBeVisible();
  await page.reload();
  await expect(learned).toHaveValue('Check the empty input first.');
  // The details are one link away (WI-091) and hold the minutes alone (WI-155).
  await page.getByRole('button', { name: 'Add details' }).click();
  await expect(page.getByLabel('Minutes')).toBeVisible();
  await expect(page.getByLabel('What tripped you up')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add details' }).click();
  await accessible(page);

  // Start from the problem (WI-149): the block and the session begin together in Focus,
  // and Complete comes back here to ask how it went, with the session's own minutes.
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForURL(/\/focus\?block=/);
  await expect(
    page.getByRole('heading', { name: 'Two Sum', level: 1 }),
  ).toBeVisible();
  await timeOver(page);
  await page.getByRole('button', { name: /^Done/ }).click();
  await page.waitForURL(/\/dsa\/[a-z0-9]+\?block=/);
  await expect(page.getByText('recorded just now')).toBeVisible();
  await page.getByRole('button', { name: 'On my own', exact: true }).click();
  await expect(page.getByText(/Saved: on my own · \d+ min\./)).toBeVisible();
  await fitsPhone(page, page.url().replace(/^https?:\/\/[^/]+/, ''));
  // Back on Practice the problem is solved, in its own column.
  await page.goto('/dsa');
  await expect(row).toContainText('Solved');
  await fitsPhone(page, '/dsa');
});

test('an application: How did it go?, its stage, its step on Home, the funnel on Progress', async ({
  page,
}) => {
  await page.goto('/jobs');
  await page.getByLabel('Company').fill('Northwind Labs');
  await page.getByLabel('Role').fill('Backend Engineer');
  await page.getByRole('button', { name: 'Add application' }).click();
  // The first application turns the page from Start here into the list.
  await page
    .getByRole('link', { name: /Northwind Labs/ })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Northwind Labs' }),
  ).toBeVisible();
  // An interview two days ago, its result not given yet (WI-161).
  await page.getByRole('button', { name: 'Add interview' }).click();
  const round = page.getByRole('form', { name: 'Add interview' });
  await round
    .getByLabel('Date')
    .fill(new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10));
  await round.getByLabel('Start', { exact: true }).fill('10:00');
  // No goal on that day: the journeys after this one close the days before today.
  await round.getByLabel(/Add as a goal/).uncheck();
  await round.getByRole('button', { name: 'Schedule interview' }).click();
  // How did it go? leads the page: one press is the result, the stage and the next step.
  const step = page.getByRole('region', { name: 'Next step' });
  await expect(step).toContainText(/How did .* go\?/);
  await step.getByRole('button', { name: 'Through', exact: true }).click();
  await expect(step).toContainText('Book the next round');
  await expect(
    page.getByRole('button', { name: 'Interviewing: change the stage' }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Earlier interviews' }),
  ).toContainText('Through');
  await accessible(page);
  // Undo takes all three back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    step.getByRole('button', { name: 'Through', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Applied: change the stage' }),
  ).toBeVisible();
  // Answered again, so no interview is left waiting for its result.
  await step.getByRole('button', { name: 'Through', exact: true }).click();
  await expect(step).toContainText('Book the next round');
  // The stage is one menu; a choice saves at once.
  await page
    .getByRole('button', { name: 'Interviewing: change the stage' })
    .click();
  await page.getByRole('button', { name: 'Offer', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Offer: change the stage' }),
  ).toBeVisible();
  // A step due today is a row of Home's day, with Done (decision 4).
  await step.getByRole('button', { name: 'More for the next step' }).click();
  await step.getByRole('button', { name: 'Edit next step' }).click();
  const form = page.getByRole('form', { name: 'Edit next step' });
  await form.getByLabel('Next step').fill('Answer the Northwind offer');
  await form.getByLabel('Due date').fill(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
    }).format(new Date()),
  );
  await form.getByRole('button', { name: 'Save next step' }).click();
  await expect(page.getByText('Next step saved.').first()).toBeVisible();
  await page.goto('/today');
  const steps = page.getByRole('list', { name: 'Job steps' });
  await expect(steps).toContainText('Answer the Northwind offer');
  await steps
    .getByRole('button', { name: 'Done: Answer the Northwind offer' })
    .click();
  await expect(page.getByText('Done.').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('list', { name: 'Job steps' })).toHaveCount(0);
  await accessible(page);

  // Two more applications put the funnel on Progress (WI-161: moved from Jobs).
  await page.goto('/jobs');
  for (const company of ['Fabrikam', 'Contoso']) {
    // Add application opens a modal that closes once saved (WI-096).
    await page.getByRole('button', { name: 'Add application' }).click();
    const add = page.getByRole('form', { name: 'Add application' });
    await add.getByLabel('Company').fill(company);
    await add.getByLabel('Role').fill('Backend Engineer');
    await add.getByRole('button', { name: 'Add application' }).click();
    await expect(
      page.getByRole('link', { name: new RegExp(company) }).first(),
    ).toBeVisible();
  }
  await expect(
    page.getByRole('heading', { name: 'Your move', level: 2 }),
  ).toBeVisible();
  await accessible(page);
  await fitsPhone(page, '/jobs');
  await page.goto('/progress');
  // WI-170: the totals are one line; the week-by-week table opens from "Show the funnel".
  await page.getByRole('button', { name: 'Show the funnel' }).click();
  const funnel = page.getByRole('table', {
    name: /Applications by the week they were sent/,
  });
  await expect(funnel).toBeVisible();
  await expect(funnel.getByRole('row', { name: /All time/ })).toContainText(
    '3',
  );
});

test('Rumi proposes tomorrow, the plan is added and undone', async ({
  page,
}) => {
  await page.goto('/rumi');
  await page
    .getByPlaceholder('Ask Rumi', { exact: true })
    .fill('kal ka plan bana do');
  await page.getByRole('button', { name: 'Send' }).click();
  const card = page.getByRole('group', { name: /^Goals for / });
  await expect(card).toBeVisible({ timeout: 20_000 });
  // WI-116: on a Sunday tomorrow is in next week, and the card prepares that week first.
  await card
    .getByRole('button', { name: /^Add \d+ goals?$|^Prepare the week and add/ })
    .click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByText(/cancelled|undone|removed/i).first(),
  ).toBeVisible();
  await accessible(page);
});

test('Rumi adds a note at once and Undo takes it back', async ({ page }) => {
  const onToday = () =>
    page.request
      .get('/today')
      .then((r) => r.text())
      .then((t) => t.includes('call the recruiter on friday'));
  await page.goto('/rumi');
  await page
    .getByPlaceholder('Ask Rumi', { exact: true })
    .fill('note: call the recruiter on Friday');
  await page.getByRole('button', { name: 'Send' }).click();
  const changes = page.getByRole('list', { name: 'Changes Rumi made' });
  await expect(changes).toContainText('Note added', { timeout: 20_000 });
  await expect(changes).toContainText('call the recruiter on friday');
  await accessible(page);
  // The note is in Today's notes at once.
  expect(await onToday()).toBe(true);
  // Undo stays on the stored answer: after a reload it removes the note.
  await expect(page).toHaveURL(/\/rumi\?c=/);
  await page.reload();
  const again = page.getByRole('list', { name: 'Changes Rumi made' });
  await again.getByRole('button', { name: 'Undo' }).click();
  await expect(again).toContainText('Undone');
  expect(await onToday()).toBe(false);
});

test('Rumi adds an application at once, and Undo removes it', async ({
  page,
}) => {
  // WI-118; at once with Undo since WI-162 Part 7 (decision D2), on purpose (was a card).
  await page.goto('/rumi');
  await page
    .getByPlaceholder('Ask Rumi', { exact: true })
    .fill('I applied to Litware as a platform engineer, add application');
  await page.getByRole('button', { name: 'Send' }).click();
  const changes = page.getByRole('list', { name: 'Changes Rumi made' });
  await expect(changes).toContainText('Application added', {
    timeout: 20_000,
  });
  await expect(changes).toContainText('Litware · Platform engineer');
  // The chat names its conversation in the URL after the answer; wait for it, so Back returns
  // to this conversation and not a bare /rumi (a WebKit flake seen on 2026-12-07).
  await page.waitForURL(/\/rumi\?c=/);
  // The answer is finished (Send is back) before leaving the page (WebKit, 2026-12-10).
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await accessible(page);
  await page.goto('/jobs');
  await expect(page.getByText('Litware').first()).toBeVisible();
  await page.goBack();
  await changes.getByRole('button', { name: 'Undo' }).click();
  await expect(changes).toContainText('Undone');
  // The Rumi page settles its address (`?c=`) after Undo; WebKit raced it with the next goto.
  await page.waitForURL(/\/rumi\?c=/);
  await page.waitForLoadState('networkidle');
  await page.goto('/jobs');
  await expect(page.getByText('Litware')).toHaveCount(0);
});

test('the day’s verbs from the drawer on a phone, each with its receipt, and the switch', async ({
  page,
}) => {
  // WI-162 (Part 7): each verb made at once leaves a receipt with Undo (Start: Cancel for a
  // minute); a goal without a title is asked about; with "Ask before changing anything" on, a
  // change waits on a card.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/today');
  await page.getByRole('button', { name: /^Open Rumi/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Rumi' });
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  const box = drawer.getByPlaceholder('Ask Rumi', { exact: true });
  const say = async (text: string) => {
    await box.fill(text);
    await drawer.getByRole('button', { name: 'Send' }).click();
    await expect(drawer.getByRole('button', { name: 'Send' })).toBeVisible({
      timeout: 20_000,
    });
  };
  // Each answer's receipts are one list, in order; the journey leaves nothing behind.
  const receipts = (i: number) =>
    drawer.getByRole('list', { name: 'Changes Rumi made' }).nth(i);
  await say('add a goal for tomorrow at 9');
  // In the log: the screen-reader status repeats the finished answer.
  await expect(
    drawer.getByRole('log').getByText('What is the goal?'),
  ).toBeVisible();
  await say('add a goal: read 10 pages');
  await expect(receipts(0)).toContainText('Goal added');
  await expect(receipts(0)).toContainText('read 10 pages');
  await say('mark read done');
  await expect(receipts(1)).toContainText('Done');
  // Logging work is checked in tests/rumi-verbs.test.ts: here the journeys before this one
  // leave sessions in the last minutes, and logged time must never overlap recorded time.
  await say('remember that i study best before 9');
  await expect(receipts(2)).toContainText('i study best before 9');
  await say('start 25 minutes of dsa practice');
  await expect(receipts(3)).toContainText('Started');
  await receipts(3).getByRole('button', { name: 'Cancel' }).click();
  await expect(receipts(3)).toContainText('Undone');
  // Undo takes each back: Not done, then the goal, then the line.
  await receipts(1).getByRole('button', { name: 'Undo' }).click();
  await expect(receipts(1)).toContainText('Undone');
  await receipts(0).getByRole('button', { name: 'Undo' }).click();
  await expect(receipts(0)).toContainText('Undone');
  await receipts(2).getByRole('button', { name: 'Undo' }).click();
  await expect(receipts(2)).toContainText('Undone');
  await accessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  // The owner's brake: every change waits on a card.
  await page.goto('/settings');
  const row = page
    .getByRole('listitem')
    .filter({ hasText: 'Ask before changing anything' });
  // WI-165: the one switch; the row's fact says what it does now.
  const brake = row.getByRole('switch');
  await brake.check();
  await expect(row).toContainText('Every change waits on a card');
  await page.waitForLoadState('networkidle');
  await page.goto('/today');
  await page.getByRole('button', { name: /^Open Rumi/ }).click();
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  await say('add a goal: held goal');
  const press = drawer.getByRole('button', { name: 'Add goal', exact: true });
  await expect(press).toBeVisible();
  await expect(
    drawer.getByRole('list', { name: 'Changes Rumi made' }),
  ).toHaveCount(0);
  await press.click();
  const held = drawer.getByRole('group', { name: 'Goal card' });
  await expect(held).toContainText('Goal added');
  await held.getByRole('button', { name: 'Undo' }).click();
  await expect(held).toContainText('Undone');
  // Undo refreshes the page; let it settle before leaving (WebKit, 2026-12-10).
  await page.waitForLoadState('networkidle');
  // Off again, for the journeys after this one.
  await page.goto('/settings');
  await brake.uncheck();
  await expect(row).toContainText('Small changes are made at once');
});

test('a reminder in the owner’s words waits on Home and in Settings, and a routine card says what it adds', async ({
  page,
}) => {
  // WI-162 (Part 8): the owner's two sentences. Nothing is left behind.
  await page.goto('/today');
  await page.getByRole('button', { name: /^Open Rumi/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Rumi' });
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  const box = drawer.getByPlaceholder('Ask Rumi', { exact: true });
  const say = async (text: string) => {
    await box.fill(text);
    await drawer.getByRole('button', { name: 'Send' }).click();
    await expect(drawer.getByRole('button', { name: 'Send' })).toBeVisible({
      timeout: 20_000,
    });
  };
  // Two minutes, so the reminder is today's even when the journey runs just before midnight
  // (Home lists today's; 30 minutes failed from 23:30).
  await say('remind me in 2 minutes to stretch my back');
  const receipts = drawer.getByRole('list', { name: 'Changes Rumi made' });
  await expect(receipts).toContainText('Reminder set');
  await expect(receipts).toContainText('stretch my back');
  await drawer.getByRole('button', { name: 'Close' }).click();
  // Home shows it while it waits, with Remove; Undo puts it back.
  await page.reload();
  const mine = page.getByRole('list', { name: 'Your reminders' });
  await expect(mine).toContainText('stretch my back');
  await mine.getByRole('button', { name: 'Remove' }).click();
  await expect(mine).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('list', { name: 'Your reminders' }),
  ).toContainText('stretch my back');
  await page.waitForLoadState('networkidle');
  // Settings: the fifth switch, and the waiting one under it.
  await page.goto('/settings');
  await expect(
    page.locator('[data-setting-row]', {
      hasText: 'The ones you ask Rumi for',
    }),
  ).toContainText('1 waiting');
  await expect(
    page.getByRole('list', { name: 'Your reminders' }),
  ).toContainText('stretch my back');
  await accessible(page);
  await page
    .getByRole('list', { name: 'Your reminders' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect(page.getByRole('list', { name: 'Your reminders' })).toHaveCount(
    0,
  );
  await page.waitForLoadState('networkidle');
  // The routine: a card that says what it adds; one press; Undo takes it back.
  await page.goto('/today');
  await page.getByRole('button', { name: /^Open Rumi/ }).click();
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  await say('set a routine every day at 21 for evening reading');
  const routine = drawer.getByRole('group', { name: 'Routine card' });
  await expect(routine).toContainText('Every day · 9:00 PM–10:00 PM');
  await routine.getByRole('button', { name: 'Add routine' }).click();
  await expect(routine).toContainText('Routine added');
  await routine.getByRole('button', { name: 'Undo' }).click();
  await expect(routine).toContainText('Undone');
});

test('an answer cut short says so with Continue, and an empty one offers Try again', async ({
  page,
}) => {
  // WI-162 (audit A): the fake model cuts an answer or sends none when asked to.
  await page.goto('/rumi');
  const box = page.getByPlaceholder('Ask Rumi', { exact: true });
  await box.fill('Explain consistent hashing, force a cut');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Cut short.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.waitForURL(/\/rumi\?c=/);
  await accessible(page);
  await box.fill('force an empty answer');
  await page.getByRole('button', { name: 'Send' }).click();
  // On the question's own bubble (WI-162); the screen reader's status line says it too.
  await expect(
    page
      .getByRole('log')
      .getByText('The answer ran out before it began. Try again.'),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('an answer with code keeps its indentation and Copy, and dates read as the screen does', async ({
  page,
}) => {
  // WI-162 (audit G and I): the fake model answers with a fenced block, a link and an ISO day.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rumi');
  await page
    .getByPlaceholder('Ask Rumi', { exact: true })
    .fill('two pointers, show me code');
  await page.getByRole('button', { name: 'Send' }).click();
  const code = page.locator('[data-ui="rumi-code"]');
  await expect(code).toBeVisible({ timeout: 20_000 });
  // The block shows while the answer is written; read it once the answer is done.
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible({
    timeout: 20_000,
  });
  expect(await code.locator('pre code').textContent()).toContain(
    '\n    i, j = 0, len(nums) - 1\n',
  );
  const log = page.getByRole('log');
  await expect(log.getByText(/Revise it on Tue 17 Nov\./)).toBeVisible();
  await expect(log.getByText('2026-11-17')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'https://example.com/two-pointers' }),
  ).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(
    page.locator('code', { hasText: 'pair([1, 2, 4], 6)' }),
  ).toBeVisible();
  // The block scrolls inside itself; the page never scrolls sideways at 390px.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await code.getByRole('button', { name: 'Copy' }).click();
  await expect(
    code.getByRole('button', { name: /^(Copied|Not copied)$/ }),
  ).toBeVisible();
  await accessible(page);
});

test('Rumi is one screen: its title in the band, the composer in view, typed text kept', async ({
  page,
}) => {
  // WI-162 (audit F): /rumi has the drawer's layout; at 390px the composer is on the first
  // screen, above the phone's bar, and stays there after two answers.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rumi');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Rumi' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'History' })).toBeVisible();
  const box = page.getByPlaceholder('Ask Rumi', { exact: true });
  const above = async () => {
    const b = (await box.boundingBox())!;
    const bar = (await page
      .getByRole('navigation', { name: 'Bottom navigation' })
      .boundingBox())!;
    expect(b.y).toBeGreaterThan(0);
    expect(b.y + b.height).toBeLessThanOrEqual(bar.y);
  };
  await above();
  await box.fill('What is on today?');
  await page.getByRole('button', { name: 'Send' }).click();
  // Typed while the first answer is written: the address changes, the text and the chat stay.
  await box.fill('kept while it answered');
  await page.waitForURL(/\/rumi\?c=/, { timeout: 20_000 });
  await expect(page.getByText('Read: today').first()).toBeVisible();
  await expect(box).toHaveValue('kept while it answered');
  await box.fill('What is due for revision?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible({
    timeout: 20_000,
  });
  await above();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await accessible(page);
});

test('History groups and searches the conversations, and the drawer reopens today’s', async ({
  page,
}) => {
  // WI-162 (audit F): the conversation updated last today is where the drawer opens.
  await page.goto('/rumi');
  const box = page.getByPlaceholder('Ask Rumi', { exact: true });
  await box.fill('Which application needs me next?');
  await page.getByRole('button', { name: 'Send' }).click();
  await page.waitForURL(/\/rumi\?c=/, { timeout: 20_000 });
  const history = page.getByRole('navigation', { name: 'History' });
  await expect(history.getByRole('region', { name: 'Today' })).toBeVisible();
  await history
    .getByPlaceholder('Search conversations')
    .fill('which application');
  await expect(
    history.getByRole('link', { name: /^Which application needs me next\?/ }),
  ).toBeVisible();
  await expect(
    history.getByRole('link', { name: /^What is on today\?/ }),
  ).toHaveCount(0);
  await history.getByPlaceholder('Search conversations').fill('zzz nothing');
  await expect(history).toContainText('No conversation has those words.');
  await page.goto('/today');
  await page.getByRole('button', { name: /^Open Rumi/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Rumi' });
  await expect(
    drawer.getByText('Which application needs me next?').first(),
  ).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'History' })).toBeVisible();
  await accessible(page);
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  await expect(
    drawer.getByRole('list', { name: 'Suggested questions' }),
  ).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
});

test('at the hour’s limit the refusal names a time and the question goes back in the box', async ({
  page,
}) => {
  // WI-162 (audit H): the hour's answers are filled for the owner, then cleared again.
  const run = (arg: string) =>
    execFileSync('pnpm', ['exec', 'tsx', 'scripts/e2e-rumi-limit.ts', arg], {
      encoding: 'utf8',
      env: { ...process.env, E2E_DATABASE_URL: appEnv.DATABASE_URL },
    });
  run('fill');
  try {
    await page.goto('/rumi');
    const box = page.getByPlaceholder('Ask Rumi', { exact: true });
    await box.fill('One more question');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(
      page.locator('[data-ui="form-message"][role="alert"]'),
    ).toHaveText(
      /^60 messages in the last hour\. The next one is free at \d{1,2}:\d\d [AP]M\.$/,
    );
    await expect(box).toHaveValue('One more question');
    await expect(
      page.getByRole('log').getByText('One more question'),
    ).toHaveCount(0);
    await accessible(page);
  } finally {
    run('clear');
  }
});

test('a move card is applied and undone', async ({ page }) => {
  // A goal for today, then Rumi's card moves it; nothing moves before the press.
  await page.goto('/today');
  await page.getByRole('button', { name: 'Add a goal' }).first().click();
  const form = page.getByRole('form', { name: 'Add a goal' });
  await form.getByLabel('What is the goal?').fill('Heaps: top-k practice');
  await form.getByLabel(/^Start time/).fill('00:40');
  // A timed goal takes 25 minutes; Home's form has no length since WI-178.
  await form.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    page.locator('li[data-row]', { hasText: 'Heaps: top-k practice' }),
  ).toHaveCount(1);
  // A goal the owner added is Rumi's to read and move by name, kind or none (`goalVisible`;
  // WI-178: Home's Add a goal no longer asks for a kind).
  await page.goto('/rumi');
  await page
    .getByPlaceholder('Ask Rumi', { exact: true })
    .fill('move my heaps block to the morning');
  await page.getByRole('button', { name: 'Send' }).click();
  const card = page.getByRole('group', { name: 'Move card' });
  await expect(card).toBeVisible({ timeout: 20_000 });
  // The chat names its conversation in the URL after the answer; wait for it, so a later
  // page.goto is never cut short by that replace (a WebKit flake seen in WI-145).
  await page.waitForURL(/\/rumi\?c=/);
  await expect(card).toContainText('From Today · 12:40 AM–1:05 AM');
  await accessible(page);
  await card.getByRole('button', { name: 'Move goal' }).click();
  await expect(card).toContainText('Moved');
  // WI-162 (audit B): the receipt's Undo is still there after the old 8-second fade.
  await page.waitForTimeout(9_000);
  await card.getByRole('button', { name: 'Undo' }).click();
  // One word after any Undo; the card is open again, with one state.
  await expect(card.getByText('Undone')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Move goal' })).toBeVisible();
  // Undo's answer refreshes this page in place, and the router may still replace its address;
  // a goto during that is cut short (WebKit, Firefox), so it is tried again until it lands.
  await expect(async () => {
    await page.goto('/today');
    expect(new URL(page.url()).pathname).toBe('/today');
  }).toPass({ timeout: 10_000 });
  await expect(
    page.locator('li[data-row]', { hasText: 'Heaps: top-k practice' }),
  ).toContainText('12:40 – 1:05 AM');
});

test('a roadmap item is studied with Rumi: Quiz me as a card, Explain it as a question', async ({
  page,
}) => {
  // WI-144: one way to study with help, after Rumi's journeys have run the AI check. The
  // part is the one the roadmap journey made.
  await page.goto('/roadmap');
  // The roadmap is a section that opens to its parts (WI-159, U); open it if it is closed.
  const section = page.locator('[data-roadmap]', { hasText: 'System design' });
  const heading = section.getByRole('button', { name: /^System design/ });
  await expect(heading).toBeVisible();
  // A section row has no ⋯ of its own (WI-159's polish): the roadmap's menu is on its page.
  await expect(section.getByRole('button', { name: /^More for / })).toHaveCount(
    0,
  );
  if ((await heading.getAttribute('aria-expanded')) !== 'true')
    await heading.click();
  await section.getByRole('link', { name: /Building blocks/ }).click();
  await page.waitForLoadState('networkidle');
  // A roadmap the owner makes has Study AI off; the owner turns it on in Edit roadmap, under
  // Advanced, and Revise items after Done beside the title (WI-159, decisions 2 and 3).
  await page.getByRole('button', { name: 'More for System design' }).click();
  await page.getByRole('button', { name: 'Edit roadmap' }).click();
  const edit = page.getByRole('form', { name: 'Edit roadmap System design' });
  await expect(edit.getByLabel(/Study AI/)).toBeHidden();
  await edit.getByRole('button', { name: 'Advanced' }).click();
  await expect(edit).toContainText('id | Name | instruction');
  await edit.getByLabel(/Study AI/).check();
  await edit.getByLabel('Revise items after Done').check();
  await edit.getByRole('button', { name: 'Save roadmap' }).click();
  await expect(edit).toContainText(/Saved|saved/);
  await page.reload();
  const item = page.locator('[data-week-item][data-open]');
  await expect(item).toContainText('Design a rate limiter');
  // The prompt is one press on the row; the ⋯ holds Rumi's tools under its label, then Add to
  // this week, Asked in an interview, Edit and Remove (WI-162, audit F: no middle panel).
  await expect(item.getByRole('button', { name: 'Copy prompt' })).toBeVisible();
  await item.getByRole('button', { name: /^More for / }).click();
  const menu = item.locator('[data-ui="more-menu-items"]:visible');
  await expect(menu.getByRole('button')).toHaveText([
    'Quiz me',
    'Explain it',
    'Add to this week',
    'Asked in an interview',
    'Edit',
    'Remove',
  ]);
  await expect(menu.getByRole('group', { name: 'Rumi' })).toBeVisible();
  await menu.getByRole('button', { name: 'Quiz me' }).click();
  const drawer = page.getByRole('dialog', { name: 'Rumi' });
  const card = drawer.getByRole('region', {
    // WI-162 (audit I): one name, Quiz me, and the item's title as the screen shows it.
    name: 'Quiz · Design a rate limiter',
  });
  await expect(card).toBeVisible();
  await expect(card).toContainText('What will be sent');
  await accessible(page);
  await card.getByRole('button', { name: /^Close Quiz/ }).click();
  await expect(card).toHaveCount(0);
  // Escape closes the drawer and only it: the item behind stays open.
  await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.blur(),
  );
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(item).toHaveAttribute('data-open', 'true');
  await item.getByRole('button', { name: /^More for / }).click();
  await menu.getByRole('button', { name: 'Explain it' }).click();
  // WI-162 (audit F): a short question names the item; its scope goes as data.
  await expect(drawer.locator('article[data-role="owner"]').last()).toHaveText(
    /Explain: Design a rate limiter$/,
    { timeout: 10_000 },
  );
  await page.keyboard.press('Escape');

  // Revision on (ADR-040): the item done before it gets its three dates from that day; the
  // owner completes a step with its select, and nothing is due before its day.
  const done = page.locator('[data-week-item]', {
    hasText: 'Consistent hashing',
  });
  await done.locator('button[data-item]').click();
  const steps = done.locator('[data-revision-step]');
  await expect(steps).toHaveCount(3);
  await expect(done).not.toContainText('· due');
  await steps.first().getByLabel('Revision 1 status').selectOption('done');
  await expect(done).toContainText('Revision 1 completed.');
  // Kept: after a reload the row (closed on arrival, it is done) opens to the same choice.
  await page.reload();
  await done.locator('button[data-item]').click();
  await expect(done.locator('[data-revision-step="1"] select')).toHaveValue(
    'done',
  );
  await accessible(page);
  // A done item offers Not done where Done was; "Mark started" is gone, Start covers it
  // (WI-159's polish).
  await expect(
    done.getByRole('button', { name: 'Not done', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Mark started')).toHaveCount(0);
  // Edit roadmap, the revision switch and Remove roadmap are in the part page's own ⋯.
  const head = page.locator('[data-ui="roadmap-head"]');
  await head.getByRole('button', { name: 'More for System design' }).click();
  await expect(
    head.getByRole('button', { name: 'Revise items after Done' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    head.getByRole('button', { name: 'Edit roadmap' }),
  ).toBeVisible();
  await expect(
    head.getByRole('button', { name: 'Remove roadmap' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  // Asked, Edit and Remove from the item's ⋯; Remove is taken back with Undo.
  const rate = page.locator('[data-week-item]', {
    hasText: 'Design a rate limiter',
  });
  const rateMore = rate.getByRole('button', { name: /^More for / });
  await rate.locator('button[data-item]').click();
  await rateMore.click();
  await rate.getByRole('button', { name: 'Asked in an interview' }).click();
  await expect(rate.getByLabel('Asked at')).toBeVisible();
  await expect(rate.locator('button[data-item]')).toContainText('Asked');
  await rateMore.click();
  await rate.getByRole('button', { name: 'Asked in an interview' }).click();
  await expect(rate.getByLabel('Asked at')).toHaveCount(0);
  await rateMore.click();
  await rate.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Edit Design a rate limiter' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await rateMore.click();
  await rate.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(rate).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rate).toHaveCount(1);
});

test('the microphone shows only after consent and fills the composer', async ({
  page,
}) => {
  // The browser's recognition, stubbed: it "hears" one sentence and stops.
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = 'en-IN';
      continuous = false;
      interimResults = true;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          this.onresult?.({
            resultIndex: 0,
            results: [{ isFinal: true, 0: { transcript: 'what is on today' } }],
          });
          this.onend?.();
        }, 50);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    // Chromium has its own under both names; the stub takes both.
    const w = window as unknown as Record<string, unknown>;
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
  });
  await page.goto('/rumi');
  await expect(page.locator('#rumi-input')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dictate' })).toHaveCount(0);
  // Consent in Settings → Voice.
  await page.goto('/settings');
  await page.locator('button[data-panel="rumi-voice"]').click();
  const panel = page.getByRole('dialog', { name: 'Talk to Rumi' });
  await expect(panel).toContainText('Chrome sends the audio to Google');
  await expect(panel).toContainText('Speech to text');
  await panel.getByLabel('I understand; show the microphone button').check();
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(panel).toContainText('The microphone shows in Rumi.');
  await accessible(page);
  await page.goto('/rumi');
  await page.getByRole('button', { name: 'Dictate' }).click();
  await expect(page.locator('#rumi-input')).toHaveValue('what is on today');
  await accessible(page);
});

test('Talk sends what was heard, reads the answer and listens again', async ({
  page,
}) => {
  // WI-142. Recognition hears one question, then nothing; the voice "reads" at once.
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    let turns = 0;
    class FakeRecognition {
      lang = 'en-IN';
      continuous = false;
      interimResults = true;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const first = turns++ === 0;
        setTimeout(() => {
          if (first)
            this.onresult?.({
              resultIndex: 0,
              results: [
                { isFinal: true, 0: { transcript: 'what is on today' } },
              ],
            });
          this.onend?.();
        }, 50);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
    w.__spoken = [] as string[];
    // The whole object, not its methods: WebKit's own cannot be overwritten in place.
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: (u: { text: string; onend?: () => void }) => {
          (w.__spoken as string[]).push(u.text);
          setTimeout(() => u.onend?.(), 20);
        },
        cancel: () => undefined,
        getVoices: () => [],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    });
  });
  // The microphone journey above gave consent in this workspace.
  await page.goto('/rumi');
  await page.getByRole('button', { name: 'Talk with Rumi' }).click();
  const bar = page.getByRole('status').filter({ hasText: 'Talk' });
  await expect(bar).toContainText('Sending what you said', { timeout: 5_000 });
  await expect(bar.getByRole('button', { name: 'Edit' })).toBeVisible();
  // Sent by itself after the pause, answered, read aloud, and then nothing more was heard.
  await expect(page.locator('article[data-role="owner"]').last()).toContainText(
    'what is on today',
    { timeout: 10_000 },
  );
  await expect(
    page.getByText('Nothing was heard, so Talk stopped.'),
  ).toBeVisible({
    timeout: 20_000,
  });
  const spoken = await page.evaluate(
    () => (window as unknown as { __spoken: string[] }).__spoken,
  );
  expect(spoken.filter((t) => t.trim()).length).toBeGreaterThan(0);
  await accessible(page);
});

test('Close the week on Progress: carry, drop, two questions, next week’s goals, closed', async ({
  page,
}) => {
  // WI-157 (ADR-039): the Weekly review is a card on Progress. The week it closes (last week,
  // or this week from Sunday 17:00) is given three goals, one of them done.
  const out = execFileSync(
    'pnpm',
    ['exec', 'tsx', 'scripts/e2e-close-week.ts'],
    {
      encoding: 'utf8',
      env: { ...process.env, E2E_DATABASE_URL: appEnv.DATABASE_URL },
    },
  );
  const { week } = JSON.parse(out.trim().split('\n').at(-1)!) as {
    week: string;
    evening: boolean;
  };
  await page.goto('/progress');
  // WI-170: the page shows a short card; the three parts open in a panel from its button.
  const summary = page.getByRole('region', { name: /^Close the week · / });
  await expect(summary).toContainText('to carry or drop');
  const openPanel = () =>
    summary
      .getByRole('button', { name: 'Close the week', exact: true })
      .click();
  await openPanel();
  const card = page.getByRole('dialog', { name: /^Close the week · / });
  await expect(card).toBeVisible();
  // (a) The goals done are one quiet line; the open ones are carried or dropped, nothing else.
  await expect(card).toContainText(
    '1 done: Close-week goal: read the queue chapter',
  );
  await expect(
    card.getByRole('button', { name: /^(Done|Reopen|Mark done)/ }),
  ).toHaveCount(0);
  await card
    .getByRole('button', { name: 'Drop: Close-week goal: tidy the notes' })
    .click();
  const dropped = card.locator('li', {
    hasText: 'Close-week goal: tidy the notes',
  });
  await expect(dropped).toContainText('Dropped');
  await card
    .getByRole('button', {
      name: 'Carry: Close-week goal: three mock interviews',
    })
    .click();
  await expect(
    card
      .locator('li', { hasText: 'Close-week goal: three mock interviews' })
      .first(),
  ).toContainText(/Carried/);
  await accessible(page);
  // (c) A goal for the week after it, the same list Goal shows (behind "Add a goal").
  await card.getByRole('button', { name: 'Add a goal' }).click();
  await card
    .getByRole('textbox', { name: /^A goal for/ })
    .fill('Finish Sliding Window');
  await card
    .getByRole('button', { name: 'Add to the week’s goals', exact: true })
    .click();
  await expect(card).toContainText('Finish Sliding Window');
  // (b) Two questions. What is typed survives the panel closing before it is saved (its draft).
  await card.getByLabel('What went well?').fill('Four mornings');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await openPanel();
  await expect(card.getByLabel('What went well?')).toHaveValue('Four mornings');
  // Then saved to the week's review before it closes.
  await card.getByLabel('What went well?').fill('Four mornings in a row');
  await card.getByLabel('What will you change?').fill('Start at eight');
  await card.getByRole('button', { name: 'Save answers' }).click();
  await expect(card.getByText('Answers saved.')).toBeVisible();
  await fitsPhone(page, '/progress');
  await page.goto('/progress');
  await openPanel();
  await expect(card.getByLabel('What went well?')).toHaveValue(
    'Four mornings in a row',
  );
  await expect(card.getByLabel('What will you change?')).toHaveValue(
    'Start at eight',
  );
  // Close the week: the card goes; the week is closed once.
  await card
    .getByRole('button', { name: 'Close the week', exact: true })
    .click();
  await expect(summary).toHaveCount(0);
  // The review reads the closed week back: its goals' outcomes, its answers, its numbers.
  await page.goto(`/review?week=${week}`);
  await expect(
    page.getByRole('heading', { name: /^Weekly review/, level: 1 }),
  ).toBeVisible();
  const read = page.getByRole('region', { name: 'The week', exact: true });
  await expect(read).toContainText('Closed on');
  await expect(read).toContainText(/\d of 7 days counted/);
  const goals = page.getByRole('region', { name: 'The week’s goals' });
  for (const [title, outcome] of [
    ['Close-week goal: read the queue chapter', 'Done'],
    ['Close-week goal: three mock interviews', 'Carried'],
    ['Close-week goal: tidy the notes', 'Dropped'],
  ])
    await expect(goals.locator('li', { hasText: title })).toContainText(
      outcome,
    );
  const answers = page.getByRole('region', { name: 'Answers' });
  await expect(answers).toContainText('Four mornings in a row');
  await expect(answers).toContainText('Start at eight');
  // Read only: no step, no form, no Complete; the weeks before it stay reachable.
  await expect(
    page.getByRole('navigation', { name: 'Review steps' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Complete review|Close the week/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Earlier week' })).toBeVisible();
  await accessible(page);
  // The review looks back: no link past this week.
  await page.goto('/review');
  const later = page.getByRole('link', { name: 'Later week' });
  if (await later.count()) await later.click();
  await expect(later).toHaveCount(0);
  await fitsPhone(page, `/review?week=${week}`);
});

test('four reminders in Settings, and no retired study line from the scheduler', async ({
  page,
}) => {
  // WI-153: Plan, Goal, Wrap and Revision, in that order, each with its own switch; the Study
  // nudges panel is gone and the scheduler writes no study line.
  await page.goto('/settings');
  const group = page.locator('#reminders');
  const labels = await group
    .locator('[data-setting-row]')
    .evaluateAll((rows) =>
      rows.map((r) => r.textContent ?? '').map((t) => t.trim()),
    );
  // WI-165: "Today" and "This device" stand before them; the four keep their order.
  const order = ['Plan', 'Goal', 'Wrap', 'Revision'].map((l) =>
    labels.findIndex((t) => t.startsWith(l)),
  );
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  await expect(page.locator('button[data-panel="reminder-study"]')).toHaveCount(
    0,
  );
  // Revision's time is behind its row and keeps the switch as it was.
  const revision = group.locator('[data-setting-row]', {
    hasText: 'Once a day, when something is due',
  });
  const revisionSwitch = revision.getByRole('switch');
  await expect(revisionSwitch).toHaveAttribute('aria-checked', 'false');
  await revision.getByRole('button', { name: /^Revision time/ }).click();
  const panel = page.getByRole('dialog', { name: 'Revision time' });
  await panel.getByLabel('Time', { exact: true }).fill('07:15');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(revision).toContainText('7:15 AM');
  await expect(revisionSwitch).toHaveAttribute('aria-checked', 'false');
  await revisionSwitch.click();
  await expect(revisionSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(revision).toContainText('7:15 AM');
  // WI-165: what still rings today is the group's first row, and quiet hours have their own.
  await expect(group.locator('[data-setting-row]').first()).toContainText(
    'Today',
  );
  // "Yours" names quiet hours too; the row is found by its own fact.
  const quiet = group.locator('[data-setting-row]', {
    hasText: 'only your own reminders ring',
  });
  await expect(quiet).toContainText('10:00 PM to 7:30 AM');
  await quiet.getByRole('button', { name: 'Change quiet hours' }).click();
  const hours = page.getByRole('dialog', { name: 'Quiet hours' });
  await hours.getByLabel('From', { exact: true }).fill('23:00');
  await hours.getByRole('button', { name: 'Save' }).click();
  await expect(quiet).toContainText('11:00 PM to 7:30 AM');
  await expect(group).toContainText('Quiet hours are 11:00 PM to 7:30 AM.');
  // Back, for the journeys after this one.
  await quiet.getByRole('button', { name: 'Change quiet hours' }).click();
  await hours.getByLabel('From', { exact: true }).fill('22:00');
  await hours.getByRole('button', { name: 'Save' }).click();
  await expect(quiet).toContainText('10:00 PM to 7:30 AM');
  await accessible(page);
  const run = await page.request.post('/api/notifications/process', {
    headers: { Authorization: `Bearer ${appEnv.CRON_SECRET}` },
  });
  expect(run.ok()).toBe(true);
  expect(await run.json()).toMatchObject({ lines: 0 });
  await page.goto('/today');
  await expect(page.getByRole('region', { name: /^Rumi · / })).toHaveCount(0);
});

test('the Rumi button shows on every page and the key opens the drawer', async ({
  page,
}) => {
  // WI-111: the round button carries Rumi's mark on a desktop too; ⌘/ or Ctrl+/ toggles it.
  for (const path of ['/jobs', '/dsa']) {
    await page.goto(path);
    // WI-113: a page had one of Rumi's poses in it; since WI-155 Practice and since WI-161
    // Jobs keep the pose for their empty state only (Jobs' sat in the rail it no longer has),
    // so a page with records shows the button alone.
    const button = page.locator('button[aria-controls="rumi-drawer"]');
    await expect(button).toBeVisible();
    await expect(
      button.locator('[data-rumi="mark"] img').first(),
    ).toBeVisible();
  }
  await page.keyboard.press('ControlOrMeta+/');
  const drawer = page.getByRole('dialog', { name: 'Rumi' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('textbox', { name: 'Ask Rumi' })).toBeFocused();
  // WI-162 (audit F), on purpose: the drawer opens on today's conversation; a new one shows
  // the questions, which follow the page it is open on (WI-117: Practice here).
  await drawer.getByRole('button', { name: 'New conversation' }).click();
  await expect(
    drawer.getByRole('button', { name: 'Which problem should I do next?' }),
  ).toBeVisible();
  await accessible(page);
  // The key works while typing, and closes the drawer again.
  await page.keyboard.press('ControlOrMeta+/');
  await expect(drawer).toBeHidden();
  await expect(
    page.locator('button[aria-controls="rumi-drawer"]'),
  ).toBeFocused();
  // WI-115: the owner can hide the button from its own ×, and Undo brings it back.
  await page.locator('button[aria-controls="rumi-drawer"]').hover();
  await page.getByRole('button', { name: 'Hide the Rumi button' }).click();
  await expect(page.locator('button[aria-controls="rumi-drawer"]')).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.locator('button[aria-controls="rumi-drawer"]'),
  ).toBeVisible();
  // Hidden again, Rumi still opens with the key.
  await page.locator('button[aria-controls="rumi-drawer"]').hover();
  await page.getByRole('button', { name: 'Hide the Rumi button' }).click();
  await expect(page.locator('button[aria-controls="rumi-drawer"]')).toHaveCount(
    0,
  );
  await page.keyboard.press('ControlOrMeta+/');
  await expect(drawer).toBeVisible();
});

test('the week draft adds a day and Undo takes it back', async ({ page }) => {
  // WI-107: next week is prepared from the routines first, then Rumi drafts around them. Since
  // WI-157 both are on Goal, with next week shown.
  const weekday = new Date(`${ownerDay(0)}T12:00:00Z`).getUTCDay();
  await page.goto(`/calendar?date=${ownerDay((8 - weekday) % 7 || 7)}`);
  // On a Sunday tomorrow is next week, and "Rumi proposes tomorrow" above has prepared it
  // already: Goal then has no Prepare, and the week's days are planned.
  const prepare = page.getByRole('button', {
    name: 'Prepare next week from my routines',
  });
  const draft = page.getByRole('button', { name: 'Draft next week with Rumi' });
  // The page first (WI-177: on a Monday the check ran while Goal was still loading, and read
  // the missing button as a Sunday's).
  await expect(prepare.or(draft).first()).toBeVisible();
  if (await prepare.isVisible()) {
    await prepare.click();
    await expect(
      page.getByText(/scheduled for next week|already prepared/),
    ).toBeVisible();
    await page.reload();
  } else expect(weekday).toBe(0);
  await draft.click();
  await expect(page).toHaveURL(/\/rumi\?c=/, { timeout: 20_000 });
  const card = page.getByRole('group', { name: /^Goals for / }).first();
  await expect(card).toContainText('Graphs: BFS');
  await accessible(page);
  await card.getByRole('button', { name: /^Add \d+ goals?$/ }).click();
  await expect(card).toContainText('Added');
  // WI-162: the plan card keeps its Undo after a reload too.
  await page.reload();
  const again = page.getByRole('group', { name: /^Goals for / }).first();
  await again.getByRole('button', { name: 'Undo' }).click();
  await expect(again.getByText('Undone')).toBeVisible();
});

test('Settings saves the dark theme and stays accessible', async ({ page }) => {
  await page.goto('/settings');
  await expect(
    page.getByRole('heading', { name: 'Settings', level: 1 }),
  ).toBeVisible();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await accessible(page);
  await page.goto('/today');
  await accessible(page);
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Light' }).check();
  // Text size (WI-087): Large scales the app; Default puts it back.
  await page.getByRole('radio', { name: 'Large', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-size', 'large');
  await accessible(page);
  await page.getByRole('radio', { name: 'Default' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-size', 'default');
  await fitsPhone(page, '/settings');

  // Sessions (WI-057): this device is listed and marked.
  await page
    .getByRole('button', { name: 'Devices you are signed in on' })
    .click();
  const panel = page.getByRole('dialog', { name: 'Devices' });
  await expect(panel).toContainText('This device');
  await accessible(page);
  // Crawlers get a plain refusal, not the login page.
  const robots = await page.request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /');
});

test('Settings tells the truth: a timezone is shown before it is saved, a closed panel says what it saved, the calendar reads connected, a link lands on its group', async ({
  page,
}) => {
  // WI-164, the Settings review of 2026-12-11.
  await page.goto('/settings');
  const account = page.locator('#account');
  // Review D: another zone is found by typing a city and shown with what it moves; nothing
  // is saved until it is confirmed.
  await expect(account).toContainText('America/Toronto');
  await account.getByRole('button', { name: 'Change your timezone' }).click();
  const zone = page.getByRole('dialog', { name: 'Your timezone' });
  await zone.getByLabel('Find a city').fill('kolk');
  // WI-166 (T2-8): a city that names one zone chooses it; Save then saves what was found.
  await expect(zone.getByRole('status')).toContainText('Chosen: Asia/Kolkata');
  // The select's label holds its options' text too, so it is found by its role.
  await expect(zone.getByRole('combobox')).toHaveValue('Asia/Kolkata');
  await zone.getByRole('button', { name: 'Save' }).click();
  await expect(zone.getByText('What this changes')).toBeVisible();
  await expect(zone).toContainText('there now');
  await expect(zone).toContainText('keep their clock time in the new zone');
  await expect(
    zone.getByRole('button', { name: 'Confirm these changes' }),
  ).toBeVisible();
  await zone.getByRole('button', { name: /^Close/ }).click();
  await page.reload();
  await expect(account).toContainText('America/Toronto');
  // Review I: a panel that closes on Save says what it saved under its group.
  await account.getByRole('button', { name: 'Change your name' }).click();
  await page
    .getByRole('dialog', { name: 'Your name' })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(account).toContainText(/Saved\. Home greets you as /);
  // Review A: back from Google the page says connected once, with no Connect button, and it
  // lands on the Calendar group.
  const calendar = page.locator('#calendar');
  await calendar
    .getByRole('button', { name: 'Connect Google Calendar' })
    .click();
  await page.waitForURL(/google=connected/);
  await expect(calendar).toContainText('Google Calendar connected.');
  await expect(calendar).toContainText('Silsila calendar');
  await expect(
    calendar.getByRole('button', { name: 'Connect Google Calendar' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Google Calendar' }),
  ).toBeInViewport();
  // A notice typed into the address is not believed while nothing agrees with it.
  await calendar
    .getByRole('button', { name: 'More for Google Calendar' })
    .click();
  await calendar.getByRole('button', { name: 'Disconnect' }).click();
  await page
    .getByRole('dialog', { name: 'Disconnect Google Calendar' })
    .getByRole('button', { name: 'Disconnect', exact: true })
    .click();
  await expect(
    calendar.getByRole('button', { name: 'Connect Google Calendar' }),
  ).toBeVisible();
  await page.goto('/settings?google=connected');
  await expect(calendar).not.toContainText('Google Calendar connected.');
  // Review H: a link to a group lands on that group after a full load.
  await page.goto('/settings#rumi');
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(200);
  await expect(
    page.getByRole('heading', { name: 'Rumi', exact: true }),
  ).toBeInViewport();
});

/** The owner's day as a label, `offset` days from today (America/Toronto, as appEnv sets). */
const ownerDay = (offset: number) => {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
  }).format(new Date());
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

test('Goal shows the target, the week’s goals, the days and the routines', async ({
  page,
}) => {
  // WI-133 gave Plan its journey; since WI-152 the page is Goal: the Target as one line, the
  // week as one list, the routines and ‹ › between weeks.
  await page.goto('/calendar');
  await expect(
    page.getByRole('heading', { name: 'Goal', level: 1 }),
  ).toBeVisible();
  // One list (2026-12-05): every goal once, under its day, Any day or Done. The goal of the
  // Focus journey is done.
  const week = page.getByRole('region', { name: /week’s goals/ });
  await expect(
    week.getByRole('region', { name: 'Completed this week so far' }),
  ).toContainText('Graphs: BFS practice');
  // A goal for the week in the owner's own words: the page's one add box, "Any day" first.
  const add = week.getByRole('form', { name: 'Add a goal', exact: true });
  await add
    .getByLabel('A goal for this week')
    .fill('Read two chapters of the networking book');
  await add
    .getByRole('button', { name: 'Add to the week’s goals', exact: true })
    .click();
  const any = week.getByRole('region', { name: 'Any day' });
  await expect(any).toContainText('Read two chapters of the networking book');
  // Start is only on today's goals: a goal for any day has Done and one menu.
  await expect(
    any.getByRole('button', { name: /^Start: Read two chapters/ }),
  ).toHaveCount(0);
  await accessible(page);
  // The menu moves it to today; there it has its Start. One press finishes it.
  await any
    .getByRole('button', {
      name: 'More for Read two chapters of the networking book',
    })
    .click();
  await any.getByRole('button', { name: 'Today', exact: true }).click();
  const todayGroup = week.getByRole('region', { name: /^Today/ });
  await expect(todayGroup).toContainText(
    'Read two chapters of the networking book',
  );
  await expect(
    todayGroup.getByRole('button', {
      name: 'Start: Read two chapters of the networking book',
    }),
  ).toBeVisible();
  await todayGroup
    .getByRole('button', {
      name: 'Done: Read two chapters of the networking book',
    })
    .click();
  await expect(
    week.getByRole('region', { name: 'Completed this week so far' }),
  ).toContainText('Read two chapters of the networking book (done)');
  await page.getByRole('button', { name: /^Routines · \d+/ }).click();
  const routines = page.getByRole('dialog', { name: 'Routines' });
  await expect(routines).toContainText('Morning DSA');
  await accessible(page);
  // A routine is added and deleted here (2026-12-05): Delete asks once, in place, and then
  // the routine is gone. The old "Remove routine (preview first)" saved it instead.
  await routines.getByRole('button', { name: 'Add routine' }).click();
  const newRoutine = routines.getByRole('form', { name: 'Add routine' });
  await newRoutine.getByLabel('Title').fill('Evening reading');
  await newRoutine.getByLabel('Start time').fill('20:00');
  await newRoutine.getByLabel('End time').fill('20:30');
  await newRoutine.getByRole('button', { name: 'Add routine' }).click();
  await expect(
    routines.getByRole('button', { name: 'Delete routine Evening reading' }),
  ).toBeVisible();
  await routines
    .getByRole('button', { name: 'Delete routine Evening reading' })
    .click();
  await routines
    .getByRole('form', { name: 'Delete routine Evening reading' })
    .getByRole('button', { name: 'Delete' })
    .click();
  // With the goals it had planned for a week already prepared, the answer counts them.
  await expect(routines).toContainText(
    /Deleted: Evening reading(\.|, with \d+ planned goals?\.)/,
  );
  await expect(
    routines.getByRole('button', { name: 'Delete routine Evening reading' }),
  ).toHaveCount(0);
  await expect(routines).toContainText('Morning DSA');
  await page.keyboard.press('Escape');
  await expect(routines).toBeHidden();
  await expect(
    page.getByRole('button', { name: /^Routines · \d+/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Next week' }).click();
  await expect(page).toHaveURL(/date=/);
  await expect(week).not.toContainText('Graphs: BFS practice');
  await page.getByRole('link', { name: 'Previous week' }).click();
  await expect(week).toContainText('Graphs: BFS practice');
  // The long-term goal is set here and is the one Today shows (WI-152; named so since WI-178).
  await page.getByRole('button', { name: 'Set a long-term goal' }).click();
  const target = page.getByRole('form', { name: 'Add long-term goal' });
  await target
    .getByLabel('Long-term goal', { exact: true })
    .fill('Backend offer');
  await target.getByRole('button', { name: 'Set long-term goal' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Your goals' })).toContainText(
    'Backend offer',
  );
  // The short-term goal beside it, from its own panel.
  await page.getByRole('button', { name: 'Set a short-term goal' }).click();
  const short = page.getByRole('form', { name: 'Add short-term goal' });
  await short
    .getByLabel('Short-term goal', { exact: true })
    .fill('Finish Sliding Window');
  await short.getByRole('button', { name: 'Set short-term goal' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Your goals' })).toContainText(
    'Finish Sliding Window',
  );
  await fitsPhone(page, '/calendar');
});

test('a past day closes with each goal left decided', async ({ page }) => {
  // WI-133: Close the Day (WI-029) had no journey. Yesterday gets a goal nobody recorded,
  // then Close the day lets it go and the day reads as reviewed. Since WI-152 the day's
  // review opens from More, never from the top of the page.
  const yesterday = ownerDay(-1);
  await page.goto(`/today?date=${yesterday}`);
  await page.getByRole('button', { name: 'Add a goal' }).first().click();
  const form = page.getByRole('form', { name: 'Add a goal' });
  await form.getByLabel('What is the goal?').fill('Heaps reading');
  await form.getByLabel(/^Start time/).fill('09:00');
  await form.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    page.locator('li[data-row]', { hasText: 'Heaps reading' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close the day' }).first().click();
  const panel = page.getByRole('dialog', { name: 'Close the day' });
  await expect(panel).toContainText('What happened');
  await accessible(page);
  await panel.getByLabel('One line (optional)').fill('Short on sleep');
  await panel
    .getByRole('group', { name: /Heaps reading/ })
    .getByLabel(/Let go/)
    .check();
  await panel
    .getByRole('button', { name: 'Close the day', exact: true })
    .click();
  await expect(panel).toBeHidden();
  await expect(
    page.locator('li[data-row]', { hasText: 'Heaps reading' }),
  ).toContainText(/Let go|Skipped/);
  await expect(page.getByRole('button', { name: 'Close the day' })).toHaveCount(
    0,
  );
  await accessible(page);
});

test('⌘K opens a place and adds a note', async ({ page }) => {
  // WI-133: the command bar (WI-036) had no journey: a place by its name, and its one write.
  await page.goto('/today');
  await page.keyboard.press('ControlOrMeta+k');
  const bar = page.getByRole('dialog', { name: 'Command bar' });
  await expect(bar).toBeVisible();
  await accessible(page);
  // The page is Goal now; its old name still finds it.
  await bar.getByRole('combobox').fill('plan');
  await bar.getByRole('option', { name: /Go to · Goal/ }).click();
  await page.waitForURL(/\/calendar/);
  await page.keyboard.press('ControlOrMeta+k');
  await bar.getByRole('combobox').fill('Call the recruiter back');
  await bar
    .getByRole('option', { name: /Add a note · “Call the recruiter back”/ })
    .click();
  await expect(bar.getByRole('status')).toHaveText('Saved to Today.');
  await page.keyboard.press('Escape');
  // Home no longer shows the notes (WI-178, the owner's ask: "Write a note" was not used);
  // a note is still saved from ⌘K, as said above.
});

test('Practice holds the DSA curriculum: three phases, lessons, due today and the old links', async ({
  page,
}) => {
  // The owner's earlier "Two Sum" has no link, so only its title resembles a baseline
  // problem. Nothing is classified from a title: it would block the cutover until the owner
  // says where it belongs, which is choosing its phase.
  await page.goto('/dsa');
  await page
    .locator('[data-problem]', { hasText: 'Two Sum' })
    .getByRole('link', { name: 'Two Sum' })
    .click();
  await page.getByRole('button', { name: 'More for Two Sum' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('form', { name: 'Edit problem' });
  await edit.getByLabel('Phase').selectOption('VARIATIONS');
  await edit.getByRole('button', { name: 'Save problem' }).click();
  await expect(page.locator('[data-ui="eyebrow"]')).toContainText('Variations');
  // WI-147. The curriculum arrives the way a legacy workspace had it, is classified by the
  // manifest and cut over to Practice; the journey then reads it as the owner.
  const out = execFileSync(
    'pnpm',
    ['exec', 'tsx', 'scripts/e2e-curriculum.ts'],
    {
      encoding: 'utf8',
      env: { ...process.env, E2E_DATABASE_URL: appEnv.DATABASE_URL },
    },
  );
  const ids = JSON.parse(out.trim().split('\n').at(-1)!) as {
    roadmapId: string;
    lessonId: string;
    questionId: string;
    pseId: string;
  };
  pse.id = ids.pseId;
  // A write through the app drops its snapshots: the owner's own problem, unclassified.
  await page.goto('/dsa');
  await page.getByRole('button', { name: 'Add a problem' }).click();
  const add = page.getByRole('form', { name: 'Add problem' });
  await add.getByLabel('Title').fill('My own puzzle');
  await add.getByLabel('Pattern').selectOption({ label: 'Arrays' });
  // The form offers the open phase; the owner leaves this one unclassified.
  await add.getByLabel('Phase').selectOption('');
  await add.getByRole('button', { name: 'Add problem' }).click();
  // The save has to land before the next page is asked for: it is what drops the snapshots.
  await expect(add).toBeHidden();

  // Essentials by default; each phase is a section with its own count that opens in place,
  // one at a time, none locked (WI-155: sections, not tabs; the open one is highlighted).
  await page.goto('/dsa');
  const phases = page.locator('[data-ui="practice-phases"]');
  await expect(
    phases.getByRole('link', { name: /^Essentials/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(phases.locator('[data-open]')).toHaveCount(1);
  await expect(phases.locator('[data-open]')).toHaveAttribute(
    'data-phase',
    'essentials',
  );
  await expect(phases).toContainText('0 of 133 solved');
  // 44 from the curriculum and the owner's own Two Sum, attempted above: solved is any
  // attempt (WI-155).
  await expect(phases).toContainText('1 of 45 solved');
  await expect(phases).toContainText('0 of 42 solved');
  // The banner is what the owner is studying now: the topic made current on the first run.
  const banner = page.locator('[data-ui="study-banner"]');
  await expect(banner).toContainText(/^Current study/);
  // No pattern opens by itself (WI-155); one opens from the keyboard, with only its problems.
  const band = page.getByRole('button', { name: /^Two Pointers/ });
  await expect(band).toHaveAttribute('aria-expanded', 'false');
  await band.focus();
  await page.keyboard.press('Enter');
  await expect(band).toHaveAttribute('aria-expanded', 'true');
  const pattern = page.locator('[data-pattern]', { has: band });
  await expect(pattern.locator('[data-problem]').first()).toBeVisible();
  await expect(pattern).not.toContainText('Learn:');
  await expect(pattern).not.toContainText('Work on this pattern');
  await expect(
    page.getByRole('button', { name: 'Copy topic for ChatGPT' }),
  ).toHaveCount(0);
  await accessible(page);
  // Start on a pattern makes it the current study: the banner follows, and no timer starts.
  await pattern.getByRole('button', { name: 'Start Two Pointers' }).click();
  await expect(banner).toContainText('Two Pointers · 0 of 6 solved');
  // A problem's name starts with a capital on screen (WI-174, the owner's rule).
  await expect(banner).toContainText('Next: Valid palindrome');
  await expect(page).toHaveURL(/\/dsa/);
  // The opened pattern stays open, and is in the address.
  await expect(band).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL(/[?&]p=/);
  // Mark done: "Done ✓", quieter, and Not done undoes it. The banner offers the next.
  await pattern
    .getByRole('button', { name: 'Mark done: Two Pointers' })
    .click();
  await expect(band).toContainText('Done ✓');
  await expect(pattern).toHaveAttribute('data-complete', 'true');
  await expect(banner).toContainText('Next pattern');
  await pattern.getByRole('button', { name: 'Not done: Two Pointers' }).click();
  await expect(band).toContainText('0 of 6 solved');
  await expect(banner).toContainText('Next: Valid palindrome');
  await accessible(page);

  // A filter narrows the rows and never the progress; Find a problem searches every phase
  // (UX-14), whichever one is open.
  await page.goto('/dsa?phase=essentials&q=median');
  await expect(phases).toHaveCount(0);
  await expect(page.locator('[data-problem]')).toHaveCount(3);

  // The open phase is the address: shareable, and an explicit one wins. Without one the page
  // opens where the current study is, never on the one that was open last.
  await page.goto('/dsa');
  await phases.getByRole('link', { name: /^Variations/ }).click();
  await expect(page).toHaveURL(/phase=variations/);
  await expect(
    phases.getByRole('link', { name: /^Variations/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(
    phases.getByRole('link', { name: /^Essentials/ }),
  ).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-pattern]').first()).toBeVisible();
  await page.goto('/dsa');
  await expect(
    phases.getByRole('link', { name: /^Essentials/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await page.goto('/dsa?phase=advanced');
  await expect(phases.getByRole('link', { name: /^Advanced/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  // Foundations is a pattern like the others: its lessons open in place, counted as done.
  await page.goto('/dsa');
  const foundations = page.getByRole('button', { name: /^Foundations/ });
  await expect(foundations).toContainText(/\d+ of \d+ done/);
  await foundations.click();
  await expect(
    page
      .locator('[data-pattern]', { has: foundations })
      .locator('[data-lesson]')
      .first(),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Mark done: Foundations' }),
  ).toBeVisible();

  // The owner's own problems wait under the phases, never in one.
  await page.goto('/dsa');
  const needs = page.locator('#p-needs-classification');
  await expect(needs).toContainText('My own puzzle');
  await expect(needs).not.toContainText('Two Sum');
  await accessible(page);

  // The Roadmap page no longer lists the DSA curriculum; the other roadmaps stay.
  await page.goto('/roadmap');
  await expect(page.getByText('Backend engineering').first()).toBeVisible();
  await expect(page.getByText('DSA patterns')).toHaveCount(0);
  // An old bookmark of a lesson lands on that lesson; one of a question on its problem.
  await page.goto(
    `/roadmap/${ids.roadmapId}?section=Lessons#item-${ids.lessonId}`,
  );
  await expect(page).toHaveURL(new RegExp(`/dsa/learn/${ids.lessonId}$`));
  await expect(
    page.getByRole('heading', { name: 'Two Pointers', level: 1 }),
  ).toBeVisible();
  await accessible(page);
  // Marking the lesson done is a lesson's mark: Practice counts it, and no attempt appears.
  await page.keyboard.press('d');
  await expect(page.locator('[data-ui="lesson-facts"]')).toContainText(
    /^1 of \d+ done/,
  );
  await page.goto(`/roadmap/${ids.roadmapId}#item-${ids.questionId}`);
  await expect(page).toHaveURL(/\/dsa\/[a-z0-9]+\?from=/);
  await expect(
    page.getByRole('heading', { name: 'two sum', level: 1 }),
  ).toBeVisible();
  // WI-152, the engineer's flow: a Practice item is one of the week's goals and runs through
  // the same Start as anyone's goal. Add to this week is one item in the ⋯ (WI-155).
  await page.getByRole('button', { name: 'More for two sum' }).click();
  await page
    .getByRole('button', { name: 'Add to this week', exact: true })
    .click();
  await expect(page.getByText('Added to this week’s goals.')).toBeVisible();
  // The study prompt is in the ⋯ too.
  await page.getByRole('button', { name: 'More for two sum' }).click();
  await page.getByRole('button', { name: 'Copy the study prompt' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Copy the study prompt' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  // The week is on Goal (Home's "This week" left it in WI-178).
  await page.goto('/calendar');
  await expect(
    page.getByRole('region', { name: /This week’s goals/ }),
  ).toContainText('Practise two sum');
  // Start from the problem (its length and Start), into Focus.
  await page.goto(`/roadmap/${ids.roadmapId}#item-${ids.questionId}`);
  await page.waitForURL(/\/dsa\/[a-z0-9]+\?from=/);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForURL(/\/focus\?block=/);
  // WI-154: paused at once, under a minute, it is still paused. Practice says so and offers
  // Resume, never a second Start, and paused Focus offers Done beside Resume.
  await page
    .getByRole('region', { name: 'Focus session', exact: true })
    .getByRole('button', { name: /^Pause/ })
    .click();
  const pausedCard = page.getByRole('region', {
    name: 'Paused focus session',
  });
  await expect(pausedCard).toBeVisible();
  await page.goto('/dsa');
  const rec = page.getByRole('region', { name: 'Next in Practice' });
  await expect(rec).toContainText(/^Paused/);
  await expect(rec).toContainText('Paused today');
  await expect(rec.getByRole('link', { name: 'two sum' })).toBeVisible();
  await expect(rec.getByRole('button', { name: 'Start' })).toHaveCount(0);
  await rec.getByRole('link', { name: 'Resume' }).click();
  await page.waitForURL(/\/focus\?block=/);
  await timeOver(page);
  await pausedCard.getByRole('button', { name: /^Done/ }).click();
  await page.waitForURL(/\/dsa\/[a-z0-9]+\?block=/);
  await page.getByRole('button', { name: 'On my own', exact: true }).click();
  await expect(page.getByText(/Saved: on my own/)).toBeVisible();
  // Start used one place on today's list: there is one, and it is done (finished goals fold
  // into "Completed", last in the card since WI-183).
  await page.goto('/today');
  await page.getByRole('button', { name: /^Completed · \d+ done/ }).click();
  await expect(
    page.getByRole('button', { name: 'Details: two sum', exact: true }),
  ).toHaveCount(1);
  // "Practise two sum" is met by the recorded attempt; the week counts it once.
  await page.goto('/calendar');
  await expect(
    page.getByRole('region', { name: /week’s goals/ }),
  ).toContainText('Practise two sum (done)');
  await fitsPhone(page, '/dsa?phase=essentials');
  await fitsPhone(page, `/dsa/learn/${ids.lessonId}`);
});

test('a practical engineering item: copy the exercise prompt, add it to this week, Start, finish from Focus', async ({
  page,
}) => {
  // WI-148. The roadmap came with the curriculum in the journey above. Nothing is stored for
  // an exercise: the item carries its specification and the prompt that generates it.
  await page.goto('/roadmap');
  await expect(
    page.getByText('Practical Software Engineering').first(),
  ).toBeVisible();
  // WI-159 (decision 5): a ready roadmap the workspace does not have yet is one press away.
  await page.getByRole('button', { name: 'Add a ready roadmap' }).click();
  const ready = page.getByRole('list', { name: 'Ready roadmaps' });
  await expect(ready.locator('[data-ready-roadmap]')).toHaveCount(1);
  await expect(ready).toContainText('Interview stories');
  await expect(ready).toContainText('2 items');
  await ready.getByRole('button', { name: 'Add Interview stories' }).click();
  await expect(
    page.locator('[data-roadmap]', { hasText: 'Interview stories' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add a ready roadmap' }),
  ).toHaveCount(0);
  await accessible(page);

  await page.goto(
    `/roadmap/${pse.id}?section=${encodeURIComponent('03 · Debugging & Bug Squash')}`,
  );
  // The part's own name (WI-159, U: "Part 03", never "week"), the code prefix left out (X).
  await expect(
    page.getByRole('heading', { name: 'Debugging & Bug Squash', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Part 03 of 10' }),
  ).toBeVisible();
  const row = page.locator('[id^="week-item-"]', {
    hasText: 'Unfamiliar repository bug squash',
  });
  await expect(row).not.toContainText('PSE-12');
  const toggle = row.locator('button[data-item]');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
  await expect(row).toContainText('Done when');
  // The specification is on the row as one line, "Covers:", a long one opened with "more"
  // (WI-159's polish; no Details toggle).
  const covers = row.locator('[data-ui="item-covers"]');
  await expect(covers).toContainText('Covers:');
  await expect(row.getByRole('button', { name: 'Details' })).toHaveCount(0);
  const more = covers.getByRole('button', { name: /^more/ });
  if (await more.count()) await more.click();
  await expect(covers).toContainText('Time box: 90 minutes');
  await expect(covers).toContainText('Tool mode: Independent');
  // The prompt's first stage generates the exercise and is one press, Copy prompt; its three
  // follow-ups are under the caret beside it (WI-159, decision 3, and its polish); the whole
  // list is in Edit roadmap → Advanced.
  const copied = row
    .getByText('Copied · paste it into Claude or ChatGPT')
    .or(page.getByLabel(/Clipboard unavailable here/));
  const byHand = page.getByRole('dialog', { name: 'Copy the prompt' });
  await row.getByRole('button', { name: 'More prompts' }).click();
  const prompts = row.locator('[data-ui="more-menu-items"]:visible');
  await expect(prompts.getByRole('button')).toHaveText([
    'Hint, not the answer',
    'Review my work',
    'Debrief and takeaway',
  ]);
  await prompts.getByRole('button', { name: 'Review my work' }).click();
  // Copied, or shown to copy by hand where the clipboard is unavailable.
  await expect(copied).toBeVisible();
  if (await byHand.isVisible()) await page.keyboard.press('Escape');
  await row.getByRole('button', { name: 'Copy prompt', exact: true }).click();
  await expect(copied).toBeVisible();
  if (await byHand.isVisible()) await page.keyboard.press('Escape');
  // Copying the prompt studies nothing by itself: the item is still not started (WI-158).
  await expect(row).toHaveAttribute('data-status', 'not_started');
  // The breadcrumb leads back to this roadmap on the Roadmap page (WI-158, WI-159).
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.getByRole('link', { name: 'Roadmap' })).toHaveAttribute(
    'href',
    '/roadmap',
  );
  await expect(
    crumbs.getByRole('link', { name: 'Practical Software Engineering' }),
  ).toHaveAttribute('href', `/roadmap?open=${pse.id}`);
  await accessible(page);

  // One way to make it a goal (WI-159, decision 4): Add to this week, with a day and a time.
  await row.getByRole('button', { name: /^More for / }).click();
  await expect(
    row.getByRole('button', { name: 'Schedule', exact: true }),
  ).toHaveCount(0);
  await row.getByRole('button', { name: 'Add to this week' }).click();
  const week = page.getByRole('dialog', { name: 'Add to this week' });
  await week.getByLabel('Day').selectOption({ index: 1 });
  // Early enough to be past whenever the journey runs (at 06:30 a run before that hour made it
  // Home's Up next, off its row; seen 2026-12-16), and after the 00:40 goal of an earlier
  // journey, which stays the one Home leads with.
  await week.getByLabel('Time (optional)').fill('00:50');
  await week
    .getByRole('button', { name: 'Add to this week', exact: true })
    .click();
  await expect(week).toBeHidden();
  // No tick on an item that is not done (WI-167, T1-13).
  await expect(row).toContainText(/This week · \w{3}/);
  await expect(row).not.toContainText(/This week · \w{3} ✓/);
  await expect(row.getByRole('link', { name: 'Open Goal' })).toHaveAttribute(
    'href',
    '/calendar',
  );
  // A second press says so (WI-158).
  await row.getByRole('button', { name: /^More for / }).click();
  await row.getByRole('button', { name: 'Add to this week' }).click();
  await week
    .getByRole('button', { name: 'Add to this week', exact: true })
    .click();
  await expect(page.getByText('Already in this week.')).toBeVisible();
  // The goal is on today's list, named as the screen names the item.
  await page.goto('/today');
  await page
    .getByRole('button', {
      name: 'Details: Unfamiliar repository bug squash',
    })
    .click();
  const back = page.getByRole('link', {
    name: 'Open the item: Unfamiliar repository bug squash',
  });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/roadmap/${pse.id}`));

  // Start (Practice's quick-log path): the goal's session opens Focus; Done there brings the
  // owner back to the item, which asks "Done with this lesson?" (WI-159, decision 1).
  const open = page.locator('[id^="week-item-"]', {
    hasText: 'Unfamiliar repository bug squash',
  });
  const openToggle = open.locator('button[data-item]');
  if ((await openToggle.getAttribute('aria-expanded')) !== 'true')
    await openToggle.click();
  await expect(open.getByLabel('Session length')).toHaveValue('90');
  await open.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForURL(/\/focus\?block=/);
  await timeOver(page);
  await page
    .getByRole('region', { name: 'Focus session', exact: true })
    .getByRole('button', { name: /^Done/ })
    .click();
  await page.waitForURL(new RegExp(`/roadmap/${pse.id}\\?.*block=`));
  const ask = page.getByRole('group', { name: 'Done with this lesson?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('[data-ui="week-head-facts"]')).toContainText(
    '1 done',
  );
  await expect(page).not.toHaveURL(/block=/);
  await fitsPhone(
    page,
    `/roadmap/${pse.id}?section=${encodeURIComponent('03 · Debugging & Bug Squash')}`,
  );
});

test('Version 2: one streak on Today, the bell, Progress, the reminders switch and a smaller Practice', async ({
  page,
}) => {
  // The streak is on every page beside the logo and leads to Progress (WI-150). The journeys
  // before this one recorded an attempt today, so today counts.
  await page.goto('/today');
  // One streak, in the header of every page, Home too (2026-12-05): the pill says whether
  // today counts, and Home draws no second streak.
  await expect(
    page.getByRole('link', { name: /^Streak: day \d+\s*, today counts/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /^Streak: day/ })).toHaveCount(1);
  // Home leads with the long-term goal as its heading (WI-178); the week's count is Goal's.
  await expect(
    page.getByRole('group', { name: 'Your goals' }).getByRole('heading', {
      level: 1,
    }),
  ).toBeVisible();
  // The bell is on every page and has two lists (2026-12-04): what was sent, with Mark all
  // read, and what waits to be done, each with Clear. Its number is the unread plus the
  // to-dos.
  await page.getByRole('button', { name: /^Notifications:/ }).click();
  const attention = page.getByRole('dialog', { name: 'Notifications' });
  await expect(attention).toBeVisible();
  // New is there only when something is (WI-174); To do always is.
  await expect(
    attention.getByRole('heading', { name: /^To do/ }),
  ).toBeVisible();
  await accessible(page);
  // Rumi's morning line of an earlier journey is in the list; one press clears them all,
  // and the list is then empty (2026-12-05).
  const all = attention.getByRole('button', {
    name: 'Clear all notifications',
  });
  if (await all.count()) {
    await all.click();
    await expect(all).toHaveCount(0);
    await expect(
      attention.getByRole('heading', { name: /^New/, level: 3 }),
    ).toHaveCount(0);
  }
  // A cleared to-do leaves the bell, and the bell stops counting it.
  const rest = attention.getByRole('button', { name: /^Clear:/ }).first();
  if (await rest.count()) {
    const before = await attention
      .getByRole('button', { name: /^Clear:/ })
      .count();
    await rest.click();
    await expect(
      attention.getByRole('button', { name: /^Clear:/ }),
    ).toHaveCount(before - 1);
  }
  await page.keyboard.press('Escape');
  await expect(attention).toBeHidden();
  // Log what I did stays in view under the day's list, with the time the work ended.
  await page
    .getByRole('button', { name: 'Did something else' })
    .first()
    .click();
  const log = page.getByRole('dialog', { name: 'Did something else' });
  await expect(log.getByLabel('Ended at')).toBeVisible();
  await page.keyboard.press('Escape');
  await accessible(page);
  await fitsPhone(page, '/today');

  await page.goto('/jobs');
  // The same bell on another page.
  await expect(
    page.getByRole('button', { name: /^Notifications:/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: /^Streak: day \d+/ }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(
    page.getByRole('heading', { name: 'Progress', level: 1 }),
  ).toBeVisible();
  // One card for this week (WI-157, ADR-039): the streak, "N of M goals · N of 7 days
  // counted" (one goal counts once, however many days) and the time recorded. The sessions
  // commitment is gone.
  const week = page.getByRole('region', { name: 'This week', exact: true });
  await expect(week.getByRole('heading', { level: 2 })).toContainText(
    /^Day \d+/,
  );
  await expect(week).toContainText(/\d+ of \d+ goals? · \d of 7 days counted/);
  await expect(week).toContainText(/recorded/);
  await expect(page.getByText(/commitment|of \d+ sessions/)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Change the commitment' }),
  ).toHaveCount(0);
  // WI-171: this sprint so far, as bubbles in the season line's place; Look back opens from it.
  const sprint = page.getByRole('region', { name: 'This sprint so far' });
  await expect(sprint).toContainText(
    /Since \d+ \w+( \d{4})? · (\d+ days?|day \d+ of \d+)/,
  );
  await expect(page.getByRole('link', { name: 'Look back' })).toHaveAttribute(
    'href',
    '/review/look-back',
  );
  await expect(
    page
      .getByRole('navigation', { name: 'Main navigation' })
      .first()
      .getByRole('link', { name: 'Progress' }),
  ).toHaveAttribute('aria-current', 'page');
  await accessible(page);
  await fitsPhone(page, '/progress');

  // The Plan reminder (WI-153): its own switch, on in a new workspace.
  await page.goto('/settings');
  const row = page.locator('[data-setting-row]', {
    hasText: 'An hour before the first goal',
  });
  const plan = row.getByRole('switch');
  await expect(plan).toHaveAttribute('aria-checked', 'true');
  await plan.click();
  await expect(plan).toHaveAttribute('aria-checked', 'false');
  await plan.click();
  await expect(plan).toHaveAttribute('aria-checked', 'true');
  await accessible(page);

  // Practice: the current study with its next item and Start, filters behind one link.
  await page.goto('/dsa?phase=essentials');
  const next = page.locator('[data-ui="study-banner"]');
  await expect(next).toContainText(/^Current study/);
  await expect(next.getByRole('heading', { level: 2 })).toContainText(
    'Two Pointers',
  );
  await expect(
    next.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Search all phases')).toBeHidden();
  await page.getByRole('button', { name: 'Find a problem' }).click();
  await expect(page.getByRole('searchbox').first()).toBeVisible();
  await accessible(page);
  await fitsPhone(page, '/dsa');

  // WI-162 (UX-7), on purpose: Rumi's first screen is one line and the questions; the streak
  // is the header's pill, not a second line in the chat.
  await page.goto('/rumi');
  await expect(page.getByText(/days counted this week/)).toHaveCount(0);
  await expect(
    page.getByText('I never read your notes.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'I did some work. Log it for me.' }),
  ).toBeVisible();
});

test('every page loads without a page error, a console error or a CSP violation', async ({
  page,
}) => {
  // WI-145: Today failed hydration (a form inside a <p>) with no journey noticing, and Firefox
  // reported Zod's eval probe as a CSP violation on the pages with client forms. This walks
  // every page, the ones no journey opens included, and fails on any of the three.
  const problems: string[] = [];
  page.on('pageerror', (e) =>
    problems.push(`pageerror ${page.url()}: ${e.message}`),
  );
  page.on('console', (m) => {
    if (m.type() === 'error')
      problems.push(`console ${page.url()}: ${m.text()}`);
  });
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
    ),
  );
  const firstLink = async (list: string, pattern: RegExp) => {
    await page.goto(list);
    const hrefs = await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
    return hrefs.find((h) => pattern.test(h));
  };
  const details = [
    await firstLink('/dsa', /^\/dsa\/(?!drill)[a-z0-9]{20,}$/),
    await firstLink('/jobs', /^\/jobs\/[a-z0-9]{20,}$/),
    await firstLink('/roadmap', /^\/roadmap\/(?!deck)[a-z0-9]{20,}/),
  ];
  expect(details.every(Boolean)).toBe(true);
  for (const path of [
    '/today',
    '/calendar',
    '/roadmap',
    '/roadmap/deck',
    '/dsa',
    '/dsa/drill',
    '/jobs',
    '/progress',
    '/review',
    '/review/look-back',
    '/rumi',
    '/settings',
    '/learn',
    '/privacy',
    ...(details as string[]),
  ]) {
    await page.goto(path);
    await expect(page).toHaveTitle(/\S/);
    // The case that broke: yesterday is quiet after the close-day journey (one goal, none
    // recorded), so the top of Today holds the "Let go" form whenever no goal is ahead.
    if (path === '/today')
      test.info().annotations.push({
        type: 'let-go form on Today',
        description: String(
          await page
            .getByRole('button', { name: "Let go of yesterday's goals" })
            .count(),
        ),
      });
    // Hydration runs after the load; give React its moment to report.
    await page.waitForLoadState('networkidle');
  }
  expect(problems).toEqual([]);
});

test('a missing record answers 404, not the not-found page with 200', async ({
  page,
}) => {
  // WI-168 (the final audit's T2-18): no loading boundary sits above a page that can be
  // missing, so its notFound() decides the status before anything streams.
  for (const path of [
    '/jobs/no-such-application',
    '/dsa/no-such-problem',
    '/dsa/learn/no-such-lesson',
    '/roadmap/no-such-roadmap',
    '/sprints/no-such-sprint',
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
  // A page that exists still answers 200.
  expect((await page.goto('/today'))?.status()).toBe(200);
});

test('Start fresh keeps the sprint, clears the activity and counts the next sprint’s days', async ({
  page,
}) => {
  // WI-169 (ADR-044). Last, because it clears what the journeys before it made.
  await page.goto('/settings#data');
  await page.getByRole('button', { name: 'Start fresh' }).first().click();
  const panel = page.getByRole('dialog', { name: 'Start fresh' });
  await expect(panel.getByTestId('stretch-line')).toContainText('goals');
  await accessible(page);
  await panel.getByRole('button', { name: 'Next' }).first().click();
  await panel.getByLabel('Name').fill('Journeys sprint');
  await panel.getByLabel('What I learnt (optional)').fill('Mornings work');
  await panel.getByLabel('7 days').check();
  await panel.getByRole('button', { name: 'Next' }).last().click();
  const go = panel.getByRole('button', { name: 'Save and start fresh' });
  await expect(go).toBeDisabled();
  await panel.getByLabel('Type RESET to start fresh').fill('RESET');
  await expect(go).toBeEnabled();
  await go.click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByTestId('sprint-chip')).toHaveText('Day 1 of 7');
  await accessible(page);
  // The kept sprint is on Progress, with its own page and its report.
  await page.goto('/progress#sprints');
  await page.getByRole('link', { name: 'Journeys sprint' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Journeys sprint',
  );
  await expect(page.getByText('Mornings work')).toBeVisible();
  await accessible(page);
  await fitsPhone(page, page.url().replace(/^https?:\/\/[^/]+/, ''));
  const report = await page.request.get(
    `${new URL(page.url()).pathname.replace('/sprints/', '/api/sprints/')}/report`,
  );
  expect(report.status()).toBe(200);
  expect(await report.text()).toContain('Journeys sprint');
  // Jobs and the week's goals are empty again.
  await page.goto('/jobs');
  await expect(page.getByText(/Your move/)).toHaveCount(0);
});

test('a goal made one of the Big 3 gives its ticket when done (WI-179)', async ({
  page,
}) => {
  await page.goto('/calendar');
  const goal = `Big three ${Date.now()}`;
  await page.getByLabel(/^A goal for/).fill(goal);
  await page.getByRole('button', { name: 'Add to the week’s goals' }).click();
  // The goal's own row on the list (the strip above holds a ticket of it too).
  const row = page.locator('li[data-menu-room]', { hasText: goal });
  await expect(row).toBeVisible();
  // ⋯ → Make it a Big 3: the strip above the list holds it, the row wears a star.
  await page.getByRole('button', { name: `More for ${goal}` }).click();
  await page.getByRole('button', { name: 'Make it a Big 3' }).click();
  const strip = page.getByRole('region', { name: 'This week’s Big 3' });
  await expect(strip).toContainText(goal);
  await expect(
    row.getByRole('img', { name: 'One of this week’s Big 3' }),
  ).toBeVisible();
  await accessible(page);
  // Done gives the ticket, with the facts and a way to close it.
  await row.getByRole('button', { name: /^Done/ }).first().click();
  const ticket = page.getByRole('region', { name: 'Big 3 ticket' });
  await expect(ticket).toContainText(goal);
  await expect(ticket).toContainText(/Big 3: \d of \d done/);
  await ticket.getByRole('button', { name: 'Close the ticket' }).click();
  await expect(ticket).toHaveCount(0);
  // Home says the Big 3 in one quiet line; Progress keeps the ticket in its book.
  await page.goto('/today');
  await expect(page.getByRole('link', { name: 'Big 3' })).toBeVisible();
  await page.goto('/progress');
  await expect(page.getByRole('region', { name: 'Ticket book' })).toContainText(
    goal,
  );
  await fitsPhone(page, '/calendar');
});
