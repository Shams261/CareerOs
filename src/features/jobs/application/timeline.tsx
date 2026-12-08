import Link from 'next/link';
import { dayKey, shortDate } from '@/lib/time';
import { Disclosure } from '@/components/disclosure';
import { NoteForm } from '@/features/jobs/forms';
import { activityLine, activityNote } from '@/features/jobs/domain';
import type { ApplicationView } from '../page-data';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD_FLAT,
  DSA_ITEM,
  LEARNING_NOTES,
  MUTED,
  PLAIN_LIST,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';

/** The newest entries the timeline shows until the owner asks for all (WI-160, UX-14). */
const TIMELINE_SHOWN = 5;

/** The application's history and Add a note. */
export function Timeline({ v }: { v: ApplicationView }) {
  const { app, zone, hasCreated, olderActivity, allActivity } = v;
  const shown = allActivity
    ? app.activities
    : app.activities.slice(0, TIMELINE_SHOWN);
  const more =
    !allActivity && (olderActivity || app.activities.length > shown.length);
  return (
    <section className={CARD_FLAT} aria-labelledby="timeline-heading">
      <h2 id="timeline-heading">Timeline</h2>
      <ol className={PLAIN_LIST} data-ui="plain-list">
        {shown.map((a) => (
          <li className={DSA_ITEM} data-ui="dsa-item" key={a.id}>
            <strong>{shortDate(dayKey(a.occurredAt, zone))}</strong> —{' '}
            {activityLine(a, zone)}
            {a.note &&
              !['INTERVIEW_RESULT', 'INTERVIEW_SCHEDULED'].includes(a.type) && (
                <p className={ui(MUTED, LEARNING_NOTES)}>
                  {activityNote(a.type, a.note)}
                </p>
              )}
          </li>
        ))}
      </ol>
      {more && (
        <Link
          {...linkProps()}
          href={`/jobs/${app.id}?timeline=all#timeline-heading`}
          prefetch={false}
        >
          Show all
        </Link>
      )}
      {allActivity && app.activities.length > TIMELINE_SHOWN && (
        <Link
          {...linkProps()}
          href={`/jobs/${app.id}#timeline-heading`}
          prefetch={false}
        >
          Show the last {TIMELINE_SHOWN}
        </Link>
      )}
      {!hasCreated && !more && (
        <p className={STATUS_LINE}>
          <span>Earlier events were not recorded.</span>
        </p>
      )}
      <Disclosure
        variant="link"
        label="Add a note"
        className="mt-3"
        draft={`job-note:${app.id}`}
      >
        <NoteForm id={app.id} />
      </Disclosure>
    </section>
  );
}
