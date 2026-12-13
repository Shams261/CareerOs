import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';
import { CARD_TITLE } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import type { ScheduleUser } from '@/server/lock';
import { PANEL } from '@/features/progress/close-card';
import { sprintsFor } from './page-data';
import { stretchLine } from './domain';

/** Progress → Sprints (WI-169): the sprints kept at Start fresh, newest first. */
export async function SprintsSection({
  user,
  deleted = false,
}: {
  user: ScheduleUser;
  /** Arrived from Delete sprint: the page says it was deleted, even with none left. */
  deleted?: boolean;
}) {
  const sprints = await sprintsFor(user);
  const said = deleted && (
    <p
      id={sprints.length ? undefined : 'sprints'}
      role="status"
      className="m-0 mb-4 text-row-2 text-ink-2"
    >
      Sprint deleted.
    </p>
  );
  if (!sprints.length) return said || null;
  return (
    <section
      id="sprints"
      className={cn(PANEL, 'scroll-mt-20')}
      aria-labelledby="sprints-h"
    >
      {said}
      <h2 id="sprints-h" className={cn('m-0', CARD_TITLE)}>
        Sprints
      </h2>
      <ul className="m-0 mt-1 list-none p-0">
        {sprints.map((s) => (
          <li
            key={s.id}
            className="border-t border-divider py-2 first:border-t-0"
          >
            <Link
              {...linkProps(
                'inline-flex min-h-11 items-center gap-1 font-semibold',
              )}
              href={`/sprints/${s.id}`}
              prefetch={false}
            >
              {s.name}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <p className="m-0 text-row-2 text-ink-2 tabular-nums">
              {stretchLine(s.report)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
