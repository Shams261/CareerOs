import 'server-only';
import { dueItemWhere } from '@/features/roadmap/ladder';
import { db } from '@/server/db';
import {
  clockTime,
  dayKey,
  hhmm,
  repeatedInstant,
  weekdayDate,
} from '@/lib/time';
import { reminderKey } from './domain';
import { locked } from '@/server/lock';
import { followUpReminderDue, interviewWindow } from '@/features/jobs/domain';
import { nudgeSetting } from '@/features/nudges/service';
import { inQuietHours } from '@/features/nudges/domain';
import { dueWhere, revisionIsDue } from '@/features/dsa/domain';
import { processRumiReminders } from '@/features/reminders/service';
import { anyMoment, preferenceSends } from '@/features/reminders/domain';
import { streakFor } from '@/features/streak/service';

/**
 * The reminder job (cron). Since WI-153 it sends four reminders, each with its own switch:
 * Rumi's Plan, Goal and Wrap (`processRumiReminders`) and Revision (the `TECHNICAL_REVIEW` and
 * `DSA_REVISION` rows, the second while Practice is on), plus Jobs' two while Jobs is on. The
 * study nudges, the daily review, the check-in, the older before and after reminders and the
 * weekly review are retired: nothing new is created for them (`preferenceSends`).
 */
