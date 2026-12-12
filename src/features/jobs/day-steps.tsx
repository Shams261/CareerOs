import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { Briefcase } from 'lucide-react';
import { followUpVersion, type DayJobStep } from './domain';
import { NextActionBox } from './next-action';
import { linkProps } from '@/components/ui/button-class';
import { shortDate } from '@/lib/time';
import { plural } from '@/lib/copy';

/**
 * The day's job steps on Home and Goal (WI-161, the owner's decision 4): an application's own
 * step due that day, an offer's answer on its day, and today the late ones, each with Done.
 * They are the application's next step, shown where the day is planned: not a goal, not in the
 * week's seven, not counted for the streak. Done's answer shows in the page's `job-steps`
 * outlet, which stays when the last step leaves the list.
 */
export function JobSteps({
  steps,
  className,
}: {
  steps: DayJobStep[];
  className?: string;
}) {
  if (!steps.length) return null;
  return (
    <div className={className}>
      <ol className="m-0 flex list-none flex-col p-0" aria-label="Job steps">
        {steps.map((s) => (
          <li
            key={s.app.id}
            className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-divider py-3 first:border-t-0"
          >
            <Briefcase size={16} aria-hidden="true" className="text-meta" />
            <div className="min-w-0">
              {/* The scale's row title (WI-168, UX-4): 15px, as every row's. */}
              <p className="m-0 text-row font-semibold [overflow-wrap:anywhere]">
                <Link
                  {...linkProps('text-row text-ink')}
                  href={`/jobs/${s.app.id}`}
                  prefetch={false}
                >
                  {s.title}
                </Link>
              </p>
              {/* The company first, as on Jobs' cards; late and the offer as tags. */}
              <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-row-2 text-meta">
                <span className="font-semibold text-ink-2">
                  {s.app.company}
                </span>
                {s.offer && <span>Offer · answer by {shortDate(s.date)}</span>}
                {s.late > 0 && (
                  <span className="rounded-pill bg-danger-soft px-2 py-px text-pill font-semibold text-danger">
                    {plural(s.late, 'day')} late
                  </span>
                )}
              </p>
            </div>
            <NextActionBox
              id={s.app.id}
              requestId={randomUUID()}
              version={followUpVersion(s.app)}
              title={s.title}
              broadcast="job-steps"
              small
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
