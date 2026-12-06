import 'server-only';
import { formatInTimeZone } from 'date-fns-tz';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { dayBounds } from '@/lib/time';
import { shiftDay } from '@/lib/day';

const dayName = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'EEE');

/**
 * What the scheduler will send in the week starting `monday`, read from the same switches,
 * preferences and dates it uses: the four reminders (WI-153), then Jobs' two while Jobs is on.
 * Facts only: nothing here is written or scheduled.
 */
export async function remindersPreview(user: ScheduleUser, monday: string) {
  const sunday = shiftDay(monday, 6),
    start = dayBounds(monday, user.timezone).start,
    end = dayBounds(sunday, user.timezone).end;
  const [
    switches,
    prefs,
    dsaDue,
    reviewsDue,
    followUps,
    interviews,
    roadmapDue,
    lessonsDue,
  ] = await Promise.all([
    db().user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        remindPlan: true,
        remindGoal: true,
        remindWrap: true,
        practiceOn: true,
        jobsOn: true,
      },
    }),
    db().notificationPreference.findMany({ where: { userId: user.id } }),
    db().dsaProblem.count({
      where: {
        userId: user.id,
        hiddenAt: null,
        nextRevisionAt: { gte: new Date(monday), lte: new Date(sunday) },
      },
    }),
    db().learningTopic.count({
      where: {
        userId: user.id,
        nextReviewDate: { gte: new Date(monday), lte: new Date(sunday) },
        status: { notIn: ['COMPLETED', 'PAUSED'] },
      },
    }),
    db().jobApplication.findMany({
      where: {
        userId: user.id,
        stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
        nextActionDate: { gte: new Date(monday), lte: new Date(sunday) },
      },
      select: { company: true, nextActionDate: true },
      orderBy: { nextActionDate: 'asc' },
    }),
    db().interviewRound.findMany({
      where: {
        userId: user.id,
        status: 'SCHEDULED',
        scheduledStart: { gte: start, lt: end },
      },
      select: {
        scheduledStart: true,
        application: { select: { company: true } },
      },
      orderBy: { scheduledStart: 'asc' },
    }),
    db().roadmapItem.count({
      where: {
        userId: user.id,
        status: 'DONE',
        // While Practice is off, its lessons are left out of Revision (WI-153).
        roadmap: { archivedAt: null, surface: 'ROADMAP' },
        nextRevisionAt: { gte: new Date(monday), lte: new Date(sunday) },
      },
    }),
    db().roadmapItem.count({
      where: {
        userId: user.id,
        status: 'DONE',
        roadmap: { archivedAt: null, surface: 'PRACTICE' },
        nextRevisionAt: { gte: new Date(monday), lte: new Date(sunday) },
      },
    }),
  ]);
  const pref = (type: string) => prefs.find((p) => p.type === type);
  // A missing preference is off, as the scheduler reads it (it loads enabled rows only).
  const on = (type: string) => pref(type)?.enabled ?? false;
  // Preferred times are stored as 24-hour "HH:MM", the app's one clock style.
  const time = (type: string, fallback: string) =>
    pref(type)?.preferredTime ?? fallback;
  const practice = switches.practiceOn;
  const revisionsDue =
    reviewsDue + roadmapDue + (practice ? lessonsDue + dsaDue : 0);
  const revisionTime = time('TECHNICAL_REVIEW', time('DSA_REVISION', '18:00'));
  const lines: { title: string; detail: string; on: boolean }[] = [
    {
      title: 'Plan',
      on: switches.remindPlan,
      detail: 'An hour before the first goal of a day with goals.',
    },
    {
      title: 'Goal',
      on: switches.remindGoal,
      detail: '30 minutes before a goal, and after a start with nothing begun.',
    },
    {
      title: 'Wrap',
      on: switches.remindWrap,
      detail: 'From 21:00, only when the day is still open.',
    },
    {
      title: 'Revision',
      on: on('TECHNICAL_REVIEW') || (practice && on('DSA_REVISION')),
      detail: `${revisionTime} on days with something due · ${revisionsDue ? `${revisionsDue} due this week` : 'nothing due this week'}.`,
    },
  ];
  if (switches.jobsOn)
    lines.push(
      {
        title: 'Job follow-ups',
        on: on('JOB_FOLLOW_UP'),
        detail: followUps.length
          ? `${time('JOB_FOLLOW_UP', '09:00')} on ${followUps
              .map(
                (a) =>
                  `${dayName(a.nextActionDate!.toISOString().slice(0, 10))} (${a.company})`,
              )
              .join(', ')}.`
          : 'No follow-ups dated this week.',
      },
      {
        title: 'Interviews',
        on: on('INTERVIEW'),
        detail: interviews.length
          ? `About a day before and ${pref('INTERVIEW')?.offsetMinutes ?? 60} minutes before: ${interviews
              .map(
                (r) =>
                  `${formatInTimeZone(r.scheduledStart, user.timezone, 'EEE HH:mm')} ${r.application.company}`,
              )
              .join(', ')}.`
          : 'No interviews scheduled this week.',
      },
    );
  return lines;
}
