import 'server-only';
import { aiPolicyLabel, typeText } from '@/features/jobs/formats';
/**
 * Ask Rumi's tools (WI-040, ADR-024): compact, owner-scoped, read-only summaries. Each reader
 * selects only the fields it sends, so the never-read list (notes, check-in notes, interview
 * reflections, compensation, contacts, descriptions, skip reasons, job descriptions) is
 * never even loaded. Blocks outside study and job search are sent as "busy". Roadmaps with
 * Study AI off and test-named records are left out. Covered by tests/agent-database.test.ts.
 */
import { db } from '@/server/db';
import { dayBounds, dayKey, hhmm, minutes } from '@/lib/time';
import { isTestNamed } from '@/lib/test-data';
import { shiftDay } from '@/lib/day';
import type { ScheduleUser } from '@/server/lock';
import { blockResolution, resolutionText } from '@/features/schedule/row';
import { categoryGroup, categoryKey } from '@/lib/categories';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';
import { areasOf, type AreaFlags, type Areas } from '@/features/areas/domain';
import { closedStages, stageWords } from '@/features/jobs/domain';
import { confidenceWord } from '@/features/dsa/words';
import { DEFAULT_NUDGES } from '@/features/nudges/domain';
import { PATTERN_DAYS, patterns } from './plan-domain';
import { latestPrepDocs } from '@/features/prep/service';
import { goalVisible, titleVisible } from './domain';
import {
  ACTIVITY_DAYS,
  SCHEDULE_SPAN,
  type ToolName,
  type ToolsOf,
} from './registry';
import { FIND_LIMIT } from './write-domain';
import { revisionIsDue } from '@/features/dsa/domain';
import { weekOf } from '@/lib/day';
import {
  routineGoals,
  weekGoals,
  type WeekGoalView,
} from '@/features/week/page-data';
import { untimedGoals } from '@/features/week/day-goals';
import {
  goalChangeRefused,
  progressWords,
  weekOver,
} from '@/features/week/domain';
import { launcherState } from '@/features/schedule/launcher';
import { streakFor } from '@/features/streak/service';
import { weekNumber } from '@/features/progress/domain';
import { jobSteps } from '@/features/jobs/reads';
import { dayJobSteps } from '@/features/jobs/domain';
import { waitingReminders } from '@/features/notifications/own-reminder';
import { ownReminderWords } from '@/features/notifications/own-reminder-domain';
import { revisionState } from '@/features/roadmap/domain';

const label = (d: Date) => d.toISOString().slice(0, 10);
/** The owner with their areas (WI-153); a reader leaves out what an area that is off holds. */
type Reader = ScheduleUser & Partial<AreaFlags>;
const areasFor = (user: Reader) => areasOf(user as AreaFlags);
/** WI-162 (audit K): an interview's or a job search's goal, which Jobs being off hides. */
const jobGoal = (b: { category: string; interviewRoundId: string | null }) =>
  !!b.interviewRoundId ||
  ['JOB_SEARCH', 'INTERVIEW'].includes(categoryKey(b.category));
/** WI-162 (audit K): Practice's DSA curriculum roadmap is left out while Practice is off. */
const roadmapShown = (a: Areas) =>
  a.practice ? {} : { OR: [{ key: null }, { key: { not: DSA_ROADMAP_KEY } }] };
const span = (s: Date, e: Date, zone: string) =>
  `${hhmm(s, zone)}–${hhmm(e, zone)}`;

const blockSelect = {
  id: true,
  title: true,
  category: true,
  status: true,
  plannedStart: true,
  plannedEnd: true,
  interviewRoundId: true,
  weekGoalId: true,
  sessions: { select: { id: true, startedAt: true, endedAt: true } },
  dailyPlan: { select: { date: true } },
} as const;
type Block = {
  id: string;
  title: string;
  category: string;
  status: string;
  plannedStart: Date;
  plannedEnd: Date;
  interviewRoundId: string | null;
  weekGoalId?: string | null;
  sessions: { id: string; startedAt: Date; endedAt: Date | null }[];
};

