import { Bell } from 'lucide-react';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { dsaSnapshot } from '@/features/dsa/service';
import { formatInTimeZone } from 'date-fns-tz';
import { ladderLine, ladderState, revisionQueue } from '@/features/dsa/domain';
import { jobTodaySummary } from '@/features/jobs/service';
import { revisionDue } from '@/features/roadmap/service';
import { weeklyReviewOpen } from '@/features/review/service';
import { dayKey } from '@/lib/time';
import { cookies } from 'next/headers';
import { attentionItems, type RoundLike } from './domain';
import { BellLists } from './attention-rows';
import { BELL_COOKIE, bellView, bellWhen, readCleared } from './bell';
import { owner } from '@/server/db';
import { todaysInterviews } from '@/features/jobs/service';
import { PanelButton, SidePanel } from './panels';
import { bellNotifications } from './reads';
import { buttonProps } from '@/components/ui/button-class';
import { FORM_MESSAGE } from '@/components/ui/classes';
import { areasOf, hiddenNotificationTypes } from '@/features/areas/domain';

/**
 * The bell, on every page beside the brand (WI-152; two lists since 2026-12-04). Notifications: what was
 * sent in the last seven days, Rumi's reminders included, with Mark all read. To do: what
 * waits to be done, from the memoized snapshots, each with Clear. The number counts the
 * unread notifications and the to-dos that were not cleared. Rendered behind its own Suspense
 * and error boundary, so the header never waits for it.
 */
export async function AttentionBell() {
  const user = await owner();
  const now = new Date();
  const today = dayKey(now, user.timezone);
  // Practice and Jobs can be off (WI-153): an area that is off is not read for the bell.
  const areas = areasOf(user);
  // The day's interviews, for the prep rows; the bell is on every page, so it reads its own.
  const interviews: RoundLike[] = (
    areas.jobs ? await todaysInterviews(user, today) : []
  ).map((r) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    applicationId: r.applicationId,
    company: r.application.company,
    scheduledStart: r.scheduledStart,
    scheduledEnd: r.scheduledEnd,
    openPrep: r.prepItems.filter((p) => p.kind === 'PREP' && !p.completed)
      .length,
    meetingUrl: r.meetingUrl,
  }));
  const [jobs, roadmap, practice, weekly, reminders] = await Promise.allSettled(
    [
      areas.jobs ? jobTodaySummary(user, now) : null,
      revisionDue(user, now),
      areas.practice ? dsaSnapshot(user) : null,
      weeklyReviewOpen(user, now),
      bellNotifications(user, now, hiddenNotificationTypes(areas)),
    ],
  );
  const failed = [
    jobs.status === 'rejected' ? 'Jobs' : null,
    roadmap.status === 'rejected' ? 'Roadmap' : null,
    practice.status === 'rejected' ? 'Practice' : null,
    weekly.status === 'rejected' ? 'Weekly review' : null,
    reminders.status === 'rejected' ? 'Reminders' : null,
  ].filter((x): x is string => !!x);
  const all = attentionItems({
    now,
    zone: user.timezone,
    interviews,
    jobs:
      jobs.status === 'fulfilled' && jobs.value
        ? jobs.value.attention.map(({ app, reasons }) => ({
            app: {
              id: app.id,
              company: app.company,
              nextAction: app.nextAction,
              nextActionDate: app.nextActionDate,
            },
            reasons,
          }))
        : [],
    roadmap:
      roadmap.status === 'fulfilled'
        ? roadmap.value.map((i) => ({ ...i, cards: i._count.revisionCards }))
        : [],
    practice:
      practice.status === 'fulfilled' && practice.value
        ? revisionQueue(practice.value.problems, today)
            // A ladder step whose day has passed is missed, not due (WI-154), even when the
            // snapshot was read before midnight.
            .filter(
              (p) =>
                !p.revisionStartedOn || ladderState(p, today).state === 'due',
            )
            .map((p) => ({
              id: p.id,
              title: p.title,
              confidence: p.confidence,
              nextRevisionAt: p.nextRevisionAt,
              step: p.revisionStartedOn
                ? Math.min(3, p.revisionOutcomes.length + 1)
                : null,
              line: ladderLine(ladderState(p, today), (d) =>
                formatInTimeZone(new Date(`${d}T12:00:00Z`), 'UTC', 'd MMM'),
              ),
            }))
        : [],
    // Notifications have their own list; a to-do is never a reminder's row.
    notifications: [],
    weeklyDue: weekly.status === 'fulfilled' && weekly.value,
    areas,
  });
  const view = bellView({
    notes: reminders.status === 'fulfilled' ? reminders.value : [],
    todos: all,
    cleared: readCleared((await cookies()).get(BELL_COOKIE)?.value),
  });
  const count = view.count;
  return (
    <>
      <PanelButton
        panel="attention"
        {...buttonProps(
          { variant: 'secondary', size: 'small' },
          'relative phone:min-w-10 phone:flex-none phone:px-0',
        )}
        aria-label={
          count ? `Notifications: ${count} new` : 'Notifications: nothing new'
        }
      >
        <Bell size={17} aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-pill bg-primary px-1 text-[0.68rem] font-bold leading-none text-surface"
          >
            {count}
          </span>
        )}
      </PanelButton>
      <SidePanel id="attention" title="Notifications">
        <FeedbackOutlet channel="attention" className="mb-2" />
        {failed.map((name) => (
          <p
            className={FORM_MESSAGE}
            data-ui="form-message"
            role="status"
            key={name}
          >
            {name} couldn’t load. Retry by reloading.
          </p>
        ))}
        <BellLists
          notes={view.notes.map((n) => ({
            id: n.id,
            title: n.title,
            body: n.body === n.title ? '' : n.body,
            when: bellWhen(n.scheduledFor, now, user.timezone),
            unread: !n.readAt,
          }))}
          unread={view.unread}
          todos={view.todos}
        />
      </SidePanel>
    </>
  );
}
/** The bell's own room while its list loads. */
export function AttentionSkeleton() {
  return (
    <span
      {...buttonProps(
        { variant: 'secondary', size: 'small' },
        'phone:min-w-10 phone:flex-none phone:px-0',
      )}
      aria-hidden="true"
    >
      <Bell size={17} />
    </span>
  );
}
