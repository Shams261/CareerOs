import Link from 'next/link';
import { BrandMark } from '@/components/brand';
import { owner } from '@/server/db';
import { dayKey } from '@/lib/time';
import { learningSnapshot } from '@/features/learning/service';
import { dueState, reviewQueue, statusLabel } from '@/features/learning/domain';
import { SubjectForm } from '@/features/learning/forms';
import { TopicList } from '@/features/learning/components';
import { Disclosure } from '@/components/disclosure';
import { ArrowRight } from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD,
  CARD_FLAT,
  DSA_ITEM,
  EYEBROW,
  FORM_GRID,
  LEARNING_NOTES,
  MUTED,
  PAGE_HEAD,
  PAGE_HEAD_BUTTONS,
  SECTION_HEAD,
  SETUP_CARD,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
export const metadata = { title: 'Learn' };
export default async function Learn() {
  const user = await owner(),
    now = new Date(),
    day = dayKey(now, user.timezone),
    data = await learningSnapshot(user, now),
    queue = reviewQueue(data.topics, day),
    current = data.subjects.find((s) => s.id === data.currentSubjectId),
    active = data.subjects.filter((s) => s.status === 'ACTIVE'),
    overdue = queue.filter((t) => dueState(t, day) === 'overdue').length,
    weekly = data.weekly,
    weekHasData =
      weekly.studied || weekly.reviewed || weekly.ready || weekly.minutes;
  return (
    <>
      <p className={EYEBROW}>Technical learning</p>
      <div className={ui(PAGE_HEAD, PAGE_HEAD_BUTTONS)} data-ui="page-head">
        <h1>Learning</h1>
        {data.subjects.length > 0 && (
          <Disclosure label="Add subject" variant="primary">
            <SubjectForm currentId={data.currentSubjectId} goals={data.goals} />
          </Disclosure>
        )}
      </div>
      {!data.subjects.length ? (
        <section className={SETUP_CARD} aria-labelledby="setup-heading">
          <BrandMark className="mb-3.5 h-6 w-12 text-border-strong" />
          <p className={EYEBROW}>Start here</p>
          <h2 id="setup-heading">Learning is organised by subject.</h2>
          <p>
            Add the subject you are focusing on now. Topics, notes and reviews
            live under it.
          </p>
          <SubjectForm currentId={null} goals={data.goals} compact />
        </section>
      ) : (
        <>
          <section className={ui(CARD, 'border-t-[3px] border-t-primary')}>
            <div className={FORM_GRID} data-ui="form-grid">
              <div>
                <p className={EYEBROW}>Current focus</p>
                <h2 className="mt-3">
                  {current ? (
                    <Link
                      prefetch={false}
                      {...linkProps()}
                      href={`/learn/subjects/${current.id}`}
                    >
                      {current.name}
                    </Link>
                  ) : (
                    'No current focus'
                  )}
                </h2>
                <p className={MUTED}>
                  {current
                    ? `${data.topics.filter((t) => t.subjectId === current.id).length} topics`
                    : 'Choose a subject below and mark it as the current focus.'}
                </p>
              </div>
              <div>
                <p className={EYEBROW}>This week</p>
                <h2 className="mt-3">
                  {weekHasData
                    ? `${weekly.studied} studied · ${weekly.reviewed} reviewed`
                    : 'Nothing recorded yet'}
                </h2>
                <p className={MUTED}>
                  {weekHasData
                    ? `${weekly.ready} became interview ready · ${weekly.minutes} min recorded`
                    : `${queue.length} review${queue.length === 1 ? '' : 's'} due`}
                  {overdue ? ` · ${overdue} overdue` : ''}
                </p>
              </div>
            </div>
          </section>
          <section
            className={CARD}
            id="review-queue"
            aria-labelledby="queue-heading"
          >
            <h2 id="queue-heading">Due for review</h2>
            {!queue.length && <p className={MUTED}>Nothing due.</p>}
            {(['overdue', 'today', 'upcoming'] as const)
              .filter((group) => queue.some((t) => dueState(t, day) === group))
              .map((group) => (
                <div key={group}>
                  <h3 className="mt-4">
                    {group === 'today'
                      ? 'Due today'
                      : group === 'overdue'
                        ? 'Overdue'
                        : 'Upcoming'}
                  </h3>
                  <TopicList
                    topics={queue.filter((t) => dueState(t, day) === group)}
                    day={day}
                  />
                </div>
              ))}
          </section>
          <section className={CARD} aria-labelledby="next-heading">
            <h2 id="next-heading">
              Next up{current ? ` in ${current.name}` : ''}
            </h2>
            {current?.status === 'ACTIVE' &&
            data.topics.some(
              (t) => t.subjectId === current.id && t.status === 'NOT_STARTED',
            ) ? (
              <TopicList
                topics={data.topics
                  .filter(
                    (t) =>
                      t.subjectId === current.id && t.status === 'NOT_STARTED',
                  )
                  .slice(0, 3)}
                day={day}
              />
            ) : (
              <p className={MUTED}>
                {current ? (
                  <>
                    No unstarted topics.{' '}
                    <Link
                      prefetch={false}
                      {...linkProps()}
                      href={`/learn/subjects/${current.id}`}
                    >
                      Add a topic <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </>
                ) : (
                  'Mark a subject as the current focus to see topics here.'
                )}
              </p>
            )}
          </section>
          <section className={CARD_FLAT} aria-labelledby="subjects-heading">
            <div className={SECTION_HEAD} data-ui="section-head">
              <h2 id="subjects-heading">Subjects</h2>
            </div>
            {active.map((s) => {
              const ts = data.topics.filter((t) => t.subjectId === s.id);
              return (
                <div className={DSA_ITEM} data-ui="dsa-item" key={s.id}>
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={`/learn/subjects/${s.id}`}
                  >
                    {s.name}
                    {s.id === current?.id ? ' · Current focus' : ''}
                  </Link>
                  <p className={MUTED}>
                    {ts.length} topics ·{' '}
                    {ts.filter((t) => t.status === 'INTERVIEW_READY').length}{' '}
                    interview ready ·{' '}
                    {ts.filter((t) => t.status === 'NEEDS_REVISION').length}{' '}
                    need review ·{' '}
                    {ts.filter((t) => t.status === 'LEARNING').length} learning
                  </p>
                </div>
              );
            })}
            {!active.length && <p className={MUTED}>No active subjects.</p>}
            {data.subjects.length > active.length && (
              <Disclosure
                variant="link"
                label="Other subjects"
                className="mt-4"
              >
                {data.subjects
                  .filter((s) => s.status !== 'ACTIVE')
                  .map((s) => (
                    <p key={s.id}>
                      <Link
                        prefetch={false}
                        {...linkProps()}
                        href={`/learn/subjects/${s.id}`}
                      >
                        {s.name}
                      </Link>{' '}
                      <span className={MUTED}>· {statusLabel(s.status)}</span>
                    </p>
                  ))}
              </Disclosure>
            )}
          </section>
          {data.recent.length > 0 && (
            <section className={CARD_FLAT} aria-labelledby="recent-heading">
              <h2 id="recent-heading">Recent activity</h2>
              {data.recent.map((a) => (
                <div className={DSA_ITEM} data-ui="dsa-item" key={a.id}>
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={`/learn/topics/${a.topicId}`}
                  >
                    {a.topic.subject.name} — {a.topic.title}
                  </Link>
                  <p className={MUTED}>
                    {statusLabel(a.activityType)} ·{' '}
                    {dayKey(a.performedAt, user.timezone)} ·{' '}
                    {statusLabel(a.statusAfter)}
                  </p>
                  {a.notes && <p className={LEARNING_NOTES}>{a.notes}</p>}
                </div>
              ))}
            </section>
          )}
          <p className={ui(STATUS_LINE, 'mb-5')}>
            <Link
              prefetch={false}
              {...linkProps()}
              href="/settings#notifications-heading"
            >
              Reminder settings
            </Link>
          </p>
        </>
      )}
    </>
  );
}