/** The owner's study categories (Study nudges setting), which decide whose titles are sent. */
export async function studyKinds(userId: string) {
  const row = await db().studyNudgeSetting.findUnique({
    where: { userId },
    select: { studyCategories: true },
  });
  return row?.studyCategories.length
    ? row.studyCategories
    : DEFAULT_NUDGES.studyCategories;
}

/**
 * One block as sent: study and job blocks and the owner's own goals with kind, title and
 * state (`goalVisible`); the rest only "busy".
 */
function blockOut(
  b: Block,
  now: Date,
  zone: string,
  study: string[],
  areas: Areas,
) {
  const time = span(b.plannedStart, b.plannedEnd, zone);
  if (
    !goalVisible(b, study) ||
    isTestNamed(b.title) ||
    (!areas.jobs && jobGoal(b))
  )
    return { time, busy: true };
  const recorded = b.sessions.reduce(
    (n, s) => n + minutes(s.startedAt, s.endedAt ?? now),
    0,
  );
  return {
    // Visible blocks carry their id (WI-102), so a later card can name one it read.
    id: b.id,
    time,
    kind: categoryGroup(b.category),
    title: b.title,
    state: resolutionText[blockResolution(b, now)],
    ...(recorded ? { recordedMinutes: recorded } : {}),
  };
}
const byStart = (a: Block, b: Block) => +a.plannedStart - +b.plannedStart;
const live = (b: Block) => b.status !== 'CANCELLED';

async function getToday(user: Reader, now: Date) {
  const today = dayKey(now, user.timezone);
  const [plan, running, study] = await Promise.all([
    db().dailyPlan.findUnique({
      where: { userId_date: { userId: user.id, date: new Date(today) } },
      select: {
        reviewedAt: true,
        restAt: true,
        blocks: { select: blockSelect },
      },
    }),
    db().actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      select: { category: true, startedAt: true },
    }),
    studyKinds(user.id),
  ]);
  const blocks = (plan?.blocks ?? []).filter(live).sort(byStart);
  return {
    day: today,
    time: hhmm(now, user.timezone),
    restDay: !!plan?.restAt,
    closed: !!plan?.reviewedAt,
    // WI-162 (audit I): a planned block is a goal on screen, so in what Rumi reads too.
    goals: blocks.map((b) =>
      blockOut(b, now, user.timezone, study, areasFor(user)),
    ),
    running: running
      ? {
          kind: categoryGroup(running.category),
          since: hhmm(running.startedAt, user.timezone),
          minutes: minutes(running.startedAt, now),
        }
      : null,
  };
}

async function getSchedule(
  user: Reader,
  now: Date,
  { from, to }: { from: string; to: string },
) {
  const today = dayKey(now, user.timezone);
  const first = shiftDay(today, -ACTIVITY_DAYS),
    last = shiftDay(today, SCHEDULE_SPAN);
  if (from > to) [from, to] = [to, from];
  if (from < first) from = first;
  if (to > last) to = last;
  if (to > shiftDay(from, SCHEDULE_SPAN - 1))
    to = shiftDay(from, SCHEDULE_SPAN - 1);
  const [blocks, study] = await Promise.all([
    db().timeBlock.findMany({
      where: {
        dailyPlan: {
          userId: user.id,
          date: { gte: new Date(from), lte: new Date(to) },
        },
        status: { not: 'CANCELLED' },
      },
      select: blockSelect,
      orderBy: { plannedStart: 'asc' },
    }),
    studyKinds(user.id),
  ]);
  const days = new Map<string, ReturnType<typeof blockOut>[]>();
  for (const b of blocks) {
    const day = label(b.dailyPlan.date);
    days.set(day, [
      ...(days.get(day) ?? []),
      blockOut(b, now, user.timezone, study, areasFor(user)),
    ]);
  }
  return {
    from,
    to,
    days: [...days].map(([day, list]) => ({ day, goals: list })),
  };
}

