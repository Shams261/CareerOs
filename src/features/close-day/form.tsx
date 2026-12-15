import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { clockTime } from '@/lib/time';
import {
  blockResolution,
  blockTitle,
  resolutionText,
  rowMeta,
  type RowBlock,
} from '@/features/schedule/row';
import { closeDayAction } from './actions';
import {
  choicesFor,
  leftKind,
  moveLabel,
  NOTE_MAX,
  type Interval,
} from './domain';
import { linkProps } from '@/components/ui/button-class';
import { CHECK, FORM_MESSAGE, MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

type Round = {
  id: string;
  title: string;
  company: string;
  applicationId: string;
};
type Block = RowBlock & { updatedAt: Date };

// One of the form's three headed steps, and its heading with the number beside it.
const STEP = 'grid gap-2.5';
const STEP_HEAD = 'm-0 flex items-center gap-2 text-[16px]';
const STEP_N =
  'inline-grid size-[22px] place-items-center rounded-[999px] border border-border bg-surface-2 text-[12px] font-semibold';
// What happened: time, the goal's words, its state, a rule between the lines.
const HAPPENED_ROW =
  'grid grid-cols-[48px_1fr_auto] items-baseline gap-2.5 border-t border-t-divider py-2 first:[border-top:0]';
// What is left: one bordered choice a goal, its options as radios with a second line.
const CHOICE = 'm-0 grid gap-1.5 rounded-md border border-border px-3 py-2.5';
const OPTION = ui(CHECK, 'm-0 items-start gap-2.5 text-[15px]');
const RADIO =
  'mx-0 mt-0.5 mb-0 inline-block size-[18px] flex-none p-0 accent-primary';

/**
 * Close the Day (WI-029): what happened, one line to remember, and a decision for each block
 * still left. One form, so nothing changes until Close the day is pressed.
 */
export function CloseDayForm({
  day,
  zone,
  now,
  blocks,
  rounds,
  summary,
  note,
  rested,
  running,
  target,
  slots,
  isToday,
}: {
  day: string;
  zone: string;
  now: Date;
  blocks: Block[];
  rounds: Round[];
  summary: string;
  note: string;
  rested: boolean;
  running: boolean;
  target: string;
  slots: Map<string, (Interval & { same: boolean }) | null>;
  isToday: boolean;
}) {
  const when = isToday ? 'today' : 'that day';
  const roundOf = (b: Block) =>
    b.interviewRoundId
      ? (rounds.find((r) => r.id === b.interviewRoundId) ?? null)
      : null;
  const live = blocks.filter((b) => b.status !== 'CANCELLED');
  const left = live.filter((b) => leftKind(b, now));
  const window = (b: Block) =>
    `${clockTime(b.plannedStart, zone)}–${clockTime(b.plannedEnd, zone)}`;
  return (
    <ActionForm
      action={closeDayAction}
      label="Close the day"
      className="[&>fieldset]:grid [&>fieldset]:gap-[22px]"
      broadcast="review"
      closeOnSuccess
    >
      <input type="hidden" name="day" value={day} />
      <section className={STEP} aria-labelledby="close-happened">
        <h3 id="close-happened" className={STEP_HEAD}>
          <span className={STEP_N}>1</span> What happened
        </h3>
        {live.length ? (
          <>
            <p className={ui(MUTED, 'm-0')}>{summary}</p>
            <ul className="m-0 list-none p-0">
              {live.map((b) => (
                <li key={b.id} className={HAPPENED_ROW}>
                  <span className="text-ink-2 tabular-nums">
                    {clockTime(b.plannedStart, zone)}
                  </span>
                  <span className="grid min-w-0 [overflow-wrap:anywhere]">
                    {blockTitle(b, roundOf(b))}
                    <span className={ui(MUTED, 'text-[14px]')}>
                      {rowMeta(b, roundOf(b), now, zone)}
                    </span>
                  </span>
                  <span className="text-[14px] text-ink-2">
                    {resolutionText[blockResolution(b, now)]}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="m-0">
            {rested ? `Rested ${when}.` : `Nothing was planned ${when}.`}
          </p>
        )}
        {rested && live.length > 0 && <p className="m-0">Rested {when}.</p>}
      </section>
      <section className={STEP} aria-labelledby="close-note">
        <h3 id="close-note" className={STEP_HEAD}>
          <span className={STEP_N}>2</span> Anything to remember?
        </h3>
        <label>
          One line (optional)
          <input name="note" maxLength={NOTE_MAX} defaultValue={note} />
        </label>
      </section>
      <section className={STEP} aria-labelledby="close-left">
        <h3 id="close-left" className={STEP_HEAD}>
          <span className={STEP_N}>3</span> What is left
        </h3>
        {left.length ? (
          left.map((b) => {
            const kind = leftKind(b, now)!;
            const slot = slots.get(b.id) ?? null;
            return (
              <fieldset className={CHOICE} key={b.id}>
                <legend className="px-1 py-0 font-semibold">
                  {blockTitle(b, roundOf(b))}
                  <span className={MUTED}> · {window(b)}</span>
                </legend>
                <input
                  type="hidden"
                  name={`version-${b.id}`}
                  value={b.updatedAt.toISOString()}
                />
                {slot && (
                  <input
                    type="hidden"
                    name={`slot-${b.id}`}
                    value={slot.start.toISOString()}
                  />
                )}
                {b.interviewRoundId && kind === 'unrecorded' && (
                  <p className={ui(MUTED, 'm-0 text-[14px]')}>
                    An interview keeps its time.{' '}
                    {roundOf(b) && (
                      <Link
                        {...linkProps()}
                        href={`/jobs/${roundOf(b)!.applicationId}#round-${b.interviewRoundId}`}
                        prefetch={false}
                      >
                        Log its result
                      </Link>
                    )}
                  </p>
                )}
                {choicesFor(kind, !!b.interviewRoundId).map((c) => (
                  <label className={OPTION} key={c}>
                    <input
                      className={RADIO}
                      type="radio"
                      name={`choice-${b.id}`}
                      value={c}
                      required
                      disabled={c === 'tomorrow' && !slot}
                    />
                    <span className="grid [input:disabled+&]:text-meta">
                      {c === 'tomorrow'
                        ? isToday
                          ? 'Tomorrow'
                          : 'Today'
                        : c === 'letgo'
                          ? 'Let go'
                          : 'Done'}
                      <span className={ui(MUTED, 'text-[14px]')}>
                        {c === 'tomorrow'
                          ? moveLabel(slot, b.plannedStart, target, zone)
                          : c === 'letgo'
                            ? 'Marked skipped: Let go'
                            : rowMeta(b, roundOf(b), now, zone)}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            );
          })
        ) : (
          <p className="m-0">Nothing left. Every goal has a decision.</p>
        )}
      </section>
      {running && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          Pause the running session before closing the day.
        </p>
      )}
      <Button disabled={running} className="justify-self-start">
        Close the day
      </Button>
    </ActionForm>
  );
}