export async function processNotifications(now = new Date()) {
  const users = await db().user.findMany({
    include: { preferences: { where: { enabled: true } }, studyNudges: true },
  });
  let candidates = 0;
  for (const user of users) {
    const streak = anyMoment(user) ? await streakFor(user, now) : null;
    // The stored quiet hours (or the default 22:00 to 07:30): every reminder made in them
    // waits in the bell, shown in the app and never pushed (WI-166, the owner's rule of
    // 2026-12-12, which Settings states). Only the owner's own reminders ring then; they are
    // not made here (`notifications/own-reminder.ts`).
    const nudges = nudgeSetting(user.studyNudges);
    const quiet = inQuietHours(
      hhmm(now, user.timezone),
      nudges.quietStart,
      nudges.quietEnd,
    );
    await locked(user.id, async (tx) => {
      if (streak)
        candidates += await processRumiReminders(tx, user, streak, now, quiet);
      for (const pref of user.preferences) {
        if (!preferenceSends(pref.type, user)) continue;
        const queue = async (
          entity: string,
          occurrence: string,
          title: string,
          scheduledFor: Date,
          inAppOnly = quiet,
        ) => {
          await tx.notificationLog.upsert({
            where: {
              dedupeKey: reminderKey(user.id, pref.type, entity, occurrence),
            },
            update: {},
            create: {
              userId: user.id,
              type: pref.type,
              title,
              body: title,
              scheduledFor,
              dedupeKey: reminderKey(user.id, pref.type, entity, occurrence),
              inAppOnly,
            },
          });
          candidates++;
        };
        if (pref.type === 'JOB_FOLLOW_UP') {
          const jobs = await tx.jobApplication.findMany({
            where: {
              userId: user.id,
              stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
              nextActionDate: { not: null },
            },
            // Only what the reminder says (WI-160, ARCH-7): never notes or contacts.
            select: {
              id: true,
              company: true,
              stage: true,
              nextAction: true,
              nextActionDate: true,
            },
          });
          for (const job of jobs) {
            // One reminder per planned follow-up date; overdue dates are not repeated daily.
            const planned = followUpReminderDue(
              job,
              now,
              user.timezone,
              pref.preferredTime,
            );
            if (planned)
              await queue(
                job.id,
                planned,
                planned < dayKey(now, user.timezone)
                  ? `Follow-up overdue since ${weekdayDate(planned)}: ${job.company} — ${job.nextAction ?? 'follow up'}.`
                  : `You planned to follow up with ${job.company} today, ${weekdayDate(planned)}: ${job.nextAction ?? 'follow up'}.`,
                now,
              );
          }
        }
        if (pref.type === 'INTERVIEW') {
          const rounds = await tx.interviewRound.findMany({
            where: {
              userId: user.id,
              status: 'SCHEDULED',
              scheduledStart: { gt: now, lte: new Date(+now + 86400000) },
              application: { stage: { notIn: ['REJECTED', 'WITHDRAWN'] } },
            },
            include: {
              application: { select: { company: true } },
              prepItems: { where: { completed: false }, select: { id: true } },
            },
          });
          for (const r of rounds) {
            const window = interviewWindow(r, now, pref.offsetMinutes);
            if (!window) continue;
            // Relative words age badly in an inbox: the absolute date always travels with them (B9).
            const startDay = dayKey(r.scheduledStart, user.timezone);
            const when = `${startDay === dayKey(now, user.timezone) ? 'today' : 'tomorrow'}, ${weekdayDate(startDay)} at ${clockTime(r.scheduledStart, user.timezone)}`;
            const prep = r.prepItems.length
              ? ` ${r.prepItems.length} prep item${r.prepItems.length === 1 ? '' : 's'} open.`
              : '';
            // Keyed by start instant: a reschedule re-arms reminders, a retry never duplicates them.
            await queue(
              r.id,
              `${r.scheduledStart.toISOString()}:${window}`,
              window === 'soon'
                ? `Interview in ${Math.max(1, Math.ceil((+r.scheduledStart - +now) / 60000))} minutes: ${r.application.company} — ${r.title}.`
                : `Your ${r.application.company} ${r.title} interview is ${when}.${prep}`,
              now,
              quiet,
            );
          }
        }
        if (pref.type === 'TECHNICAL_REVIEW') {
          const reviewDay = dayKey(now, user.timezone);
          // Roadmap items (WI-012) and Learn topics share one revision reminder. While
          // Practice is off (WI-153), the lessons it shows are left out with it.
          const [items, topics] = await Promise.all([
            tx.roadmapItem.count({
              where: {
                userId: user.id,
                // The one rule (WI-159, ADR-040): nothing on a roadmap whose revision is off.
                ...dueItemWhere(reviewDay),
                AND: [
                  {
                    roadmap: {
                      ...(user.practiceOn
                        ? {}
                        : { surface: 'ROADMAP' as const }),
                    },
                  },
                ],
              },
            }),
            tx.learningTopic.count({
              where: {
                userId: user.id,
                subject: { userId: user.id, status: 'ACTIVE' },
                status: {
                  in: ['LEARNING', 'NEEDS_REVISION', 'INTERVIEW_READY'],
                },
                nextReviewDate: { lte: new Date(reviewDay) },
              },
            }),
          ]);
          const due = items + topics;
          if (
            due &&
            now >= repeatedInstant(reviewDay, pref.preferredTime, user.timezone)
          )
            await queue(
              'day',
              reviewDay,
              `${due} item${due === 1 ? '' : 's'} due for revision today.`,
              now,
            );
        }
        if (pref.type === 'DSA_REVISION') {
          // Revision dates and daily deduplication use the owner's calendar zone.
          const revisionDay = dayKey(now, user.timezone);
          // Practice's one rule for due (ADR-038): a step whose day is today or gone and that
          // the owner has not completed, and an older date without a ladder.
          const due = (
            await tx.dsaProblem.findMany({
              where: {
                userId: user.id,
                hiddenAt: null,
                ...dueWhere(revisionDay),
              },
              select: {
                attemptsCount: true,
                nextRevisionAt: true,
                revisionStartedOn: true,
                revisionOutcomes: true,
              },
            })
          ).filter((p) => revisionIsDue(p, revisionDay)).length;
          if (
            due &&
            now >=
              repeatedInstant(revisionDay, pref.preferredTime, user.timezone)
          )
            await queue(
              'day',
              revisionDay,
              `${due} DSA problem${due === 1 ? '' : 's'} due for revision today.`,
              now,
            );
        }
      }
    });
  }
  return { candidates };
}

/**
 * R3: the owner opened Silsila from this notification. Set once (a later click keeps the first
 * time) and only for the owner's own row. Returns whether a row was stamped.
 */
export async function markNotificationOpened(
  userId: string,
  id: string,
  now = new Date(),
) {
  const { count } = await db().notificationLog.updateMany({
    where: { id, userId, openedAt: null },
    data: { openedAt: now },
  });
  return count === 1;
}