async function getActivity(
  user: ScheduleUser,
  now: Date,
  { days, thisWeek }: { days?: number; thisWeek?: boolean },
) {
  const today = dayKey(now, user.timezone);
  // WI-162 (Part 6): "this week" is the owner's Monday to today, as Progress counts it.
  const first = thisWeek ? weekOf(today) : shiftDay(today, -((days ?? 7) - 1));
  const start = dayBounds(first, user.timezone).start;
  const [sessions, blocks, done, study] = await Promise.all([
    db().actualSession.findMany({
      where: { userId: user.id, startedAt: { gte: start, lte: now } },
      select: { category: true, startedAt: true, endedAt: true },
    }),
    db().timeBlock.findMany({
      where: {
        dailyPlan: {
          userId: user.id,
          date: { gte: new Date(first), lte: new Date(today) },
        },
        status: { not: 'CANCELLED' },
      },
      select: blockSelect,
      orderBy: { plannedStart: 'asc' },
    }),
    db().roadmapItem.findMany({
      where: {
        userId: user.id,
        status: 'DONE',
        completedAt: { gte: start, lte: now },
        roadmap: {
          studyAi: true,
          archivedAt: null,
          ...roadmapShown(areasFor(user)),
        },
      },
      select: {
        title: true,
        completedAt: true,
        roadmap: { select: { title: true } },
      },
    }),
    studyKinds(user.id),
  ]);
  type Day = {
    day: string;
    minutes: Record<string, number>;
    studyGoals: { title: string; kind: string; state: string }[];
    roadmapDone: Record<string, number>;
  };
  const out = new Map<string, Day>();
  const at = (day: string) => {
    if (!out.has(day))
      out.set(day, { day, minutes: {}, studyGoals: [], roadmapDone: {} });
    return out.get(day)!;
  };
  // Every study kind is named, at 0 when nothing was recorded, so Rumi can name a gap ("no
  // System design in 4 days") instead of only the kinds that have minutes.
  const kinds = [...new Set(['DSA', 'Technical', ...study].map(categoryGroup))];
  const totals: Record<string, number> = Object.fromEntries(
    kinds.map((k) => [k, 0]),
  );
  const lastRecorded: Record<string, string | null> = Object.fromEntries(
    kinds.map((k) => [k, null]),
  );
  for (const s of sessions) {
    const kind = categoryGroup(s.category);
    const m = minutes(s.startedAt, s.endedAt ?? now);
    const day = dayKey(s.startedAt, user.timezone);
    const d = at(day);
    d.minutes[kind] = (d.minutes[kind] ?? 0) + m;
    totals[kind] = (totals[kind] ?? 0) + m;
    if (!lastRecorded[kind] || lastRecorded[kind]! < day)
      lastRecorded[kind] = day;
  }
  for (const b of blocks) {
    if (
      !titleVisible(b.category, study) ||
      isTestNamed(b.title) ||
      (!areasFor(user).jobs && jobGoal(b))
    )
      continue;
    at(label(b.dailyPlan.date)).studyGoals.push({
      title: b.title,
      kind: categoryGroup(b.category),
      state: resolutionText[blockResolution(b, now)],
    });
  }
  const roadmapTotals: Record<string, number> = {};
  for (const i of done) {
    if (isTestNamed(i.title, i.roadmap.title)) continue;
    const d = at(dayKey(i.completedAt!, user.timezone));
    d.roadmapDone[i.roadmap.title] = (d.roadmapDone[i.roadmap.title] ?? 0) + 1;
    roadmapTotals[i.roadmap.title] = (roadmapTotals[i.roadmap.title] ?? 0) + 1;
  }
  return {
    from: first,
    to: today,
    studyKinds: kinds,
    totalMinutes: totals,
    lastRecordedOn: lastRecorded,
    roadmapItemsDone: roadmapTotals,
    days: [...out.values()].sort((a, b) => a.day.localeCompare(b.day)),
  };
}

