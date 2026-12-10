/**
 * WI-162, Part 6: Rumi reads what the screens show. `get_goals` through Home's and Goal's own
 * loaders, the week's line as Progress says it, job steps while Jobs is on, the week mode of
 * `get_activity`, the next step in `get_jobs`, "Rumi knows" as its own list, and the cap on
 * every read.
 */
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';

vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));

import { runTool } from '../src/features/agent/tools';
import {
  systemPrompt,
  toolContent,
  trimLists,
  TOOL_RESULT_MAX,
} from '../src/features/agent/domain';
import { collectIds } from '../src/features/agent/write-domain';
import { addDayGoal, finishGoal } from '../src/features/quicklog/goals';
import { addOwnGoal } from '../src/features/week/service';
import { createApplication } from '../src/features/jobs/applications';
import { progressPage } from '../src/features/progress/page-data';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const day = '2026-11-04'; // a Wednesday
const monday = '2026-11-02';
const now = localInstant(day, '10:00', zone);

describe('the cap on every read (Part 6, pure)', () => {
  it('drops items from the longest list and says how many it left out', () => {
    const big = {
      head: 'kept',
      rows: Array.from({ length: 200 }, (_, i) => ({
        n: i,
        text: 'x'.repeat(40),
      })),
      small: [1, 2, 3],
    };
    const out = trimLists(big, TOOL_RESULT_MAX) as typeof big & {
      rowsLeftOut: number;
    };
    expect(JSON.stringify(out).length).toBeLessThanOrEqual(TOOL_RESULT_MAX);
    expect(out.head).toBe('kept');
    expect(out.small).toEqual([1, 2, 3]);
    expect(out.rows.length + out.rowsLeftOut).toBe(200);
    // The first items stay, in order.
    expect(out.rows[0].n).toBe(0);
    // toolContent sends the trimmed JSON whole, never a cut string.
    const sent = toolContent(big);
    expect(sent.length).toBeLessThanOrEqual(TOOL_RESULT_MAX);
    expect(() => JSON.parse(sent)).not.toThrow();
  });
  it('trims a nested list, and leaves a small read as it was', () => {
    const nested = {
      apps: [
        {
          company: 'A',
          prep: Array.from({ length: 300 }, () => 'p'.repeat(30)),
        },
      ],
    };
    const out = trimLists(nested, 2000) as {
      apps: { prep: string[]; prepLeftOut: number }[];
    };
    expect(JSON.stringify(out).length).toBeLessThanOrEqual(2000);
    expect(out.apps[0].prepLeftOut).toBeGreaterThan(0);
    const small = { a: [1, 2] };
    expect(trimLists(small, TOOL_RESULT_MAX)).toBe(small);
  });
});

describe('"Rumi knows" as its own list (Part 6, pure)', () => {
  const base = {
    today: day,
    weekday: 'Wednesday',
    zone,
    planUntil: '2026-11-08',
  };
  it('names the lines, and says "Nothing yet" when there are none', () => {
    const full = systemPrompt({ ...base, memory: ['Studies best before 9'] });
    expect(full).toMatch(/"Rumi knows", the lines the owner can see/);
    expect(full).toMatch(/- Studies best before 9/);
    const empty = systemPrompt({ ...base, memory: [] });
    expect(empty).toMatch(/"Rumi knows" is empty/);
    expect(empty).toMatch(/say "Nothing yet"/);
  });
});

