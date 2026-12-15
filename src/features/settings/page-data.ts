import 'server-only';
import { formatDistance } from 'date-fns';
import { db, type owner } from '@/server/db';
import { savedRumiButton, savedTextSize, savedTheme } from '@/server/theme';
import { activeSessions, currentSession } from '@/server/session';
import { healthCheck } from '@/server/health';
import { pushConfig } from '@/lib/env';
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { activeDevices } from '@/features/push/service';
import { aiState, rumiCacheUse } from '@/features/ai/service';
import { memories } from '@/features/agent/service';
import { agentSetting, rumiStyle } from '@/features/agent/memory-service';
import { lastSentText, ringsToday } from './domain';
import { repeatedInstant } from '@/lib/time';
import { reminderKey } from '@/features/notifications/domain';
import { followUpState, interviewWindow } from '@/features/jobs/domain';
import { DEFAULT_NUDGES } from '@/features/nudges/domain';
import { cacheLine } from '@/features/ai/domain';
import { startFreshView } from '@/features/sprint/page-data';
import { ownReminders } from '@/features/notifications/own-reminder';
import { ownReminderWords } from '@/features/notifications/own-reminder-domain';

export type SettingsOwner = Awaited<ReturnType<typeof owner>>;

/**
 * WI-166 (the final audit's T2-7): what the reminder job will still make today besides the
 * goals' reminders, by its own rules (`followUpReminderDue`, `interviewWindow`) and dedupe
 * keys: Jobs' follow-ups and interview reminders while Jobs is on, and whether today's revision
 * reminder was already made.
 */
async function jobsAndRevisionToday(
  user: SettingsOwner,
  prefs: {
    type: string;
    enabled: boolean;
    preferredTime: string;
    offsetMinutes: number;
  }[],
  today: string,
  now: Date,
) {
  const on = (type: string) =>
    prefs.find((p) => p.type === type && p.enabled) ?? null;
  const follow = user.jobsOn ? on('JOB_FOLLOW_UP') : null;
  const interview = user.jobsOn ? on('INTERVIEW') : null;
  const revisions = ['TECHNICAL_REVIEW', 'DSA_REVISION'].filter(
    (t) => on(t) && (t !== 'DSA_REVISION' || user.practiceOn),
  );
  const end = new Date(+now + 26 * 3600_000);
  const [apps, rounds] = await Promise.all([
    follow
      ? db().jobApplication.findMany({
          where: {
            userId: user.id,
            stage: { notIn: ['REJECTED', 'WITHDRAWN'] },
            nextActionDate: { not: null, lte: new Date(today) },
          },
          select: { id: true, stage: true, nextActionDate: true },
        })
      : [],
    interview
      ? db().interviewRound.findMany({
          where: {
            application: { userId: user.id },
            status: 'SCHEDULED',
            scheduledStart: { gt: now, lt: end },
          },
          select: { id: true, status: true, scheduledStart: true },
        })
      : [],
  ]);
  const zone = user.timezone;
  const candidates: { key: string; at: Date; kind: 'follow' | 'round' }[] = [];
  for (const a of apps) {
    const state = followUpState(a, today);
    if (state.state !== 'today' && state.state !== 'overdue') continue;
    const at =
      state.state === 'overdue'
        ? now
        : repeatedInstant(today, follow!.preferredTime, zone);
    candidates.push({
      key: reminderKey(user.id, 'JOB_FOLLOW_UP', a.id, state.date),
      at,
      kind: 'follow',
    });
  }
  for (const r of rounds) {
    const offset = interview!.offsetMinutes;
    const windows: ['day' | 'soon', Date][] = [
      ['day', new Date(+r.scheduledStart - 24 * 3600_000)],
      ['soon', new Date(+r.scheduledStart - offset * 60_000)],
    ];
    for (const [window, from] of windows) {
      if (window === 'day' && interviewWindow(r, now, offset) === 'soon')
        continue;
      const at = +from < +now ? now : from;
      if (dayKey(at, zone) !== today) continue;
      candidates.push({
        key: reminderKey(
          user.id,
          'INTERVIEW',
          r.id,
          `${r.scheduledStart.toISOString()}:${window}`,
        ),
        at,
        kind: 'round',
      });
    }
  }
  const revisionKeys = revisions.map((t) =>
    reminderKey(user.id, t, 'day', today),
  );
  const keys = [...candidates.map((c) => c.key), ...revisionKeys];
  const made = new Set(
    keys.length
      ? (
          await db().notificationLog.findMany({
            where: { userId: user.id, dedupeKey: { in: keys } },
            select: { dedupeKey: true },
          })
        ).map((n) => n.dedupeKey)
      : [],
  );
  const left = candidates.filter((c) => !made.has(c.key));
  return {
    jobs: {
      follow: left.filter((c) => c.kind === 'follow').map((c) => c.at),
      interviews: left.filter((c) => c.kind === 'round').map((c) => c.at),
    },
    revisionSent:
      revisionKeys.length > 0 && revisionKeys.every((k) => made.has(k)),
  };
}
const ago = (d: Date | null | undefined, now: Date) =>
  d ? formatDistance(d, now, { addSuffix: true }) : 'never';