/**
 * WI-162 (Part 6, audit O): the owner's week as Home and Goal show it, read through their own
 * loaders (`weekGoals`, `untimedGoals`, `launcherState`, `weekNumber`, `jobSteps` with
 * `dayJobSteps`): each goal of the week with its id, day, times, state and whether it can
 * still change; today's goals in Home's order with the one that is on or next; the week's one
 * line as Progress says it; and, while Jobs is on, the application steps due this week.
 */
async function getGoals(user: Reader, now: Date) {
  const zone = user.timezone;
  const today = dayKey(now, zone);
  const monday = weekOf(today);
  const sunday = shiftDay(monday, 6);
  const areas = areasFor(user);
  const [week, streak, plan, running, study, steps, reminders, routines] =
    await Promise.all([
      weekGoals(user, monday, now),
      streakFor(user, now),
      db().dailyPlan.findUnique({
        where: { userId_date: { userId: user.id, date: new Date(today) } },
        select: { blocks: { select: blockSelect } },
      }),
      db().actualSession.findFirst({
        where: { userId: user.id, endedAt: null },
        select: { id: true, startedAt: true, category: true, taskId: true },
      }),
      studyKinds(user.id),
      areas.jobs ? jobSteps(user, sunday) : Promise.resolve([]),
      // WI-162 (Part 8): the owner's reminders still to ring.
      waitingReminders(db(), user.id, now),
      routineGoals(user.id, monday),
    ]);
  // A goal of an area that is off, or a test record, is left out (WI-153, audit K).
  const shown = (g: WeekGoalView) =>
    !isTestNamed(g.title) &&
    (areas.practice || !g.href?.startsWith('/dsa')) &&
    (areas.jobs ||
      !g.category ||
      !['JOB_SEARCH', 'INTERVIEW'].includes(categoryKey(g.category)));
  const goals = week.filter(shown);
  const over = weekOver(monday, today);
  const goalOut = (g: WeekGoalView) => {
    const locked = goalChangeRefused(g, g.done ? 'undo' : 'done', {
      over,
      today,
      zone,
    });
    return {
      goalId: g.id,
      title: g.title,
      kind: g.kind,
      // One of the week's Big 3 (WI-179): the owner's three that matter most this week.
      ...(g.big != null ? { bigThree: true } : {}),
      ...(g.day ? { day: g.day } : {}),
      ...(g.durationMinutes ? { minutes: g.durationMinutes } : {}),
      ...(g.occurrences.length
        ? {
            times: g.occurrences.map((o) => ({
              blockId: o.blockId,
              day: o.day,
              time: span(o.start, o.end, zone),
              state: o.status.toLowerCase().replace('_', ' '),
            })),
          }
        : {}),
      done: g.done,
      ...(g.completedAt ? { doneOn: dayKey(g.completedAt, zone) } : {}),
      ...(g.progress ? { progress: progressWords(g.progress, g.unit) } : {}),
      ...(g.carried ? { carriedFromLastWeek: true } : {}),
      ...(g.settledAt ? { carriedOrDropped: true } : {}),
      ...(locked ? { cannotChange: locked } : {}),
    };
  };
  const blocks = (plan?.blocks ?? []).filter(live).sort(byStart);
  const out = (b: Block) => blockOut(b, now, zone, study, areas);
  const seen = blocks.filter((b) => !('busy' in out(b)));
  const state = launcherState(
    seen,
    running ? { ...running, title: null } : null,
    now,
  );
  const lead =
    state.kind === 'current' || state.kind === 'next' ? state.block : null;
  const untimed = untimedGoals(goals, today, zone, true);
  // Every goal of the week counts, as on Progress, so the line is the same one; each day's
  // routine goal too (WI-178).
  const number = weekNumber([...week, ...routines], streak.week);
  return {
    today,
    week: {
      from: monday,
      to: sunday,
      // The same line as Progress (WI-157).
      line: number.goals.total
        ? number.line
        : `No goals chosen yet · ${number.line}`,
      goals: goals.map(goalOut),
    },
    todayGoals: [
      ...blocks.map((b) => {
        const row = out(b);
        return 'busy' in row || !b.weekGoalId
          ? row
          : { ...row, goalId: b.weekGoalId };
      }),
      ...untimed.map((g) => ({
        goalId: g.id,
        title: g.title,
        noTime: true,
        done: g.done,
      })),
    ],
    // Home's launcher: what is on now, else next; a running session first.
    now:
      state.kind === 'running'
        ? {
            running: true,
            since: hhmm(state.session.startedAt, zone),
            ...(state.block && !('busy' in out(state.block as Block))
              ? { blockId: state.block.id, title: state.block.title }
              : {}),
          }
        : lead
          ? {
              [state.kind === 'current' ? 'on' : 'next']: {
                blockId: lead.id,
                title: lead.title,
                time: span(lead.plannedStart, lead.plannedEnd, zone),
              },
            }
          : null,
    reminders: {
      waiting: reminders.length,
      list: reminders.map((r) => ({
        reminderId: r.id,
        day: dayKey(r.scheduledFor, zone),
        at: hhmm(r.scheduledFor, zone),
        words: ownReminderWords(r.metadata) ?? r.body,
      })),
    },
    ...(areas.jobs
      ? {
          jobSteps: weekDaysFrom(today, sunday).flatMap((d) =>
            dayJobSteps(steps, d, today)
              .filter((j) => !isTestNamed(j.app.company))
              .map((j) => ({
                applicationId: j.app.id,
                company: j.app.company,
                step: j.title,
                on: j.date,
                ...(j.late ? { daysLate: j.late } : {}),
                ...(j.offer ? { offer: true } : {}),
              })),
          ),
        }
      : {}),
  };
}
/** The days from `from` to `to`, both included. */
const weekDaysFrom = (from: string, to: string) => {
  const days: string[] = [];
  for (let d = from; d <= to; d = shiftDay(d, 1)) days.push(d);
  return days;
};

