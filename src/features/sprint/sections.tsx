import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';
import { CARD_TITLE } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import type { ScheduleUser } from '@/server/lock';
import { PANEL } from '@/features/progress/close-card';
import type { AreaFlags } from '@/features/areas/domain';
import { plural } from '@/lib/copy';
import { shortDate } from '@/lib/time';
import { sprintSoFar, sprintsFor } from './page-data';
import { reportBubbles, stretchLine } from './domain';
import { SprintBubbles } from './bubbles';

/**
 * Progress → This sprint so far (WI-171, the owner's ask of 2026-12-13: the bubbles were seen
 * only on a kept sprint's page, so rarely): the stretch since the last Start fresh as live
 * bubbles, the same facts and colours a kept sprint freezes. In the place of the season's line,
 * whose days and sessions it says again; Look back is one link under it.
 */
export async function SprintSoFarSection({
  user,
  now,
}: {
  user: ScheduleUser &
    AreaFlags & {
      sprintStartedOn: Date | null;
      sprintDays: number | null;
      freshOn: Date | null;
    };
  now: Date;
}) {
  const v = await sprintSoFar(user, now);
  const r = v.report;
  return (
    <section className={PANEL} aria-labelledby="sprint-now-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="sprint-now-h" className={cn('m-0', CARD_TITLE)}>
          This sprint so far
        </h2>
        <p className="m-0 text-row-2 text-ink-2 tabular-nums">
          Since {shortDate(r.startedOn)}
          {r.startedOn.slice(0, 4) !== r.endedOn.slice(0, 4)
            ? ` ${r.startedOn.slice(0, 4)}`
            : ''}{' '}
          ·{' '}
          {v.status
            ? `day ${v.status.day} of ${v.status.of}`
            : plural(r.days, 'day')}
        </p>
      </div>
      {v.bubbles.length ? (
        <SprintBubbles bubbles={v.bubbles} className="mt-4" />
      ) : (
        <p className="m-0 mt-2 text-ink-2">
          Nothing recorded yet. A goal done or time recorded shows here.
        </p>
      )}
      <Link
        {...linkProps('mt-1 inline-flex min-h-11 items-center gap-1')}
        href="/review/look-back"
        prefetch={false}
      >
        Look back <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}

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
            <MiniBubbles report={s.report} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A kept sprint's first four facts as small bubbles in its row (WI-170, the owner's ask): each
 * in its own `--bubble-*` colour, as on the sprint's page, so the bubbles are seen from
 * Progress and lead to the page that has them all.
 */
function MiniBubbles({
  report,
}: {
  report: Parameters<typeof reportBubbles>[0];
}) {
  const bubbles = reportBubbles(report).slice(0, 4);
  if (!bubbles.length) return null;
  return (
    <ul className="m-0 mt-2 mb-1 flex list-none flex-wrap gap-3 p-0">
      {bubbles.map((b, i) => (
        <li
          key={b.key}
          className="flex w-[72px] flex-col items-center gap-1 text-center even:mt-2 motion-safe:animate-[bubble-float_var(--float)_ease-in-out_infinite]"
          style={
            {
              '--float': `${4.2 + (i % 3) * 0.9}s`,
              animationDelay: `${-i * 0.7}s`,
              '--hue': `var(--bubble-${b.key})`,
            } as React.CSSProperties
          }
        >
          <span
            className={cn(
              'grid size-14 place-items-center rounded-full border-2 border-[var(--hue)] px-1 leading-tight font-semibold text-ink tabular-nums [box-shadow:var(--shadow-sm)]',
              mini(b, report).length > 6 ? 'text-[11px]' : 'text-[12.5px]',
            )}
            style={{
              background: 'color-mix(in srgb, var(--hue) 30%, var(--surface))',
            }}
          >
            {mini(b, report)}
          </span>
          <span className="text-[11.5px] leading-tight text-ink-2">
            {b.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A bubble's value for the small circle: hours rounded (the page has the minutes). */
function mini(
  b: { key: string; value: string },
  r: Parameters<typeof reportBubbles>[0],
) {
  return b.key === 'time' && r.minutes >= 60
    ? `${Math.round(r.minutes / 60)} h`
    : b.value;
}
