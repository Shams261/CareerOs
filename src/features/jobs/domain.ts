import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import {
  dayKey,
  hhmm,
  localInstant,
  shortDate,
  weekdayDate,
  repeatedInstant,
} from '../../lib/time';
import { resourceUrl, localTime, timezone } from '../../lib/validation';
import { dateInput } from '../schedule/domain';
import { shiftDay, weekDays } from '@/lib/day';

export const stages = [
  'SAVED',
  'APPLIED',
  'RECRUITER_SCREEN',
  'ASSESSMENT',
  'TECHNICAL',
  'SYSTEM_DESIGN',
  'BEHAVIORAL',
  'FINAL',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type Stage = (typeof stages)[number];
/** Closed applications stay stored and filterable but never need attention. */
export const closedStages: readonly Stage[] = ['REJECTED', 'WITHDRAWN'];
/** Stages shown as pipeline columns, in order. */
export const pipelineStages = stages.filter((s) => !closedStages.includes(s));
/** In-process stages: applied but not yet at offer or closed. */
export const inProcessStages: readonly Stage[] = [
  'APPLIED',
  'RECRUITER_SCREEN',
  'ASSESSMENT',
  'TECHNICAL',
  'SYSTEM_DESIGN',
  'BEHAVIORAL',
  'FINAL',
];
export const isOpen = (stage: string) => !closedStages.includes(stage as Stage);
export const interviewTypes = [
  'RECRUITER',
  'ASSESSMENT',
  'CODING',
  'SYSTEM_DESIGN',
  'BEHAVIORAL',
  'HIRING_MANAGER',
  'FINAL',
  // Interview formats of 2025–2026 (WI-047).
  'AI_ASSISTED',
  'CODE_REVIEW',
  'DEBUGGING',
  'PRACTICAL',
  'OTHER',
] as const;
/** Whether an AI assistant may be used in a round (WI-047). */
export const aiPolicies = ['UNKNOWN', 'ALLOWED', 'NOT_ALLOWED'] as const;
/** Rounds that test engineering skill; the weekly job-search summary counts them. */
const technicalRounds: readonly string[] = [
  'CODING',
  'SYSTEM_DESIGN',
  'AI_ASSISTED',
  'CODE_REVIEW',
  'DEBUGGING',
  'PRACTICAL',
];
export const arrangements = ['UNKNOWN', 'REMOTE', 'HYBRID', 'ONSITE'] as const;
export const owners = ['ME', 'COMPANY', 'NONE'] as const;
export const label = (value: string) => {
  const text = value.toLowerCase().replaceAll('_', ' ');
  // An empty value (an older stage change without its from-stage) reads as nothing, never throws.
  return text ? text[0].toUpperCase() + text.slice(1) : '';
};
/** One pair of words for who moves next, used everywhere the owner is shown. */
export const ownerLabel = (o: string) =>
  o === 'ME' ? 'Your move' : o === 'COMPANY' ? 'Waiting on company' : 'Not set';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);
const optionalUrl = z.preprocess(
  (v) => (v === '' || v == null ? undefined : v),
  resourceUrl.optional(),
);
const optionalDate = z.preprocess(
  (v) => (v === '' || v == null ? undefined : v),
  dateInput.optional(),
);
const requestId = z.uuid();

