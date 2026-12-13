import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { CARD_TITLE } from '@/components/ui/classes';
import { PANEL } from '@/features/progress/close-card';
import { sprintPage } from '@/features/sprint/page-data';
import { datesWords, reportBubbles, timeWords } from '@/features/sprint/domain';
import { DeleteSprint } from '@/features/sprint/delete-form';
import { SprintBubbles } from '@/features/sprint/bubbles';

export const metadata = { title: 'Sprint' };

/**
 * A kept sprint (WI-169, ADR-044): its frozen summary, the goals it finished, the owner's note,
 * and the report and the data to download. Another owner's id, or none, is a 404 (this folder
 * has no loading.tsx, so the status is real).
 */
export default async function SprintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await owner();
  const s = await sprintPage(user, (await params).id);
  const r = s.report;
  const bubbles = reportBubbles(r);
  const more = r.goals.done - r.goalsDone.length;
  return (
    <div className="pb-6 phone:pb-24">
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>{s.name}</h1>
      </header>
      <p className="m-0 mb-4 flex flex-wrap items-center gap-x-3 text-ink-2 tabular-nums">
        <Link
          {...linkProps('inline-flex min-h-11 items-center gap-1')}
          href="/progress#sprints"
          prefetch={false}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Progress
        </Link>
        <span>
          {datesWords(r)} · {plural(r.days, 'day')}
          {r.targets.length ? ` · ${r.targets.join(', ')}` : ''}
        </span>
      </p>
      {s.note && (
        <p className="m-0 mb-4 rounded-lg bg-primary-soft px-5 py-3 text-body italic text-ink">
          {s.note}
        </p>
      )}
      <section className={PANEL} aria-label="What this sprint held">
        {bubbles.length ? (
          <SprintBubbles bubbles={bubbles} />
        ) : (
          <p className="m-0 text-ink-2">Nothing was recorded in this sprint.</p>
        )}
        {r.byKind.length > 0 && (
          <>
            <h2 className={cn('m-0 mt-8', CARD_TITLE)}>Time by kind</h2>
            <ul className="m-0 mt-2 list-none p-0">
              {r.byKind.map((k) => (
                <li
                  key={k.kind}
                  className="flex justify-between border-t border-divider py-2 first:border-t-0"
                >
                  <span>{k.kind}</span>
                  <b className="tabular-nums">{timeWords(k.minutes)}</b>
                </li>
              ))}
            </ul>
          </>
        )}
        {r.goalsDone.length > 0 && (
          <>
            <h2 className={cn('m-0 mt-8', CARD_TITLE)}>Goals done</h2>
            <ul className="m-0 mt-2 list-none p-0">
              {r.goalsDone.map((g, i) => (
                <li
                  key={i}
                  className="border-t border-divider py-2 [overflow-wrap:anywhere] first:border-t-0"
                >
                  {g}
                </li>
              ))}
              {more > 0 && (
                <li className="border-t border-divider py-2 text-ink-2">
                  and {plural(more, 'more goal')}
                </li>
              )}
            </ul>
          </>
        )}
      </section>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a
          href={`/api/sprints/${s.id}/report`}
          download
          {...buttonProps({ variant: 'secondary' })}
        >
          <Download size={16} aria-hidden="true" />
          Download report
        </a>
        <a
          href={`/api/sprints/${s.id}/data`}
          download
          {...buttonProps({ variant: 'secondary' })}
        >
          <Download size={16} aria-hidden="true" />
          Download data
        </a>
        <DeleteSprint id={s.id} />
      </div>
    </div>
  );
}