/** Everything Settings shows, read in one place (WI-127). */
export async function settingsPage(
  user: SettingsOwner,
  flash: { google?: string; reason?: string },
  now: Date,
) {
  const [theme, size, rumiButton] = await Promise.all([
    savedTheme(),
    savedTextSize(),
    savedRumiButton(),
  ]);
  const push = (() => {
    try {
      return pushConfig();
    } catch {
      return null;
    }
  })();
  const [
    prefs,
    devices,
    health,
    calendar,
    jobs,
    ai,
    memoryLines,
    agent,
    style,
    sessions,
    sentRows,
    waiting,
    cacheUse,
    quiet,
    todays,
    startFresh,
  ] = await Promise.all([
    // Revision's two rows and Jobs' two (WI-153); the retired kinds are not shown.
    db().notificationPreference.findMany({ where: { userId: user.id } }),
    activeDevices(user.id),
    healthCheck(),
    db().calendarConnection.findUnique({ where: { userId: user.id } }),
    db().jobRun.findMany(),
    aiState(user, now),
    memories(user),
    agentSetting(user),
    rumiStyle(user),
    // Signed-in devices (WI-057); this request's session is marked.
    currentSession().then((c) => activeSessions(user.id, c?.id ?? null, now)),
    // When each kind of reminder last reached a device, so the owner can see it really goes
    // (WI-060). WI-164: by `sentAt`, the push that was delivered; a reminder that was only
    // queued (no device, quiet hours, in-app only) is not "sent".
    db().notificationLog.groupBy({
      by: ['type'],
      where: { userId: user.id, sentAt: { not: null } },
      _max: { sentAt: true },
    }),
    // WI-162 (Part 8): the owner's reminders still to ring, under their switch.
    ownReminders(user, now),
    // WI-162 (Part 9.1): what share of Rumi's reading came from the cache this month.
    rumiCacheUse(user, now),
    // WI-165: quiet hours have a row; the job reads the same two fields.
    db().studyNudgeSetting.findUnique({
      where: { userId: user.id },
      select: { quietStart: true, quietEnd: true },
    }),
    // WI-165: today's goals that have a time, for the line of what still rings today.
    db().timeBlock.findMany({
      where: {
        dailyPlan: {
          userId: user.id,
          date: new Date(dayKey(now, user.timezone)),
        },
        status: 'PLANNED',
      },
      select: { plannedStart: true },
    }),
    // WI-169: Start fresh's panel (the stretch now) and the sprint's length.
    startFreshView(user, now),
  ]);
  const today = dayKey(now, user.timezone);
  const revision = prefs.find((p) => p.type === 'TECHNICAL_REVIEW');
  const ringing = await jobsAndRevisionToday(user, prefs, today, now);
  const dsaRevision = prefs.find((p) => p.type === 'DSA_REVISION');
  const prefOf = (type: string) => prefs.find((p) => p.type === type) ?? null;
  const job = (name: string) => jobs.find((j) => j.name === name);
  return {
    user,
    now,
    flash,
    today,
    rumiCache: cacheLine(cacheUse),
    startFresh,
    quiet: {
      start: quiet?.quietStart ?? DEFAULT_NUDGES.quietStart,
      end: quiet?.quietEnd ?? DEFAULT_NUDGES.quietEnd,
    },
    rings: ringsToday({
      now,
      zone: user.timezone,
      plan: user.remindPlan,
      goal: user.remindGoal,
      wrap: user.remindWrap,
      starts: todays.map((b) => b.plannedStart),
      revision: {
        on: !!revision?.enabled || (user.practiceOn && !!dsaRevision?.enabled),
        time: revision?.preferredTime ?? dsaRevision?.preferredTime ?? '18:00',
      },
      own: user.remindOwn
        ? waiting
            .filter((r) => dayKey(r.scheduledFor, user.timezone) === today)
            .map((r) => r.scheduledFor)
        : [],
      jobs: ringing.jobs,
      revisionSent: ringing.revisionSent,
      quiet: {
        start: quiet?.quietStart ?? DEFAULT_NUDGES.quietStart,
        end: quiet?.quietEnd ?? DEFAULT_NUDGES.quietEnd,
      },
    }),
    ownReminders: waiting.map((r) => {
      const day = dayKey(r.scheduledFor, user.timezone);
      return {
        id: r.id,
        words: ownReminderWords(r.metadata) ?? r.body,
        when: `${day === today ? 'Today' : weekdayDate(day)} · ${clockTime(r.scheduledFor, user.timezone)}`,
      };
    }),
    theme,
    size,
    rumiButton,
    push,
    devices,
    calendar,
    ai,
    memoryLines,
    agent,
    style,
    sessions,
    revisionPref: prefOf('TECHNICAL_REVIEW'),
    dsaRevisionPref: prefOf('DSA_REVISION'),
    followUpPref: prefOf('JOB_FOLLOW_UP'),
    interviewPref: prefOf('INTERVIEW'),
    healthy:
      health.database === 'ok' &&
      health.sessionTimeZone === 'UTC' &&
      health.schema === 'current',
    statusLine: [
      `Database ${health.database === 'ok' ? 'ok' : 'unreachable'}`,
      health.sessionTimeZone === 'UTC'
        ? 'UTC'
        : 'session time zone needs attention',
      health.schema === 'current' ? 'schema current' : 'migration pending',
      `reminder job ${ago(job('notifications')?.lastSucceededAt, now)}`,
      `calendar sync ${ago(job('calendar-sync')?.lastSucceededAt, now)}`,
    ].join(' · '),
    sent: (types: string[]) =>
      lastSentText(
        sentRows
          .filter((r) => types.includes(r.type))
          .map((r) => r._max.sentAt),
        user.timezone,
      ),
  };
}
export type SettingsView = Awaited<ReturnType<typeof settingsPage>>;