export const quickAddInput = z.object({
  requestId,
  company: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(160),
  jobUrl: optionalUrl,
  source: optionalText(80),
  appliedAt: optionalDate,
  stage: z.enum(stages).default('APPLIED'),
  token: z.string().default(''),
});
export const detailsInput = z.object({
  id: z.string().min(1),
  company: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(160),
  jobUrl: optionalUrl,
  location: optionalText(120),
  workArrangement: z.enum(arrangements),
  employmentType: optionalText(60),
  source: optionalText(80),
  appliedAt: optionalDate,
  priority: z.coerce.number().int().min(1).max(3),
  recruiterName: optionalText(120),
  recruiterContact: optionalText(200),
  hiringContact: optionalText(200),
  notes: optionalText(8000),
  compensationNotes: optionalText(2000),
  jobDescription: optionalText(20000),
});
export const stageInput = z.object({
  requestId,
  id: z.string().min(1),
  stage: z.enum(stages),
  note: optionalText(2000),
});
export const followUpInput = z.object({
  id: z.string().min(1),
  nextAction: optionalText(200),
  nextActionDate: optionalDate,
  actionOwner: z.enum(owners),
});
export const followUpDoneInput = followUpInput.extend({
  requestId,
  note: optionalText(2000),
  /** The next action the page showed (`followUpVersion`); Done refuses once it changed (WI-160). */
  version: z.string().max(2400).optional(),
});
/** The next action as one string: what it says, its date and whose move it is (WI-160, ARCH-11). */
export const followUpVersion = (app: {
  nextAction: string | null;
  nextActionDate: Date | null;
  actionOwner: string;
}) =>
  [
    app.nextAction ?? '',
    app.nextActionDate ? calendarDate(app.nextActionDate) : '',
    app.actionOwner,
  ].join('|');
/**
 * What closing an application changed (WI-160, ARCH-2), carried by the stage's Undo: the next
 * action it cleared, the future interviews it cancelled with the blocks it took off the plan,
 * and the reminders it marked read.
 */
export const closedState = z.object({
  nextAction: z.string().max(2000).nullable(),
  nextActionDate: z.iso.date().nullable(),
  actionOwner: z.enum(owners),
  rounds: z
    .array(
      z.object({
        id: z.string().min(1),
        blockId: z.string().min(1).nullable(),
      }),
    )
    .max(100),
  reminders: z.array(z.string().min(1)).max(500),
});
export type ClosedState = z.infer<typeof closedState>;
export const roundInput = z.object({
  requestId,
  applicationId: z.string().min(1),
  title: z.string().trim().max(120).optional(),
  type: z.enum(interviewTypes),
  aiPolicy: z.enum(aiPolicies).default('UNKNOWN'),
  date: dateInput,
  start: localTime,
  end: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    localTime.optional(),
  ),
  timezone,
  interviewers: optionalText(300),
  meetingUrl: optionalUrl,
  location: optionalText(200),
  notes: optionalText(4000),
});
export const roundDetailsInput = roundInput
  .pick({
    title: true,
    type: true,
    aiPolicy: true,
    interviewers: true,
    meetingUrl: true,
    location: true,
    notes: true,
  })
  .extend({ id: z.string().min(1) });
export const rescheduleInput = roundInput
  .pick({ requestId: true, date: true, start: true, end: true, timezone: true })
  .extend({ id: z.string().min(1), note: optionalText(1000) });
export const resultInput = z.object({
  requestId,
  id: z.string().min(1),
  status: z.enum(['COMPLETED', 'CANCELLED', 'NO_SHOW']),
  outcomeNotes: optionalText(4000),
  topicsAsked: optionalText(2000),
  wentWell: optionalText(2000),
  toImprove: optionalText(2000),
  stage: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    z.enum(stages).optional(),
  ),
});
export const prepInput = z
  .object({
    roundId: z.string().min(1),
    kind: z.enum(['PREP', 'GAP']).default('PREP'),
    title: z.string().trim().min(1).max(200),
    notes: optionalText(1000),
    link: z.string().default(''),
  })
  .transform(({ link, ...rest }) => {
    const [kind, id] = link.split(':');
    return {
      ...rest,
      learningTopicId: kind === 'learning' && id ? id : null,
      dsaProblemId: kind === 'problem' && id ? id : null,
      dsaTopicId: kind === 'dsa-topic' && id ? id : null,
    };
  });
export const noteInput = z.object({
  requestId,
  id: z.string().min(1),
  note: z.string().trim().min(1).max(4000),
});

/** Interview wall-clock input → real instants. Ends must follow starts on the same day. */
export function interviewInterval(input: {
  date: string;
  start: string;
  end?: string;
  timezone: string;
}) {
  const scheduledStart = localInstant(input.date, input.start, input.timezone);
  const scheduledEnd = input.end
    ? localInstant(input.date, input.end, input.timezone)
    : null;
  if (scheduledEnd && scheduledEnd <= scheduledStart)
    throw new Error('Interview end must be after its start.');
  return { scheduledStart, scheduledEnd };
}

