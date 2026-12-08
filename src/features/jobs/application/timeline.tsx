import Link from 'next/link';
import { dayKey, shortDate } from '@/lib/time';
import { Disclosure } from '@/components/disclosure';
import { NoteForm } from '@/features/jobs/forms';
import { activityLine, activityNote } from '@/features/jobs/domain';
import type { ApplicationView } from '../page-data';
import { LIST_HEADING } from '../classes';
import { linkProps } from '@/components/ui/button-class';
import { STATUS_LINE } from '@/components/ui/classes';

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
    <section aria-labelledby="timeline-heading" className="mb-8">
      <h2 id="timeline-heading" className={LIST_HEADING}>
        Timeline
      </h2>
      {/* The day in a narrow column, what happened beside it (the owner's review). */}
      <ol className="m-0 list-none p-0">
        {shown.map((a) => (
          <li
            className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-t border-t-divider py-2 first:border-t-0"
            key={a.id}
          >
            <span className="pt-px text-[13px] text-meta tabular-nums">
              {shortDate(dayKey(a.occurredAt, zone))}
            </span>
            <span className="min-w-0 text-[14.5px] text-ink [overflow-wrap:anywhere]">
              {activityLine(a, zone)}
              {a.note &&
                !['INTERVIEW_RESULT', 'INTERVIEW_SCHEDULED'].includes(
                  a.type,
                ) && (
                  <span className="mt-0.5 block text-[13.5px] text-meta">
                    {activityNote(a.type, a.note)}
                  </span>
                )}
            </span>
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
