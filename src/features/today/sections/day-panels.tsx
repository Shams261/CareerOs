import { Check } from 'lucide-react';
import { LogWorkForm } from '@/features/quicklog/log-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { clockTime } from '@/lib/time';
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
import { FORM_MESSAGE, LABEL, MUTED } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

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
      <h3 className={cn('m-0 mb-1', LABEL)}>Still open · {open.length}</h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {open.map((g) => (
          <li
            key={g.id}
            className="flex items-baseline justify-between gap-3 py-1"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{g.title}</span>
            <span className="flex-none text-row-2 text-meta">
              {g.progress
                ? `${g.progress.done} of ${g.progress.target}${g.unit ? ` ${g.unit}` : ''}`
                : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-1 text-row-2 text-meta">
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
  // Two lists that read apart at a glance (WI-183, the owner's ask of 2026-12-16): what is done
  // in the route's green with a tick and a struck title, what is left in gold with an open ring.
  const list = (label: 'Done' | 'Left', items: typeof rows) => {
    const done = label === 'Done';
    return (
      <section
        className={cn(
          'mb-3 overflow-hidden rounded-md border',
          done ? 'border-success/40' : 'border-border',
        )}
        aria-label={label}
      >
        <h3
          className={cn(
            'm-0 flex items-baseline justify-between gap-3 px-3 py-2 font-display text-[19px] leading-none font-semibold',
            done
              ? 'bg-success-soft text-success-text'
              : 'bg-primary-soft text-ink',
          )}
        >
          <span>{label}</span>
          <span className="font-ui text-row-2 font-semibold tabular-nums">
            {items.length}
          </span>
        </h3>
        {items.length ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {items.map((r) => (
              <li
                key={r.key}
                className="flex items-baseline gap-2.5 border-t border-divider px-3 py-2"
              >
                {done ? (
                  <Check
                    size={15}
                    strokeWidth={3}
                    aria-hidden="true"
                    className="flex-none translate-y-0.5 text-success"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="size-[11px] flex-none rounded-full border-2 border-[var(--gold)]"
                  />
                )}
                <span
                  className={cn(
                    'min-w-0 flex-1 [overflow-wrap:anywhere]',
                    done
                      ? 'text-ink-2 line-through decoration-success decoration-[1.5px]'
                      : 'font-semibold text-ink',
                  )}
                >
                  {r.title}
                </span>
                <span
                  className={cn(
                    'flex-none text-row-2 tabular-nums',
                    done ? 'font-semibold text-success-text' : 'text-meta',
                  )}
                >
                  {r.note}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 border-t border-divider px-3 py-2 text-row-2 text-meta">
            {done ? 'Nothing yet.' : 'Nothing left. The day is done.'}
          </p>
        )}
      </section>
    );
  };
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
                    ? ` · ${clockTime(plan.checkIn.completedAt, user.timezone)}`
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