async function getRoadmaps(user: Reader, now: Date) {
  const today = dayKey(now, user.timezone);
  const roadmaps = await db().roadmap.findMany({
    where: {
      userId: user.id,
      archivedAt: null,
      ...roadmapShown(areasFor(user)),
    },
    orderBy: { ordering: 'asc' },
    select: {
      title: true,
      studyAi: true,
      surface: true,
      // A roadmap whose revision is off has nothing due (WI-159, ADR-040).
      key: true,
      revisionOn: true,
      items: {
        select: {
          title: true,
          section: true,
          status: true,
          priority: true,
          ordering: true,
          nextRevisionAt: true,
          practiceRole: true,
        },
        orderBy: [{ section: 'asc' }, { ordering: 'asc' }],
      },
    },
  });
  const shared = roadmaps.filter((r) => r.studyAi && !isTestNamed(r.title));
  return {
    hiddenRoadmaps: roadmaps.length - shared.length,
    hiddenNote:
      'Roadmaps with Study AI off in their settings are not shared with the assistant.',
    roadmaps: shared.map((r) => {
      const items = r.items.filter((i) => !isTestNamed(i.title));
      const next =
        items.find((i) => i.status === 'IN_PROGRESS') ??
        [...items]
          .filter((i) => i.status === 'NOT_STARTED')
          .sort((a, b) => a.priority - b.priority)[0];
      // A reading never has a revision (ADR-038).
      const due = items
        .filter((i) =>
          ['due', 'overdue'].includes(
            revisionState({ ...i, roadmap: r }, today),
          ),
        )
        .sort((a, b) => +a.nextRevisionAt! - +b.nextRevisionAt!);
      return {
        title: r.title,
        // WI-162 (audit I): off, nothing on it is due and Done starts no revision (ADR-040).
        revision: r.revisionOn || r.key === DSA_ROADMAP_KEY ? 'on' : 'off',
        // WI-147: the DSA curriculum's lessons and problems are on the Practice page.
        ...(r.surface === 'PRACTICE' ? { shownOn: 'Practice page' } : {}),
        done: items.filter((i) => i.status === 'DONE').length,
        left: items.filter((i) => i.status !== 'DONE').length,
        inProgress: items.filter((i) => i.status === 'IN_PROGRESS').length,
        next: next
          ? {
              title: next.title,
              section: next.section,
              priority: `P${next.priority}`,
            }
          : null,
        dueForRevision: due.length,
        firstDue: due.slice(0, 5).map((i) => ({
          title: i.title,
          dueOn: label(i.nextRevisionAt!),
        })),
      };
    }),
  };
}

