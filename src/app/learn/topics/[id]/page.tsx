import Link from 'next/link';
import { notFound } from 'next/navigation';
import { owner } from '@/server/db';
import { dayKey } from '@/lib/time';
import { ResourceLink } from '@/components/resource-link';
import { Disclosure } from '@/components/disclosure';
import { InterviewMentions } from '@/features/jobs/summary';
import {
  ActivityForm,
  LearningTopicForm,
  ReviewForm,
  LearningResourceForm,
} from '@/features/learning/forms';
import {
  dimensions,
  scoreNames,
  statusLabel,
  calendarDate,
} from '@/features/learning/domain';
import { ArrowLeft } from 'lucide-react';
import { topicPage, topicSiblings } from '@/features/learning/page-data';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD,
  EYEBROW,
  LEARNING_HISTORY,
  LEARNING_NOTES,
  MUTED,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
export const metadata = { title: 'Learn' };
export default async function Topic({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await owner(),
    { id } = await params,
    topic = await topicPage(user, id);
  if (!topic) notFound();
  const siblings = await topicSiblings(user, topic.subjectId);
  return (
    <>
      <Link
        prefetch={false}
        {...linkProps()}
        href={`/learn/subjects/${topic.subjectId}`}
      >
        <ArrowLeft size={14} aria-hidden="true" /> {topic.subject.name}
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>{statusLabel(topic.status)}</p>
      <h1>{topic.title}</h1>
      {topic.description && <p className={MUTED}>{topic.description}</p>}
      {topic.parent && (
        <p className={MUTED}>
          Part of{' '}
          <Link
            prefetch={false}
            {...linkProps()}
            href={`/learn/topics/${topic.parent.id}`}
          >
            {topic.parent.title}
          </Link>
        </p>
      )}
      <section className={ui(CARD, 'mt-7')} aria-labelledby="mastery-heading">
        <h2 id="mastery-heading">Mastery</h2>
        <dl className="mx-0 my-4 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-4">
          {dimensions.map((d) => (
            <div key={d}>
              <dt className="text-meta capitalize">
                {d[0].toUpperCase() + d.slice(1)}
              </dt>
              <dd className="mx-0 my-[0.35rem] font-semibold">
                {scoreNames[topic[d]]}
              </dd>
            </div>
          ))}
        </dl>
        <p className={MUTED}>
          Next review:{' '}
          {topic.nextReviewDate
            ? calendarDate(topic.nextReviewDate)
            : 'Not scheduled'}
          {topic.reviewManual ? ' (set by hand)' : ''} · Last studied:{' '}
          {topic.lastReviewedAt
            ? dayKey(topic.lastReviewedAt, user.timezone)
            : 'never'}
        </p>
        <Disclosure variant="link" label="Change review date" className="mt-3">
          <ReviewForm topic={topic} />
        </Disclosure>
      </section>
      <section className={CARD} aria-labelledby="activity-heading">
        <h2 id="activity-heading">Record activity</h2>
        <ActivityForm topicId={id} />
      </section>
      <section className={CARD} aria-labelledby="notes-heading">
        <h2 id="notes-heading">Notes and resources</h2>
        <p className={LEARNING_NOTES}>{topic.notes || 'No notes yet.'}</p>
        {topic.resources.map((r) => (
          <p key={r.id}>
            <ResourceLink url={r.url}>{r.title}</ResourceLink>
            {r.notes && <span className={MUTED}> — {r.notes}</span>}
          </p>
        ))}
        <Disclosure variant="link" label="Add resource" className="mt-4">
          <LearningResourceForm topicId={id} />
        </Disclosure>
      </section>
      <InterviewMentions userId={user.id} learningTopicId={topic.id} />
      {topic.activities.length > 0 && (
        <section className={CARD} aria-labelledby="history-heading">
          <h2 id="history-heading">History</h2>
          {topic.activities.map((a) => (
            <article className={LEARNING_HISTORY} key={a.id}>
              <h3>
                {dayKey(a.performedAt, user.timezone)} ·{' '}
                {statusLabel(a.activityType)}
              </h3>
              <p className={MUTED}>
                {dimensions
                  .filter((d) => a[d] !== null)
                  .map((d) => `${d}: ${scoreNames[a[d]!]}`)
                  .join(' · ') || 'No assessment changes'}
              </p>
              <p className={MUTED}>
                {statusLabel(a.statusBefore)} to {statusLabel(a.statusAfter)}
                {a.durationMinutes ? ` · ${a.durationMinutes} min` : ''}
                {a.actualSessionId ? ' · Linked to a recorded session' : ''}
              </p>
              {a.notes && <p className={LEARNING_NOTES}>{a.notes}</p>}
            </article>
          ))}
        </section>
      )}
      <Disclosure label="Edit topic">
        <section className={CARD}>
          <LearningTopicForm
            topic={topic}
            subjectId={topic.subjectId}
            topics={siblings}
          />
        </section>
      </Disclosure>
    </>
  );
}
