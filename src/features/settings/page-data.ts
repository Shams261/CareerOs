import 'server-only';
import { formatDistance } from 'date-fns';
import { db, type owner } from '@/server/db';
import { savedRumiButton, savedTextSize, savedTheme } from '@/server/theme';
import { activeSessions, currentSession } from '@/server/session';
import { healthCheck } from '@/server/health';
import { pushConfig } from '@/lib/env';
import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { setupState } from '@/features/setup/service';
import { curriculumSummary } from '@/features/curriculum/service';
import { activeDevices } from '@/features/push/service';
import { aiState, rumiCacheUse } from '@/features/ai/service';
import { memories } from '@/features/agent/service';
import { agentSetting, rumiStyle } from '@/features/agent/memory-service';
import { lastSentText } from './domain';
import { cacheLine } from '@/features/ai/domain';
import { ownReminders } from '@/features/notifications/own-reminder';
import { ownReminderWords } from '@/features/notifications/own-reminder-domain';

export type SettingsOwner = Awaited<ReturnType<typeof owner>>;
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
    setup,
    ai,
    memoryLines,
    agent,
    style,
    sessions,
    sentRows,
    curriculum,
    waiting,
    cacheUse,
  ] = await Promise.all([
    // Revision's two rows and Jobs' two (WI-153); the retired kinds are not shown.
    db().notificationPreference.findMany({ where: { userId: user.id } }),
    activeDevices(user.id),
    healthCheck(),
    db().calendarConnection.findUnique({ where: { userId: user.id } }),
    db().jobRun.findMany(),
    setupState(user),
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
    curriculumSummary(),
    // WI-162 (Part 8): the owner's reminders still to ring, under their switch.
    ownReminders(user, now),
    // WI-162 (Part 9.1): what share of Rumi's reading came from the cache this month.
    rumiCacheUse(user, now),
  ]);
  const today = dayKey(now, user.timezone);
  const prefOf = (type: string) => prefs.find((p) => p.type === type) ?? null;
  const job = (name: string) => jobs.find((j) => j.name === name);
  return {
    user,
    now,
    flash,
    today,
    rumiCache: cacheLine(cacheUse),
    ownReminders: waiting.map((r) => {
      const day = dayKey(r.scheduledFor, user.timezone);
      return {
        id: r.id,
        words: ownReminderWords(r.metadata) ?? r.body,
        when: `${day === today ? 'Today' : weekdayDate(day)} · ${hhmm(r.scheduledFor, user.timezone)}`,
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
    curriculum,
    revisionPref: prefOf('TECHNICAL_REVIEW'),
    dsaRevisionPref: prefOf('DSA_REVISION'),
    followUpPref: prefOf('JOB_FOLLOW_UP'),
    interviewPref: prefOf('INTERVIEW'),
    steps: setup,
    // Home no longer carries the setup steps (2026-12-04): Settings is their one place.
    remaining: setup.filter((s) => !s.done),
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
