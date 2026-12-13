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
import {
  datesWords,
  reportBubbles,
  timeWords,
  type BubbleTone,
} from '@/features/sprint/domain';
import { DeleteSprint } from '@/features/sprint/delete-form';

export const metadata = { title: 'Sprint' };

/**
 * Each fact its own soft colour (the owner's ask of 2026-12-12): a `--bubble-*` hue from the
 * tokens, mixed into the surface for the fill, so it is gentle in both themes. How well a fact
 * went is its size, its ring and a glow, never its colour.
 */
const TONE: Record<
  BubbleTone,
  { size: string; ring: string; mix: string; glow: string }
> = {
  gold: {
    size: 'size-[116px] phone:size-[94px]',
    ring: 'p-[5px]',
    mix: '40%',
    glow: '[box-shadow:0_0_0_6px_color-mix(in_srgb,var(--hue)_18%,transparent),var(--shadow-md)]',
  },
  strong: {
    size: 'size-[104px] phone:size-[86px]',
    ring: 'p-1',
    mix: '32%',
    glow: '[box-shadow:var(--shadow-md)]',
  },
  good: {
    size: 'size-[94px] phone:size-[80px]',
    ring: 'p-[3px]',
    mix: '26%',
    glow: '[box-shadow:var(--shadow-sm)]',
  },
  soft: {
    size: 'size-[86px] phone:size-[74px]',
    ring: 'p-[2px]',
    mix: '20%',
    glow: '[box-shadow:var(--shadow-sm)]',
  },
};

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
          // Each fact as a bubble (the owner's ask of 2026-12-12): coloured by how well it went,
          // larger when it went best, set in a zigzag, floating at its own pace with a turning
          // ring. Under reduced motion they stand still.
          <dl className="m-0 flex flex-wrap items-start justify-center gap-x-5 gap-y-2 pb-2 phone:gap-x-2">
            {bubbles.map((f, i) => {
              const t = TONE[f.tone];

              return (
                <div
                  key={f.label}
                  className={cn(
                    'flex w-32 flex-col-reverse items-center gap-2 text-center even:mt-7 phone:w-[30%] phone:even:mt-5',
                    'motion-safe:animate-[bubble-float_var(--float)_ease-in-out_infinite]',
                  )}
                  style={
                    {
                      '--float': `${4.2 + (i % 3) * 0.9}s`,
                      animationDelay: `${-i * 0.7}s`,
                    } as React.CSSProperties
                  }
                >
                  <dt className="text-row-2 leading-snug text-ink-2 phone:text-[12.5px]">
                    {f.label}
                  </dt>
                  <dd
                    className={cn(
                      'relative m-0 grid place-items-center rounded-full',
                      t.size,
                      t.ring,
                      t.glow,
                    )}
                    style={
                      {
                        '--hue': `var(--bubble-${f.key})`,
                      } as React.CSSProperties
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[conic-gradient(var(--hue),color-mix(in_srgb,var(--hue)_25%,transparent)_40%,var(--hue)_70%,color-mix(in_srgb,var(--hue)_25%,transparent)_90%,var(--hue))] motion-safe:animate-[silsila-spin_9s_linear_infinite]"
                    />
                    <span
                      className={cn(
                        'relative grid size-full place-items-center rounded-full px-2 font-semibold whitespace-nowrap text-ink tabular-nums',
                        f.value.length > 7
                          ? 'text-row phone:text-[13px]'
                          : f.value.length > 4
                            ? 'text-card-title phone:text-[15px]'
                            : 'text-card-title',
                      )}
                      style={{
                        background: `color-mix(in srgb, var(--hue) ${t.mix}, var(--surface))`,
                      }}
                    >
                      {f.value}
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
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
