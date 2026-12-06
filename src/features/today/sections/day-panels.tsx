import { LogWorkForm } from '@/features/quicklog/log-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { hhmm } from '@/lib/time';
import { ReviewForm } from '@/features/schedule/forms';
import { CaptureForm, NoteList } from '@/features/notes/forms';
import { CloseDayForm } from '@/features/close-day/form';
import { SidePanel } from '../panels';
import { blockTitle, summaryLine } from '../domain';
import { forDay } from '../home-goals';
import {
  blockResolution,
  recordedMinutes,
  resolutionText,
} from '@/features/schedule/row';
import type { TodayView } from '../page-data';
import { FORM_MESSAGE, MUTED } from '@/components/ui/classes';

/**
 * Goals for the day that have no time and are not finished. Close the day decides the goals
 * that had a time; these stay on the week's list, so the form must not read "nothing left".
 */
function OpenGoals({ v }: { v: TodayView }) {
  const open = v.untimed.filter((g) => !g.done && forDay(g, v.day));
  if (!open.length) return null;
  return (
    <section
      className="mb-4 rounded-md border border-divider bg-surface-2 p-3"
      aria-label="Still open"
    >
      <h3 className="m-0 mb-1 text-[0.72rem] font-bold tracking-[0.1em] text-meta uppercase">
        Still open · {open.length}
      </h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {open.map((g) => (
          <li
            key={g.id}
            className="flex items-baseline justify-between gap-3 py-1"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{g.title}</span>
            <span className="flex-none text-[0.85rem] text-meta">
              {g.progress
                ? `${g.progress.done} of ${g.progress.target}${g.unit ? ` ${g.unit}` : ''}`
                : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-1 text-[0.85rem] text-meta">
        They stay on this week’s list. Move one from its row if it is for
        another day.
      </p>
    </section>
  );
}

/** The day in two lists: what was done and what is left, by name. Read only. */
function DayLists({ v }: { v: TodayView }) {
  const { blocks, rounds, untimed, now, day } = v;
  const rows = [
    ...blocks
      .filter((b) => b.status !== 'CANCELLED')
      .map((b) => {
        const resolution = blockResolution(b, now);
        const minutes = recordedMinutes(b, now);
        // One count for the day (2026-12-05): a session on a counted goal that still has
        // units to do is not "done" here either, as in the card's "2 of 3 done".
        const goal = b.weekGoalId
          ? untimed.find((g) => g.id === b.weekGoalId)
          : undefined;
        if (resolution === 'done' && goal && !goal.done && forDay(goal, day))
          return {
            key: b.id,
            title: goal.title,
            done: false,
            note: goal.progress
              ? `${goal.progress.done} of ${goal.progress.target}${goal.unit ? ` ${goal.unit}` : ''}`
              : '',
          };
        return {
          key: b.id,
          title: blockTitle(
            b,
            rounds.find((r) => r.id === b.interviewRoundId) ?? null,
          ),
          done: resolution === 'done',
          note:
            resolution === 'done'
              ? minutes
                ? `${minutes} min`
                : ''
              : resolutionText[resolution],
        };
      }),
    // A goal with a row above is listed there; one with no time is listed here.
    ...untimed
      .filter(
        (g) =>
          !g.occurrences.some((o) => o.day === day) &&
          (forDay(g, day) || g.done),
      )
      .map((g) => ({
        key: g.id,
        title: g.title,
        done: g.done,
        note: g.progress
          ? `${g.progress.done} of ${g.progress.target}${g.unit ? ` ${g.unit}` : ''}`
          : '',
      })),
  ];
  if (!rows.length)
    return <p className="m-0 mb-3 text-ink-2">Nothing was planned today.</p>;
  const list = (label: string, items: typeof rows) => (
    <section className="mb-3" aria-label={label}>
      <h3 className="m-0 mb-1 text-[0.72rem] font-bold tracking-[0.1em] text-meta uppercase">
        {label} · {items.length}
      </h3>
      {items.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((r) => (
            <li
              key={r.key}
              className="flex items-baseline justify-between gap-3 border-t border-divider py-1.5 first:border-t-0"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {r.title}
              </span>
              <span className="flex-none text-[0.85rem] text-meta">
                {r.note}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[0.92rem] text-meta">Nothing yet.</p>
      )}
    </section>
  );
  return (
    <>
      {list(
        'Done',
        rows.filter((r) => r.done),
      )}
      {list(
        'Left',
        rows.filter((r) => !r.done),
      )}
    </>
  );
}

/** The panels Today opens on demand: the day's review or Close the day, Log what I did, and Notes to self. */
export function DayPanels({ v }: { v: TodayView }) {
  const {
    user,
    now,
    day,
    today,
    isToday,
    running,
    closing,
    preview,
    reviewed,
    blocks,
    rounds,
    summary,
    plan,
    notes,
  } = v;
  return (
    <>
      {day <= today && (
        <SidePanel
          id="review"
          title={
            reviewed ? 'Day closed' : closing ? 'Close the day' : 'See my day'
          }

          variant="modal"
        >
          {/* Closing the day while a session runs would leave it open (WI-066). */}
          {running && (
            <p className={FORM_MESSAGE} data-ui="form-message" role="status">
              A session is still running. Pause or complete it before you close
              the day.
            </p>
          )}
          {closing && preview && <OpenGoals v={v} />}
          {closing && preview ? (
            <CloseDayForm
              day={day}
              zone={user.timezone}
              now={now}
              blocks={blocks}
              rounds={rounds}
              summary={summaryLine(summary)}
              note={plan?.checkIn?.notes ?? ''}
              rested={!!plan?.restAt}
              running={!!running}
              target={preview.target}
              slots={preview.slots}
              isToday={isToday}
            />
          ) : (
            <>
              {/* What its name promises, first (2026-12-04): what was done and what is
                  left. The rating and the note are optional, under them. */}
              <DayLists v={v} />
              <p className={MUTED}>{summaryLine(summary)}</p>
              {reviewed && plan?.checkIn && (
                <p className={MUTED}>
                  Reviewed
                  {plan.checkIn.completedAt
                    ? ` · ${hhmm(plan.checkIn.completedAt, user.timezone)}`
                    : ''}
                </p>
              )}
              {/* Before the evening "See my day" is only the two lists (2026-12-05): the
                  rating and "Save and close the day" wait for the day to be nearly over. */}
              {(reviewed || !isToday || closing) && (
                <ReviewForm day={day} review={plan?.checkIn} />
              )}
            </>
          )}
        </SidePanel>
      )}
      {isToday && (
        <SidePanel id="log-work" title="Did something else" variant="modal">
          <p className="m-0 mb-3 text-ink-2">
            Finished work that was not on your list.
          </p>
          <LogWorkForm />
        </SidePanel>
      )}
      {isToday && (
        <SidePanel
          id="notes"
          title={
            notes.length ? `Notes to self · ${notes.length}` : 'Notes to self'
          }
        >
          {/* The note field left the sidebar (WI-063); notes are written here or from ⌘K. */}
          <CaptureForm />
          <FeedbackOutlet channel="notes" className="mb-3" />
          {notes.length ? (
            <NoteList notes={notes} />
          ) : (
            <p className={MUTED}>
              Nothing waiting. ⌘K → Add a note works anywhere.
            </p>
          )}
        </SidePanel>
      )}
    </>
  );
}