/** Case/space-insensitive exact match on company + role + job URL (missing URL matches missing URL). */
export const duplicateKey = (a: {
  company: string;
  role: string;
  jobUrl?: string | null;
}) =>
  [a.company, a.role, a.jobUrl ?? '']
    .map((v) => v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\/$/, ''))
    .join('|');

export const calendarDate = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) =>
  Math.round((+new Date(to) - +new Date(from)) / 86400000);

export type FollowUp =
  | { state: 'none' }
  | { state: 'overdue'; days: number; date: string }
  | { state: 'today'; date: string }
  | { state: 'upcoming'; days: number; date: string };
export function followUpState(
  app: { stage: string; nextActionDate: Date | null },
  today: string,
): FollowUp {
  if (!isOpen(app.stage) || !app.nextActionDate) return { state: 'none' };
  const date = calendarDate(app.nextActionDate);
  const days = daysBetween(today, date);
  return days < 0
    ? { state: 'overdue', days: -days, date }
    : days === 0
      ? { state: 'today', date }
      : { state: 'upcoming', days, date };
}

type RoundLike = {
  id: string;
  title: string;
  type: string;
  status: string;
  scheduledStart: Date;
  scheduledEnd: Date | null;
  timezone: string;
};
const DEFAULT_ROUND_MINUTES = 60;
export const roundEnd = (r: RoundLike) =>
  r.scheduledEnd ?? new Date(+r.scheduledStart + DEFAULT_ROUND_MINUTES * 60000);
/** Next scheduled round that has not yet ended. */
export function nextRound<T extends RoundLike>(rounds: T[], now: Date) {
  return rounds
    .filter((r) => r.status === 'SCHEDULED' && roundEnd(r) > now)
    .sort((a, b) => +a.scheduledStart - +b.scheduledStart)[0];
}
/** Scheduled rounds whose time has passed without a recorded result. */
export const resultNeeded = <T extends RoundLike>(rounds: T[], now: Date) =>
  rounds.filter((r) => r.status === 'SCHEDULED' && roundEnd(r) <= now);

export type AppLike = {
  id: string;
  stage: string;
  actionOwner: string;
  nextAction: string | null;
  nextActionDate: Date | null;
  rounds: RoundLike[];
};
export type Attention =
  | { kind: 'FOLLOW_UP_OVERDUE'; days: number }
  | { kind: 'RESULT_NEEDED'; round: RoundLike }
  | { kind: 'INTERVIEW_SOON'; round: RoundLike }
  | { kind: 'FOLLOW_UP_TODAY' }
  | { kind: 'ACTION_REQUIRED' };
const attentionRank = {
  FOLLOW_UP_OVERDUE: 0,
  RESULT_NEEDED: 1,
  INTERVIEW_SOON: 2,
  FOLLOW_UP_TODAY: 3,
  ACTION_REQUIRED: 4,
} as const;
/**
 * Deterministic attention reasons for an open application. Waiting duration never implies rejection.
 * Interview soon = a scheduled round starting before the end of tomorrow (owner calendar).
 */
