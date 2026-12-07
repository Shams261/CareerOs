import { RumiPose } from '@/features/agent/pose';
import { hhmm } from '@/lib/time';
import {
  blockResolution,
  blockTitle,
  resolutionText,
} from '@/features/schedule/row';
import { formatMinutes } from '../domain';
import { weekOver } from '@/features/week/domain';
import { PriorityList, ReviewForm } from '../forms';
import { kindName, weekday } from '../labels';
import type { ReviewView } from '../page-data';
import {
  KINDS,
  KINDS_ROW,
  PATTERNS,
  RAIL_HEADING,
  RAIL_LINE,
  WORKSPACE,
} from './parts';
import {
  CARD,
  CORNER_POSE_CARD,
  MUTED,
  PLAIN_LIST,
  RAIL_ITEM,
  RAIL_MAIN,
  TODAY_RAIL,
  TODAY_WORKSPACE_RAIL,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** Step 2, Reflect: the prompts, with the week's facts in a rail (WI-097). */
export function ReflectStep({ v }: { v: ReviewView }) {
  const { now, zone, today, monday, w, s, habitLine, summary } = v;
  return (
    // The prompts in one column; the week's facts stay in view in a rail (WI-097).
    <div className={ui(TODAY_WORKSPACE_RAIL, WORKSPACE)}>
      <div className={RAIL_MAIN}>
        <section className={CARD} aria-labelledby="reflect-heading">
          <h2 id="reflect-heading">
            Reflection <span className={MUTED}>· all five are optional</span>
          </h2>
          <ReviewForm key={monday} weekStart={monday} review={w.review} />
        </section>
      </div>
      <aside className={TODAY_RAIL} aria-label="The week beside the reflection">
        <section
          className={ui(CARD, CORNER_POSE_CARD)}
          aria-labelledby="facts-heading"
        >
          <RumiPose
            pose="writing"
            size={64}
            className="absolute top-3 right-3"
          />
          <h2 id="facts-heading" className={RAIL_HEADING}>
            The week in short
          </h2>
          <p className={ui(MUTED, RAIL_LINE)}>{summary.line}</p>
          {s.rows.length > 0 && (
            <ul className={ui(PLAIN_LIST, KINDS, 'mt-1')}>
              {s.rows.map((r) => (
                <li key={r.label} className={KINDS_ROW}>
                  <span>{kindName(r.label)}</span>
                  <span className={MUTED}>
                    {formatMinutes(r.actual)} of {formatMinutes(r.planned)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {summary.open.length > 0 && (
            <ul className={ui(PLAIN_LIST, 'look:m-0 mt-2.5')}>
              {summary.open.map(({ day, item: b }) => (
                <li key={b.id} className={ui(RAIL_ITEM, 'text-[14px]')}>
                  <strong>{resolutionText[blockResolution(b, now)]}</strong>
                  <span className={MUTED}>
                    {' '}
                    · {blockTitle(b, null)}, {weekday(day)}{' '}
                    {hhmm(b.plannedStart, zone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {habitLine && <p className={PATTERNS}>{habitLine}</p>}
        </section>
        {w.commitments.length > 0 && (
          <section className={CARD} aria-labelledby="commit-heading">
            <h2 id="commit-heading" className={RAIL_HEADING}>
              What you set out to do
            </h2>
            <PriorityList
              priorities={w.commitments}
              editable={false}
              at={{ over: weekOver(monday, today), today, zone }}
            />
          </section>
        )}
      </aside>
    </div>
  );
}