async function getPractice(user: ScheduleUser, now: Date) {
  const today = dayKey(now, user.timezone);
  const [problems, attempts] = await Promise.all([
    db().dsaProblem.findMany({
      where: { userId: user.id, hiddenAt: null },
      select: {
        id: true,
        title: true,
        confidence: true,
        attemptsCount: true,
        nextRevisionAt: true,
        revisionStartedOn: true,
        revisionOutcomes: true,
        phase: true,
      },
    }),
    db().dsaAttempt.findMany({
      where: { userId: user.id },
      orderBy: { attemptedAt: 'desc' },
      take: 20,
      select: {
        attemptedAt: true,
        confidenceAfter: true,
        solvedIndependently: true,
        durationMinutes: true,
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
            topic: { select: { name: true } },
          },
        },
      },
    }),
  ]);
  const mine = problems.filter((p) => !isTestNamed(p.title));
  const count = (c: string) => mine.filter((p) => p.confidence === c).length;
  const phase = (ph: 'ESSENTIALS' | 'VARIATIONS' | 'ADVANCED') => {
    const rows = mine.filter((p) => p.phase === ph);
    return {
      problems: rows.length,
      // Solved: any attempt, as Practice counts it (ADR-038, WI-155).
      solved: rows.filter((p) => p.attemptsCount > 0).length,
    };
  };
  return {
    problems: mine.length,
    // The three phases of Practice; none is locked. A problem without a phase is the owner's
    // own and waits under "Needs classification".
    phases: {
      essentials: phase('ESSENTIALS'),
      variations: phase('VARIATIONS'),
      advanced: phase('ADVANCED'),
      notClassified: mine.filter((p) => !p.phase).length,
    },
    // WI-162 (audit I): the words the screen shows, never the stored colours.
    confidence: {
      shaky: count('RED'),
      okay: count('YELLOW'),
      solid: count('GREEN'),
    },
    // Practice's one rule for due (ADR-038).
    dueForRevision: mine.filter((p) => revisionIsDue(p, today)).length,
    lastAttempts: attempts
      .filter((a) => !isTestNamed(a.problem.title))
      .slice(0, 10)
      .map((a) => ({
        on: dayKey(a.attemptedAt, user.timezone),
        problemId: a.problem.id,
        problem: a.problem.title,
        difficulty: a.problem.difficulty.toLowerCase(),
        topic: a.problem.topic.name,
        confidence: confidenceWord(a.confidenceAfter),
        solved: a.solvedIndependently.toLowerCase().replace(/_/g, ' '),
        ...(a.durationMinutes ? { minutes: a.durationMinutes } : {}),
      })),
  };
}