export function attention(app: AppLike, now: Date, zone: string) {
  if (!isOpen(app.stage)) return [];
  const today = dayKey(now, zone);
  const reasons: Attention[] = [];
  const follow = followUpState(app, today);
  if (follow.state === 'overdue')
    reasons.push({ kind: 'FOLLOW_UP_OVERDUE', days: follow.days });
  for (const round of resultNeeded(app.rounds, now))
    reasons.push({ kind: 'RESULT_NEEDED', round });
  const horizon = repeatedInstant(shiftDay(today, 2), '00:00', zone);
  for (const round of app.rounds.filter(
    (r) =>
      r.status === 'SCHEDULED' &&
      roundEnd(r) > now &&
      r.scheduledStart < horizon,
  ))
    reasons.push({ kind: 'INTERVIEW_SOON', round });
  if (follow.state === 'today') reasons.push({ kind: 'FOLLOW_UP_TODAY' });
  if (app.actionOwner === 'ME' && follow.state === 'none' && !reasons.length)
    reasons.push({ kind: 'ACTION_REQUIRED' });
  return reasons.sort((a, b) => attentionRank[a.kind] - attentionRank[b.kind]);
}
export function attentionQueue<T extends AppLike>(
  apps: T[],
  now: Date,
  zone: string,
) {
  return apps
    .map((app) => ({ app, reasons: attention(app, now, zone) }))
    .filter((x) => x.reasons.length)
    .sort((a, b) => {
      const ra = a.reasons[0],
        rb = b.reasons[0];
      return (
        attentionRank[ra.kind] - attentionRank[rb.kind] ||
        (ra.kind === 'FOLLOW_UP_OVERDUE' && rb.kind === 'FOLLOW_UP_OVERDUE'
          ? rb.days - ra.days
          : 0) ||
        ('round' in ra && 'round' in rb
          ? +ra.round.scheduledStart - +rb.round.scheduledStart
          : 0) ||
        a.app.id.localeCompare(b.app.id)
      );
    });
}
export const isWaiting = (app: { stage: string; actionOwner: string }) =>
  isOpen(app.stage) && app.actionOwner === 'COMPANY';
export const needsAction = (app: { stage: string; actionOwner: string }) =>
  isOpen(app.stage) && app.actionOwner === 'ME';

export const views = [
  'active',
  'offer',
  'closed',
  'rejected',
  'withdrawn',
  'all',
] as const;
export type JobFilter = {
  view?: string;
  q?: string;
  stage?: string;
  focus?: string;
  source?: string;
};
/** Simple in-memory filters; the owner's dataset is small (see NFR notes). */
export function filterApplications<
  T extends AppLike & { company: string; role: string; source: string | null },
>(apps: T[], f: JobFilter, now: Date, zone: string) {
  const view = views.includes(f.view as (typeof views)[number])
    ? f.view
    : 'active';
  const q = f.q?.trim().toLowerCase();
  return apps.filter(
    (a) =>
      (view === 'all' ||
        (view === 'active' && isOpen(a.stage) && a.stage !== 'OFFER') ||
        (view === 'closed' && !isOpen(a.stage)) ||
        a.stage === view!.toUpperCase()) &&
      (!q || `${a.company} ${a.role}`.toLowerCase().includes(q)) &&
      (!f.stage || a.stage === f.stage) &&
      (!f.source ||
        (a.source ?? '').toLowerCase() === f.source.trim().toLowerCase()) &&
      (!f.focus ||
        (f.focus === 'attention' && attention(a, now, zone).length > 0) ||
        (f.focus === 'waiting' && isWaiting(a)) ||
        (f.focus === 'action' && needsAction(a)) ||
        (f.focus === 'interview' && !!nextRound(a.rounds, now))),
  );
}

/** Owner-zone display plus the interview's original zone when it differs. */
export function interviewTime(
  r: { scheduledStart: Date; scheduledEnd: Date | null; timezone: string },
  ownerZone: string,
) {
  const local = `${formatInTimeZone(r.scheduledStart, ownerZone, 'EEE d MMM · HH:mm')}${
    r.scheduledEnd ? `–${hhmm(r.scheduledEnd, ownerZone)}` : ''
  }`;
  return r.timezone === ownerZone
    ? local
    : `${local} (${hhmm(r.scheduledStart, r.timezone)} ${r.timezone})`;
}
const lastActivityDays = (last: Date, now: Date, zone: string) =>
  daysBetween(dayKey(last, zone), dayKey(now, zone));

/** The schedule block a round creates is named "Company — Round" (Today shows the round). */
export const scheduleBlockTitle = (company: string, roundTitle: string) =>
  `${company} — ${roundTitle}`;

export type Move = {
  /** Names the move: "Send follow-up", "Prepare Coding", "Log the Coding result". */
  title: string;
  /** The role and the due context: "Platform Engineer · Due today". */
  context: string;
  /** The due context alone: "Due today" (WI-096, the list row names the role itself). */
  detail: string;
  /** Due instant (ms) for ordering; later for quieter states. */
  due: number;
  /** True when the move is overdue or due today. */
  urgent: boolean;
  /** The interview the move is about, when it is about one (WI-160: a row names it once). */
  roundId?: string;
};
/**
 * One line per application for the list: the next move in Today's words. The first
 * attention reason wins; without one, the owner's own next action, waiting, or closed.
 */
