import 'server-only';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { dayKey, shortDate } from '@/lib/time';
import { aiConfig } from '@/lib/env';
import { isTestNamed } from '@/lib/test-data';
import { dueContext } from '@/features/attention/domain';
import { prepDocs } from '@/features/prep/service';
import { estimateMicros, searchQueries } from '@/features/prep/domain';
import { applicationDetail } from './service';
import { TIMELINE_READ } from './reads';
import {
  applicationMove,
  calendarDate,
  followUpState,
  isOpen,
  label,
  ownerLabel,
  resultNeeded,
} from './domain';

/**
 * Everything an application page shows, read in one place (WI-126). Null when the id is not
 * the owner's. The lists beside the application need only its id, so they load alongside it
 * (WI-061).
 */
export async function applicationPage(
  user: ScheduleUser,
  id: string,
  now: Date,
  /** The whole timeline, after "Show all" (WI-160); else its newest entries. */
  allActivity = false,
) {
  const ai = !!aiConfig();
  // The prep forms' link choices are read when a round's panel opens (WI-160, ARCH-6).
  const side = Promise.all([
    // Prepare with Rumi (WI-042): the docs, and what a new one would send.
    ai ? prepDocs(user, id) : [],
    ai
      ? db().roadmapItem.count({
          where: {
            userId: user.id,
            roadmap: { studyAi: true, archivedAt: null },
          },
        })
      : 0,
    ai
      ? db().dsaProblem.count({
          where: { userId: user.id, hiddenAt: null },
        })
      : 0,
  ]);
  side.catch(() => undefined);
  const detail = await applicationDetail(user, id, allActivity);
  if (!detail) return null;
  // The newest entries, and whether older ones were left unread (WI-160, ARCH-12).
  const olderActivity =
    !allActivity && detail.activities.length > TIMELINE_READ;
  const app = olderActivity
    ? { ...detail, activities: detail.activities.slice(0, TIMELINE_READ) }
    : detail;
  const zone = user.timezone,
    today = dayKey(now, zone),
    follow = followUpState(app, today),
    open = isOpen(app.stage);
  const [docs, studyItems, problemCount] = await side;
  // The rounds a doc would use: the upcoming ones, else every scheduled one (as `material`).
  const scheduled = app.rounds.filter((r) => r.status === 'SCHEDULED');
  const upcoming = scheduled.filter((r) => r.scheduledStart >= now);
  const prepRounds = upcoming.length ? upcoming : scheduled;
  const prepQueries = searchQueries({
    company: app.company,
    role: app.role,
    roundTypes: [...prepRounds.map((r) => r.type), ...app.formats],
  });
  // Prepare with Rumi sits inside the next upcoming round when there is one, else in the rail
  // (WI-058): the doc belongs beside the interview it prepares for.
  const showPrep = ai && open && !isTestNamed(app.company, app.role);
  const hasAction = !!(app.nextAction || app.nextActionDate);
  // The one next move, by the same rule as its row on /jobs (WI-161, Q): the page's card says
  // it in the same words and its one button does it.
  const move = applicationMove(
    { ...app, lastActivityAt: app.activities[0]?.occurredAt ?? app.createdAt },
    now,
    zone,
  );
  // Upcoming first and open, soonest first; the finished ones after, newest first, one line
  // each (WI-161, T).
  const upcomingRounds = app.rounds
    .filter((r) => r.status === 'SCHEDULED')
    .sort((a, b) => +a.scheduledStart - +b.scheduledStart);
  const pastRounds = app.rounds
    .filter((r) => r.status !== 'SCHEDULED')
    .sort((a, b) => +b.scheduledStart - +a.scheduledStart);
  // Debrief only on the latest finished interview that has no notes yet (WI-161, decision 6).
  const latest = pastRounds.find((r) => r.status === 'COMPLETED');
  const debriefRound =
    ai &&
    latest &&
    !latest.outcomeNotes &&
    !latest.topicsAsked &&
    !latest.wentWell &&
    !latest.toImprove
      ? latest.id
      : null;
  const details = (
    [
      [
        'Applied',
        app.appliedAt
          ? `${shortDate(calendarDate(app.appliedAt))}${app.source ? ` via ${app.source}` : ''}`
          : app.source
            ? `Not yet · ${app.source}`
            : null,
      ],
      [
        'Where',
        [
          app.location,
          app.workArrangement !== 'UNKNOWN' ? label(app.workArrangement) : null,
          app.employmentType,
        ]
          .filter(Boolean)
          .join(' · ') || null,
      ],
      [
        'Recruiter',
        app.recruiterName
          ? `${app.recruiterName}${app.recruiterContact ? ` · ${app.recruiterContact}` : ''}`
          : null,
      ],
      ['Hiring contact', app.hiringContact],
      [
        'Priority',
        app.priority === 1 ? 'High' : app.priority === 3 ? 'Low' : null,
      ],
      ['Notes', app.notes],
      ['Offer / compensation', app.compensationNotes],
    ] as [string, string | null | undefined][]
  ).filter((row): row is [string, string] => !!row[1]);
  return {
    app,
    now,
    zone,
    today,
    follow,
    open,
    move,
    upcomingRounds,
    pastRounds,
    debriefRound,
    // The earliest interview whose result is still due: the card asks How did it go? for it.
    resultRound: resultNeeded(app.rounds, now).sort(
      (a, b) => +a.scheduledStart - +b.scheduledStart,
    )[0],
    docs,
    showPrep,
    prepRound: showPrep ? upcoming[0] : undefined,
    prepPreview: {
      queries: prepQueries,
      rounds: prepRounds.length,
      roadmapItems: Math.min(studyItems, 60),
      problems: Math.min(problemCount, 40),
      hasJobDescription: !!app.jobDescription?.trim(),
      estimateMicros: estimateMicros(prepQueries.length),
    },
    // With older entries unread, the first entry is among them.
    hasCreated:
      olderActivity || app.activities.some((a) => a.type === 'CREATED'),
    olderActivity,
    allActivity,
    hasAction,
    moveContext: [
      follow.state === 'overdue' || follow.state === 'today'
        ? dueContext(follow.date, today)
        : follow.state === 'upcoming'
          ? `Due ${shortDate(follow.date)}`
          : 'No date set',
      ownerLabel(app.actionOwner),
    ].join(' · '),
    details,
  };
}
export type ApplicationView = NonNullable<
  Awaited<ReturnType<typeof applicationPage>>
>;

/** Prep items and weak areas that point at a learning topic or a problem (WI-130). */
export const interviewMentions = (
  userId: string,
  learningTopicId?: string,
  dsaProblemId?: string,
) =>
  db().interviewPrepItem.findMany({
    where: {
      userId,
      round: { userId },
      ...(learningTopicId ? { learningTopicId } : { dsaProblemId }),
    },
    // Only what the backlink shows (WI-160, ARCH-7).
    select: {
      id: true,
      title: true,
      kind: true,
      completed: true,
      round: {
        select: {
          id: true,
          title: true,
          applicationId: true,
          application: { select: { company: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
