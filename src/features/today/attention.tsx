import { Bell } from 'lucide-react';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { dsaSnapshot } from '@/features/dsa/service';
import { formatInTimeZone } from 'date-fns-tz';
import { ladderLine, ladderState, revisionQueue } from '@/features/dsa/domain';
import { jobTodaySummary } from '@/features/jobs/service';
import { revisionDue } from '@/features/roadmap/service';
import { weeklyReviewOpen } from '@/features/review/service';
import type { ScheduleUser } from '@/server/lock';
import { dayKey } from '@/lib/time';
import { attentionItems, type RoundLike } from './domain';
import { AttentionPages } from './attention-rows';
import { PanelButton, SidePanel } from './panels';
import { attentionReminders } from './reads';

/**
 * What needs attention, behind a bell in Today's header (WI-152; the owner asked what the card
 * on the page was for). The list is the same one, from the memoized snapshots: each source
 * loads independently and a failed one is named. The number on the bell counts only what can
 * be acted on: a reminder that only informs (and several of them read as one line) is in the
 * list and not in the count, and "Rumi noticed" lines are no longer shown. Rendered behind its
 * own Suspense and error boundary, so the header never waits for it.
 */
export async function AttentionBell({
  user,
  now,
  interviews,
  blocks,
}: {
  user: ScheduleUser;
  now: Date;
  interviews: RoundLike[];
  blocks: {
    id: string;
    title: string;
    plannedStart: Date;
    plannedEnd: Date;
    interviewRoundId: string | null;
  }[];
}) {
  const [jobs, roadmap, practice, weekly, reminders] = await Promise.allSettled(
    [
      jobTodaySummary(user, now),
      revisionDue(user, now),
      dsaSnapshot(user),
      weeklyReviewOpen(user, now),
      attentionReminders(user, now),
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
      practice.status === 'fulfilled'
        ? revisionQueue(
            practice.value.problems,
            dayKey(now, user.timezone),
          ).map((p) => ({
            id: p.id,
            title: p.title,
            confidence: p.confidence,
            nextRevisionAt: p.nextRevisionAt,
            step: p.revisionStartedOn
              ? Math.min(3, p.revisionOutcomes.length + 1)
              : null,
            line: ladderLine(ladderState(p, dayKey(now, user.timezone)), (d) =>
              formatInTimeZone(new Date(`${d}T12:00:00Z`), 'UTC', 'MMM d'),
            ),
          }))
        : [],
    notifications: reminders.status === 'fulfilled' ? reminders.value : [],
    weeklyDue: weekly.status === 'fulfilled' && weekly.value,
    blocks,
  });
  // WI-150: several plain reminders read as one line that clears them together.
  const plain = all.filter((i) => i.source === 'notification');
  const items =
    plain.length > 1
      ? [
          ...all.filter((i) => i.source !== 'notification'),
          {
            ...plain[0],
            id: 'fold:reminders',
            title: `${plain.length} reminders`,
            context: `Latest: ${plain[0].title}`,
            href: null,
            notificationIds: plain.flatMap((i) => i.notificationIds),
          },
        ]
      : all;
  // Only what can be acted on is counted: a plain reminder informs and is read, not done.
  const actionable = items.filter((i) => i.source !== 'notification').length;
  return (
    <>
      <PanelButton
        panel="attention"
        className="button secondary small relative phone:min-w-10 phone:flex-none phone:px-0"
        aria-label={
          actionable
            ? `Needs attention: ${actionable}`
            : items.length
              ? 'Reminders'
              : 'Nothing needs attention'
        }
      >
        <Bell size={17} aria-hidden="true" />
        {actionable > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-pill bg-primary px-1 text-[0.68rem] font-bold leading-none text-surface"
          >
            {actionable}
          </span>
        )}
      </PanelButton>
      <SidePanel
        id="attention"
        title={
          actionable ? `Needs attention · ${actionable}` : 'Needs attention'
        }
      >
        <FeedbackOutlet channel="attention" className="mb-2" />
        {failed.map((name) => (
          <p className="form-message" role="status" key={name}>
            {name} couldn’t load. Retry by reloading.
          </p>
        ))}
        {!items.length && !failed.length ? (
          <p className="attention-empty">Nothing needs your attention.</p>
        ) : (
          <AttentionPages items={items} />
        )}
      </SidePanel>
    </>
  );
}
/** The bell's own room while its list loads. */
export function AttentionSkeleton() {
  return (
    <span
      className="button secondary small phone:min-w-10 phone:flex-none phone:px-0"
      aria-hidden="true"
    >
      <Bell size={17} />
    </span>
  );
}