export function applicationMove(
  app: AppLike & { role: string; lastActivityAt: Date },
  now: Date,
  zone: string,
): Move {
  const today = dayKey(now, zone);
  if (!isOpen(app.stage))
    return {
      title: `Closed · ${label(app.stage)}`,
      context: app.role,
      // The title says it once (WI-160): the row no longer reads "Closed · Rejected" twice.
      detail: '',
      due: Number.MAX_SAFE_INTEGER,
      urgent: false,
    };
  const reason = attention(app, now, zone)[0];
  const follow = followUpState(app, today);
  const action = app.nextAction ?? 'Follow up';
  if (reason?.kind === 'FOLLOW_UP_OVERDUE')
    return {
      title: action,
      context: `${app.role} · Overdue by ${reason.days} day${reason.days === 1 ? '' : 's'}`,
      detail: `Overdue by ${reason.days} day${reason.days === 1 ? '' : 's'}`,
      due: +app.nextActionDate!,
      urgent: true,
    };
  if (reason?.kind === 'RESULT_NEEDED')
    return {
      title: `Log the ${reason.round.title} result`,
      context: `${app.role} · Interview ended ${weekdayDate(dayKey(reason.round.scheduledStart, zone))}`,
      detail: `Interview ended ${weekdayDate(dayKey(reason.round.scheduledStart, zone))}`,
      due: +reason.round.scheduledStart,
      urgent: true,
      roundId: reason.round.id,
    };
  if (reason?.kind === 'INTERVIEW_SOON') {
    const isToday = dayKey(reason.round.scheduledStart, zone) === today;
    return {
      title: `Prepare ${reason.round.title}`,
      context: `${app.role} · ${isToday ? 'Today' : 'Tomorrow'} at ${hhmm(reason.round.scheduledStart, zone)}`,
      detail: `${isToday ? 'Today' : 'Tomorrow'} at ${hhmm(reason.round.scheduledStart, zone)}`,
      due: +reason.round.scheduledStart,
      urgent: isToday,
      roundId: reason.round.id,
    };
  }
  if (reason?.kind === 'FOLLOW_UP_TODAY')
    return {
      title: action,
      context: `${app.role} · Due today`,
      detail: `Due today`,
      due: +app.nextActionDate!,
      urgent: true,
    };
  const round = nextRound(app.rounds, now);
  if (round)
    return {
      title: `Prepare ${round.title}`,
      context: `${app.role} · ${weekdayDate(dayKey(round.scheduledStart, zone))} at ${hhmm(round.scheduledStart, zone)}`,
      detail: `${weekdayDate(dayKey(round.scheduledStart, zone))} at ${hhmm(round.scheduledStart, zone)}`,
      due: +round.scheduledStart,
      urgent: false,
      roundId: round.id,
    };
  if (follow.state === 'upcoming')
    return {
      title: action,
      context: `${app.role} · Due ${shortDate(follow.date)}`,
      detail: `Due ${shortDate(follow.date)}`,
      due: +app.nextActionDate!,
      urgent: false,
    };
  if (app.actionOwner === 'COMPANY') {
    const days = lastActivityDays(app.lastActivityAt, now, zone);
    return {
      title: 'Wait for the company',
      context: `${app.role} · Last activity ${days ? `${days} day${days === 1 ? '' : 's'} ago` : 'today'}`,
      detail: `Last activity ${days ? `${days} day${days === 1 ? '' : 's'} ago` : 'today'}`,
      due: Number.MAX_SAFE_INTEGER - 1,
      urgent: false,
    };
  }
  return {
    title: app.nextAction ?? 'Decide the next step',
    context: `${app.role} · No date set`,
    detail: `No date set`,
    due: Number.MAX_SAFE_INTEGER - 2,
    urgent: false,
  };
}
/**
 * The one filled primary on an application page: log the earliest result that is due,
 * else mark the next action done when it is yours and dated, else set one.
 */