describe.skipIf(!url)('get_goals and the reads of Part 6 (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  type Owner = {
    id: string;
    timezone: string;
    practiceOn: boolean;
    jobsOn: boolean;
  };
  let user: Owner;
  let other: Owner;
  const make = async (tag: string) => {
    const id = `goals-${tag}-${randomUUID()}`;
    return prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'G', timezone: zone },
      select: { id: true, timezone: true, practiceOn: true, jobsOn: true },
    });
  };
  beforeEach(async () => {
    user = await make('a');
    other = await make('b');
  });
  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** The fixture: one goal of each shape, a job step, an offer, and another owner's goal. */
  async function seed() {
    await addDayGoal(
      user,
      { title: 'System design', day, startLocal: '14:00', durationMinutes: 60 },
      now,
    );
    await addDayGoal(user, { title: 'Read 10 pages', day }, now);
    await addOwnGoal(
      user,
      { title: 'Mock questions', target: 5, targetUnit: 'questions' },
      now,
    );
    const finished = await addOwnGoal(user, { title: 'Update the CV' }, now);
    await finishGoal(
      user,
      { goalId: finished.id, requestId: randomUUID() },
      now,
    );
    const last = await prisma.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: new Date('2026-10-26'),
        title: 'Graphs',
        ordering: 1,
      },
    });
    await prisma.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: new Date(monday),
        title: 'Graphs',
        ordering: 9,
        carriedFromId: last.id,
      },
    });
    const app = await createApplication(
      user,
      {
        requestId: randomUUID(),
        company: 'Stripe',
        role: 'Backend engineer',
        stage: 'APPLIED',
      },
      now,
    );
    await prisma.jobApplication.update({
      where: { id: app.id },
      data: {
        nextAction: 'Send the follow-up to Sophie',
        nextActionDate: new Date('2026-11-03'),
        actionOwner: 'ME',
      },
    });
    const offer = await createApplication(
      user,
      {
        requestId: randomUUID(),
        company: 'Wave',
        role: 'Engineer',
        stage: 'APPLIED',
      },
      now,
    );
    await prisma.jobApplication.update({
      where: { id: offer.id },
      data: {
        stage: 'OFFER',
        nextActionDate: new Date('2026-11-06'),
        actionOwner: 'COMPANY',
      },
    });
    await addOwnGoal(other, { title: 'OTHER-OWNER goal' }, now);
  }

  type Goal = {
    goalId: string;
    title: string;
    day?: string;
    times?: { blockId: string; time: string }[];
    done: boolean;
    doneOn?: string;
    progress?: string;
    carriedFromLastWeek?: boolean;
    cannotChange?: string;
  };
  type Read = {
    today: string;
    week: { from: string; to: string; line: string; goals: Goal[] };
    todayGoals: { goalId?: string; title?: string; noTime?: boolean }[];
    now: { next?: { title: string; time: string } } | null;
    jobSteps?: {
      company: string;
      step: string;
      on: string;
      daysLate?: number;
      offer?: boolean;
    }[];
  };

  it('reads the week as Home, Goal and Progress show it', async () => {
    await seed();
    const read = (await runTool(user, 'get_goals', {}, now)) as Read;
    expect(read.week.from).toBe(monday);
    expect(read.week.to).toBe('2026-11-08');
    const by = (t: string) => read.week.goals.find((g) => g.title === t)!;
    // A timed goal: its occurrence's id and time.
    expect(by('System design').times?.[0].time).toBe('14:00–15:00');
    expect(by('System design').times?.[0].blockId).toBeTruthy();
    // A goal with a day and no time is on today's list without a time.
    expect(by('Read 10 pages').day).toBe(day);
    expect(read.todayGoals).toContainEqual(
      expect.objectContaining({ title: 'Read 10 pages', noTime: true }),
    );
    // A counted goal says its progress; a finished one when; a carried one says so.
    expect(by('Mock questions').progress).toBe('0 of 5 questions');
    expect(by('Update the CV')).toMatchObject({ done: true, doneOn: day });
    expect(by('Graphs').carriedFromLastWeek).toBe(true);
    // What is on or next, by Home's launcher rule.
    expect(read.now?.next).toMatchObject({
      title: 'System design',
      time: '14:00–15:00',
    });
    // The week's line is Progress's own.
    const progress = await progressPage(
      { ...user, name: 'G' } as Parameters<typeof progressPage>[0],
      now,
    );
    expect(read.week.line).toBe(progress.number.line);
    // The job steps due this week: today's late one first, the offer on its day.
    expect(read.jobSteps).toEqual([
      expect.objectContaining({
        company: 'Stripe',
        step: 'Send the follow-up to Sophie',
        on: '2026-11-03',
        daysLate: 1,
      }),
      expect.objectContaining({
        company: 'Wave',
        offer: true,
        on: '2026-11-06',
      }),
    ]);
    // Every goal and its occurrence can be named by a later write.
    const ids = collectIds(read);
    for (const g of read.week.goals) expect(ids.has(g.goalId)).toBe(true);
    expect(ids.has(by('System design').times![0].blockId)).toBe(true);
    // Another owner's goal never appears.
    expect(JSON.stringify(read)).not.toMatch(/OTHER-OWNER/);
  });

  it('says why a goal cannot change, and "No goals chosen yet" for an empty week', async () => {
    const empty = (await runTool(user, 'get_goals', {}, now)) as Read;
    expect(empty.week.goals).toEqual([]);
    expect(empty.week.line).toMatch(/^No goals chosen yet · /);
    await seed();
    // Finished on an earlier day: Not done is refused, and the read says why.
    const later = new Date(+now + 24 * 3600_000);
    const read = (await runTool(user, 'get_goals', {}, later)) as Read;
    expect(
      read.week.goals.find((g) => g.title === 'Update the CV')?.cannotChange,
    ).toMatch(/stays done/);
  });

  it('leaves the job steps out while Jobs is off', async () => {
    await seed();
    const read = (await runTool(
      { ...user, jobsOn: false },
      'get_goals',
      {},
      now,
    )) as Read;
    expect(read.jobSteps).toBeUndefined();
    expect(JSON.stringify(read)).not.toMatch(/Stripe|Sophie/);
  });

  it('gives get_jobs the next step in words and whose move it is', async () => {
    await seed();
    const jobs = (await runTool(user, 'get_jobs', {}, now)) as {
      applications: { company: string; nextStep?: string; move: string }[];
    };
    expect(jobs.applications.find((a) => a.company === 'Stripe')).toMatchObject(
      { nextStep: 'Send the follow-up to Sophie', move: 'yours' },
    );
    expect(jobs.applications.find((a) => a.company === 'Wave')?.move).toBe(
      'yours',
    );
  });

  it('reads this week from Monday when asked for the week', async () => {
    const week = (await runTool(
      user,
      'get_activity',
      { thisWeek: true },
      now,
    )) as { from: string; to: string };
    expect(week).toMatchObject({ from: monday, to: day });
    const days = (await runTool(user, 'get_activity', { days: 7 }, now)) as {
      from: string;
    };
    expect(days.from).toBe('2026-10-29');
  });
});