async function getJobs(user: ScheduleUser, now: Date) {
  const apps = await db().jobApplication.findMany({
    where: { userId: user.id, stage: { notIn: [...closedStages] } },
    orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
    take: 20,
    select: {
      id: true,
      company: true,
      role: true,
      stage: true,
      appliedAt: true,
      nextActionDate: true,
      nextAction: true,
      actionOwner: true,
      formats: true,
      rounds: {
        where: { status: 'SCHEDULED', scheduledStart: { gte: now } },
        orderBy: { scheduledStart: 'asc' },
        select: {
          id: true,
          title: true,
          type: true,
          aiPolicy: true,
          scheduledStart: true,
          prepItems: {
            orderBy: { ordering: 'asc' },
            select: { title: true, kind: true, completed: true },
          },
        },
      },
    },
  });
  return {
    applications: apps
      .filter((a) => !isTestNamed(a.company, a.role))
      .map((a) => ({
        applicationId: a.id,
        company: a.company,
        role: a.role,
        // The five stages the screen shows (WI-161).
        stage: stageWords(a.stage),
        ...(a.appliedAt ? { appliedOn: label(a.appliedAt) } : {}),
        ...(a.nextActionDate
          ? {
              nextActionOn: label(a.nextActionDate),
              nextActionBy: a.actionOwner.toLowerCase(),
            }
          : {}),
        // WI-162 (D9): the next step in the owner's words and whose move it is.
        ...(a.nextAction ? { nextStep: a.nextAction } : {}),
        move:
          a.actionOwner === 'ME' || a.stage === 'OFFER' ? 'yours' : 'theirs',
        // The loop's formats and each round's AI rule (WI-047), only when the owner set them.
        ...(a.formats.length
          ? { formats: a.formats.map((f) => typeText(f).toLowerCase()) }
          : {}),
        upcomingRounds: a.rounds.map((r) => ({
          roundId: r.id,
          title: r.title,
          type: r.type.toLowerCase().replace(/_/g, ' '),
          ...(r.aiPolicy !== 'UNKNOWN'
            ? { ai: aiPolicyLabel[r.aiPolicy].toLowerCase() }
            : {}),
          on: dayKey(r.scheduledStart, user.timezone),
          at: hhmm(r.scheduledStart, user.timezone),
          prep: r.prepItems
            .filter((p) => !isTestNamed(p.title))
            .slice(0, 12)
            .map((p) => ({
              title: p.title,
              kind: p.kind.toLowerCase().replace(/_/g, ' '),
              done: p.completed,
            })),
        })),
      })),
  };
}

/** Best hours and recorded share of planned time over the last 28 days (WI-041). */
export async function getPatterns(user: ScheduleUser, now: Date) {
  const today = dayKey(now, user.timezone);
  const first = shiftDay(today, -(PATTERN_DAYS - 1));
  const start = dayBounds(first, user.timezone).start;
  const [sessions, blocks, study] = await Promise.all([
    db().actualSession.findMany({
      where: { userId: user.id, startedAt: { gte: start, lte: now } },
      select: { category: true, startedAt: true, endedAt: true },
    }),
    db().timeBlock.findMany({
      where: {
        dailyPlan: { userId: user.id },
        status: { not: 'CANCELLED' },
        plannedStart: { gte: start },
        plannedEnd: { lte: now },
      },
      select: {
        category: true,
        title: true,
        plannedStart: true,
        plannedEnd: true,
      },
    }),
    studyKinds(user.id),
  ]);
  const studied = sessions.filter((s) => titleVisible(s.category, study));
  return patterns(
    {
      sessions: studied,
      planned: blocks.filter(
        (b) => titleVisible(b.category, study) && !isTestNamed(b.title),
      ),
    },
    now,
    user.timezone,
  );
}

/**
 * `find_items` (WI-118): up to eight items of the owner's Study AI roadmaps whose title holds
 * every word, with their id, so a card can mark one. Item notes are never read.
 */