export function pagePrimary(
  app: AppLike,
  now: Date,
  zone: string,
): 'log-result' | 'mark-done' | 'set-next-action' | null {
  if (!isOpen(app.stage)) return null;
  if (resultNeeded(app.rounds, now).length) return 'log-result';
  const follow = followUpState(app, dayKey(now, zone));
  if (app.actionOwner === 'ME' && follow.state !== 'none') return 'mark-done';
  if (!app.nextAction && !app.nextActionDate && app.actionOwner !== 'COMPANY')
    return 'set-next-action';
  return null;
}

/** Reminder windows: 'tomorrow' ≈ within 24h (only when not yet inside the short window), 'soon' = within offset. */
export function interviewWindow(
  r: { status: string; scheduledStart: Date },
  now: Date,
  offsetMinutes: number,
): 'soon' | 'day' | null {
  if (r.status !== 'SCHEDULED' || r.scheduledStart <= now) return null;
  const until = +r.scheduledStart - +now;
  if (until <= offsetMinutes * 60000) return 'soon';
  if (until <= 24 * 3600000) return 'day';
  return null;
}
/** One follow-up reminder per planned date, at or after the preferred local time. */
export function followUpReminderDue(
  app: { stage: string; nextActionDate: Date | null },
  now: Date,
  zone: string,
  preferredTime: string,
) {
  const today = dayKey(now, zone);
  const follow = followUpState(app, today);
  if (follow.state === 'overdue') return follow.date;
  if (
    follow.state === 'today' &&
    now >= repeatedInstant(today, preferredTime, zone)
  )
    return follow.date;
  return null;
}

export type WeeklyInput = {
  apps: {
    stage: string;
    appliedAt: Date | null;
    createdAt: Date;
    nextActionDate: Date | null;
  }[];
  rounds: {
    type: string;
    status: string;
    scheduledStart: Date;
    completedAt: Date | null;
  }[];
  activities: { type: string; toStage: string | null; occurredAt: Date }[];
  sessions: { category: string; startedAt: Date; endedAt: Date | null }[];
};
/** Factual week-to-date counts (owner Monday start). No scores. */
export function weeklyJobSummary(input: WeeklyInput, now: Date, zone: string) {
  const today = dayKey(now, zone),
    monday = weekDays(today)[0],
    start = repeatedInstant(monday, '00:00', zone);
  const inWeek = (d: Date | null) => !!d && d >= start && d <= now;
  const dateInWeek = (d: Date | null) =>
    !!d && calendarDate(d) >= monday && calendarDate(d) <= today;
  const liveRounds = input.rounds.filter(
    (r) => r.status !== 'CANCELLED' && inWeek(r.scheduledStart),
  );
  const jobSessions = input.sessions.filter(
    (s) =>
      s.category
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_') === 'JOB_SEARCH',
  );
  return {
    submitted: input.apps.filter((a) => dateInWeek(a.appliedAt)).length,
    recruiterScreens: liveRounds.filter((r) => r.type === 'RECRUITER').length,
    technical: liveRounds.filter((r) => technicalRounds.includes(r.type))
      .length,
    interviewsCompleted: input.rounds.filter(
      (r) => r.status === 'COMPLETED' && inWeek(r.completedAt),
    ).length,
    followUpsDue: input.apps.filter((a) =>
      ['overdue', 'today'].includes(followUpState(a, today).state),
    ).length,
    followUpsDone: input.activities.filter(
      (a) => a.type === 'FOLLOW_UP_DONE' && inWeek(a.occurredAt),
    ).length,
    stageMoves: input.activities.filter(
      (a) => a.type === 'STAGE_CHANGED' && inWeek(a.occurredAt),
    ).length,
    rejections: input.activities.filter(
      (a) =>
        a.type === 'STAGE_CHANGED' &&
        a.toStage === 'REJECTED' &&
        inWeek(a.occurredAt),
    ).length,
    active: input.apps.filter((a) => inProcessStages.includes(a.stage as Stage))
      .length,
    offers: input.apps.filter((a) => a.stage === 'OFFER').length,
    /** Applications logged (created) while a JOB_SEARCH session was running. */
    loggedInSessions: input.apps.filter(
      (a) =>
        inWeek(a.createdAt) &&
        jobSessions.some(
          (s) =>
            a.createdAt >= s.startedAt && a.createdAt <= (s.endedAt ?? now),
        ),
    ).length,
  };
}

/**
 * The next interviews across applications for the Jobs rail (WI-096): scheduled rounds
 * still to come, soonest first, with the prep still open on each.
 */
export function upcomingInterviews<
  R extends {
    id: string;
    title: string;
    status: string;
    scheduledStart: Date;
    aiPolicy?: string;
    prepItems?: { completed: boolean }[];
  },
>(apps: { id: string; company: string; rounds: R[] }[], now: Date, limit = 5) {
  return apps
    .flatMap((a) =>
      a.rounds
        .filter((r) => r.status === 'SCHEDULED' && r.scheduledStart >= now)
        .map((r) => ({
          id: r.id,
          applicationId: a.id,
          company: a.company,
          title: r.title,
          scheduledStart: r.scheduledStart,
          aiPolicy: r.aiPolicy ?? 'UNKNOWN',
          openPrep: (r.prepItems ?? []).filter((p) => !p.completed).length,
        })),
    )
    .sort((x, y) => +x.scheduledStart - +y.scheduledStart)
    .slice(0, limit);
}
/**
 * The funnel's rows (WI-096): weeks with nothing fold away unless `showAll`; the current
 * week always shows. Returns the rows to show and how many were folded.
 */
export function funnelRows<T extends { monday: string; counts: number[] }>(
  weeks: T[],
  thisMonday: string,
  showAll: boolean,
) {
  const kept = showAll
    ? weeks
    : weeks.filter(
        (w) => w.monday === thisMonday || w.counts.some((n) => n > 0),
      );
  return { rows: kept, folded: weeks.length - kept.length };
}

/** What an application's timeline row says (WI-125: moved from the application page). */
export function activityLine(
  a: {
    type: string;
    fromStage?: string | null;
    toStage?: string | null;
    note?: string | null;
    previousStart?: Date | null;
    newStart?: Date | null;
  },
  zone: string,
) {
  const at = (d: Date) => formatInTimeZone(d, zone, 'd MMM, HH:mm');
  switch (a.type) {
    case 'CREATED':
      return `Added as ${label(a.toStage ?? 'SAVED')}`;
    case 'STAGE_CHANGED':
      return a.fromStage
        ? `${label(a.fromStage)} to ${label(a.toStage ?? '')}`
        : `Moved to ${label(a.toStage ?? '')}`;
    case 'INTERVIEW_SCHEDULED':
      return `Interview scheduled: ${a.note ?? ''}${a.newStart ? ` for ${at(a.newStart)}` : ''}`;
    case 'INTERVIEW_RESCHEDULED':
      return `Interview rescheduled: ${a.previousStart ? at(a.previousStart) : '?'} to ${a.newStart ? at(a.newStart) : '?'}`;
    case 'INTERVIEW_RESULT':
      return `Interview result — ${a.note ?? ''}`;
    case 'FOLLOW_UP_SET':
      return 'Next action updated';
    case 'FOLLOW_UP_DONE':
      return 'Next action completed';
    case 'NOTE':
      return 'Note';
  }
}

/**
 * A stored history note as the timeline shows it (WI-160, UX-14). A next action's note was
 * written "Email the recruiter · due 2026-12-09 · my action" before WI-160; it reads
 * "… · due Wed 9 Dec · your move". Only the parts the app itself wrote are changed, and only
 * on screen: the stored row is history and is never rewritten.
 */
export function activityNote(type: string, note: string) {
  if (type !== 'FOLLOW_UP_SET') return note;
  return note
    .split(' · ')
    .map((part) => {
      const due = /^due (\d{4}-\d{2}-\d{2})$/.exec(part);
      if (due && !Number.isNaN(Date.parse(`${due[1]}T12:00:00Z`)))
        return `due ${weekdayDate(due[1])}`;
      return part === 'my action'
        ? 'your move'
        : part === 'waiting on company'
          ? 'their move'
          : part;
    })
    .join(' · ');
}