async function findItems(user: Reader, { text }: { text: string }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = await db().roadmapItem.findMany({
    where: {
      userId: user.id,
      roadmap: {
        studyAi: true,
        archivedAt: null,
        ...roadmapShown(areasFor(user)),
      },
      AND: words.map((w) => ({
        title: { contains: w, mode: 'insensitive' as const },
      })),
    },
    orderBy: [{ section: 'asc' }, { ordering: 'asc' }],
    take: FIND_LIMIT * 2,
    select: {
      id: true,
      title: true,
      section: true,
      status: true,
      dsaProblemId: true,
      roadmap: { select: { title: true } },
    },
  });
  return {
    items: rows
      .filter((i) => !isTestNamed(i.title) && !isTestNamed(i.roadmap.title))
      .slice(0, FIND_LIMIT)
      .map((i) => ({
        itemId: i.id,
        title: i.title,
        roadmap: i.roadmap.title,
        section: i.section,
        status: i.status.toLowerCase().replaceAll('_', ' '),
        ...(i.dsaProblemId ? { followsPractice: true } : {}),
      })),
  };
}

/**
 * `find_problems` (WI-102): up to eight of the owner's visible problems whose title holds
 * every word, with their id, so a later card can name one it read.
 */
async function findProblems(user: ScheduleUser, { text }: { text: string }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = await db().dsaProblem.findMany({
    where: {
      userId: user.id,
      hiddenAt: null,
      AND: words.map((w) => ({
        title: { contains: w, mode: 'insensitive' as const },
      })),
    },
    orderBy: { title: 'asc' },
    take: FIND_LIMIT * 2,
    select: {
      id: true,
      title: true,
      difficulty: true,
      confidence: true,
      attemptsCount: true,
      nextRevisionAt: true,
      topic: { select: { name: true } },
    },
  });
  return {
    problems: rows
      .filter((p) => !isTestNamed(p.title))
      .slice(0, FIND_LIMIT)
      .map((p) => ({
        problemId: p.id,
        title: p.title,
        topic: p.topic.name,
        difficulty: p.difficulty.toLowerCase(),
        ...(p.attemptsCount
          ? {
              confidence: confidenceWord(p.confidence),
              attempts: p.attemptsCount,
            }
          : { attempts: 0 }),
        ...(p.nextRevisionAt ? { revisionOn: label(p.nextRevisionAt) } : {}),
      })),
  };
}

/**
 * The readers, one per read tool the registry declares (WI-162): a read the registry adds
 * without a reader here does not compile.
 */
const READERS: Record<
  ToolsOf<'read'>,
  (user: Reader, args: Record<string, unknown>, now: Date) => Promise<unknown>
> = {
  get_today: (user, _args, now) => getToday(user, now),
  get_goals: (user, _args, now) => getGoals(user, now),
  get_schedule: (user, args, now) =>
    getSchedule(user, now, args as { from: string; to: string }),
  get_activity: (user, args, now) =>
    getActivity(user, now, args as { days?: number; thisWeek?: boolean }),
  get_roadmaps: (user, _args, now) => getRoadmaps(user, now),
  get_practice: (user, _args, now) => getPractice(user, now),
  get_jobs: (user, _args, now) => getJobs(user, now),
  get_patterns: (user, _args, now) => getPatterns(user, now),
  get_prep_docs: (user) => latestPrepDocs(user),
  find_problems: (user, args) => findProblems(user, args as { text: string }),
  find_items: (user, args) => findItems(user, args as { text: string }),
};

/** Runs one validated tool for the signed-in owner. */
export function runTool(
  user: Reader,
  name: ToolName,
  args: Record<string, unknown>,
  now: Date,
): Promise<unknown> {
  const read = READERS[name as ToolsOf<'read'>];
  // Cards and writes, not reads: the message loop handles them (WI-041, WI-102, WI-103).
  return read
    ? read(user, args, now)
    : Promise.resolve({ error: 'Not a read tool.' });
}
