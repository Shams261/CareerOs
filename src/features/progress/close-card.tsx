import { CloseWithCard, PanelButton, SidePanel } from '@/components/side-panel';
import { Disclosure } from '@/components/disclosure';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { Button } from '@/components/ui/button';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { weekdayDate } from '@/lib/time';
import { plural } from '@/lib/copy';
import { weekDays } from '@/lib/day';
import { cn } from '@/lib/utils';
import { CARD_TITLE, LABEL } from '@/components/ui/classes';
import { settleAction } from '@/features/week/actions';
import { GoalAddBar } from '@/features/quicklog/goal-add-bar';
import { closeWeekAction } from '@/features/review/actions';
import { shortWeekLabel } from '@/features/review/labels';
import type { CloseWeekState } from '@/features/week/close';
import type { ProgressView } from './page-data';

/**
 * Progress's cards (WI-157): white, a hairline and the one card shadow; the app's one card
 * radius and padding (WI-168, the final audit's UX-10: `CARD`'s 16px corner, 24px in, 18 on a
 * phone).
 */
export const PANEL =
  'mb-4 rounded-lg border border-border bg-surface p-6 [box-shadow:var(--shadow-sm)] phone:p-[18px]';
/**
 * WI-170 (the owner's review): Progress has one poster card, the page's own task: Close the week
 * while it is open, else This week. The rest are the light `PANEL`.
 */
export const POSTER_PANEL =
  'mb-4 rounded-lg border-2 border-outline bg-surface p-6 [box-shadow:var(--shadow-poster-sm)] phone:p-[18px]';
/** A figure in the display face reads as a number: "Day 1", never "Day I" (W). */
export const FIGURES = '[font-variant-numeric:lining-nums_tabular-nums]';
// A part of the card: the scale's label (WI-168; UX-8 keeps capitals inside a card).
const EYEBROW = cn('m-0', LABEL);
const ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-divider py-2 first:border-t-0';
const FORM_ID = 'close-week';
/**
 * An open goal: its title, then Carry and Drop; on a phone always under the title, so every row
 * has one layout and nothing waits at the right edge under Rumi's button (X).
 */
const OPEN_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-divider py-2 first:border-t-0 phone:grid-cols-1';

/**
 * The Weekly review as one card on Progress (WI-157, ADR-039): from Sunday 17:00 until the week
 * is closed, and from Monday while last week is open. Three short parts: (a) the goals left
 * open, each carried to the next week or dropped (the goals done are one quiet line); (b) two
 * questions, saved to the review's own fields; (c) the next week's goals, the same rows Goal
 * lists, with Goal's add box. Close the week marks the review completed, once.
 */
export function CloseWeekCard({
  close,
  card,
  today,
}: {
  close: Extract<CloseWeekState, { kind: 'close' }>;
  card: NonNullable<ProgressView['card']>;
  today: string;
}) {
  const open = card.goals.filter((g) => g.outcome === 'open');
  const settled = card.goals.filter(
    (g) => g.outcome === 'carried' || g.outcome === 'dropped',
  );
  const done = card.goals.filter((g) => g.outcome === 'done');
  const nextIsThisWeek = close.evening === false;
  const nextName = nextIsThisWeek ? 'This week’s goals' : 'Next week’s goals';
  // The days a new goal can still be for: the next week's, from today on.
  const days = weekDays(close.next)
    .filter((d) => d >= today)
    .map((d) => ({ day: d, label: d === today ? 'Today' : weekdayDate(d) }));
  const title = `Close the week · ${shortWeekLabel(close.week)}`;
  // WI-170 (the owner's review: Progress was heavy): the page shows one short card, what is
  // left and one button; the three parts open in a panel.
  const left = [
    open.length ? `${plural(open.length, 'goal')} to carry or drop` : '',
    done.length ? `${done.length} done` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <section
        className={cn(
          POSTER_PANEL,
          'flex flex-wrap items-center justify-between gap-x-4 gap-y-3',
        )}
        aria-labelledby="close-week-h"
      >
        <div className="min-w-0">
          <h2
            id="close-week-h"
            // The card's title on the scale (WI-168, UX-4): Inter 18, 17 on a phone.
            className={cn('m-0', CARD_TITLE, FIGURES)}
          >
            {title}
          </h2>
          <p className="m-0 mt-1 text-row-2 text-ink-2">
            {left || 'Two questions, then next week’s goals'}
          </p>
        </div>
        <PanelButton panel="close-week" {...buttonProps({}, 'min-h-11')}>
          Close the week
        </PanelButton>
      </section>
      <CloseWithCard id="close-week" then="week-closed" />
      <SidePanel id="close-week" title={title} variant="modal">
        <div>
          <FeedbackOutlet channel="close-week" />

          {/* (a) What the week left open: Carry or Drop, never Done or Reopen (decision 3). */}
          <div className="mt-4">
            <h3 className={EYEBROW}>
              {close.evening ? 'This week’s goals' : 'Last week’s goals'}
            </h3>
            {card.goals.length === 0 ? (
              <p className="m-0 mt-1 text-ink-2">
                No goals were set that week.
              </p>
            ) : (
              <>
                {(open.length > 0 || settled.length > 0) && (
                  <ul className="m-0 mt-1 list-none p-0">
                    {open.map((g) => (
                      <li key={g.id} className={OPEN_ROW}>
                        <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">
                          {g.title}
                        </span>
                        <ActionForm
                          action={settleAction}
                          label={`Carry or drop ${g.title}`}
                          broadcast="close-week"
                        >
                          <input type="hidden" name="id" value={g.id} />
                          <div className="flex items-center gap-3">
                            <Button
                              variant="secondary"
                              size="small"
                              name="decision"
                              value="carry"
                              aria-label={`Carry: ${g.title}`}
                              className="min-h-11"
                            >
                              Carry
                            </Button>
                            <Button
                              variant="link"
                              name="decision"
                              value="drop"
                              aria-label={`Drop: ${g.title}`}
                              className="min-h-11"
                            >
                              Drop
                            </Button>
                          </div>
                        </ActionForm>
                      </li>
                    ))}
                    {settled.map((g) => (
                      <li key={g.id} className={ROW}>
                        <span className="min-w-0 text-ink-2 [overflow-wrap:anywhere]">
                          {g.title}
                        </span>
                        <span className="text-row-2 text-ink-2">
                          {g.outcome === 'carried' ? 'Carried' : 'Dropped'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {done.length > 0 && (
                  <p className="m-0 mt-2 text-row-2 text-ink-2 [overflow-wrap:anywhere]">
                    <span className="font-semibold">{done.length} done:</span>{' '}
                    {done.map((g) => g.title).join(' · ')}
                  </p>
                )}
              </>
            )}
          </div>

          {/* (c) The week after it: the same goals Goal lists, seven at most. */}
          <div className="mt-5 flex flex-col gap-2">
            <h3 className={EYEBROW}>
              {nextName} · {shortWeekLabel(close.next)}
            </h3>
            {card.next.length > 0 && (
              <ul className="m-0 list-none p-0">
                {card.next.map((g) => (
                  <li key={g.id} className={ROW}>
                    <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                      {g.title}
                    </span>
                    {g.done && (
                      <span className="text-row-2 text-ink-2">Done</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <FeedbackOutlet channel="week" />
            {/* Adding is one link away, so the card stays short (the owner's review). */}
            <Disclosure
              variant="link"
              label="Add a goal"
              draft={`board-goal:${close.next}`}
            >
              <GoalAddBar
                weekStart={close.next}
                days={days}
                room={card.nextRoom}
                week={nextIsThisWeek ? 'this week' : shortWeekLabel(close.next)}
                quiet
              />
            </Disclosure>
            <Link
              {...linkProps('inline-flex min-h-11 w-fit items-center gap-1')}
              href={`/calendar?date=${close.next}`}
              prefetch={false}
            >
              Choose on Goal <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <ActionForm
            id={FORM_ID}
            action={closeWeekAction}
            label="Close the week"
            // WI-170: the answers are this form's own fields, so they survive a closed panel or a
            // reload until saved. Save answers keeps the panel open; Close the week takes the
            // card, and the panel closes with it (CloseWithCard) while the page says the week is
            // closed.
            draft={`close-week:${close.week}`}
            className="mt-4 border-t border-divider pt-4"
          >
            <input type="hidden" name="weekStart" value={close.week} />
            {/* (b) Two questions, inside the closing form, so its draft keeps what is typed
                when the panel closes or the page reloads (the review of 2026-12-13). The week
                after it comes first: its add box is a form of its own. */}
            <div className="flex flex-col gap-3">
              <h3 className={EYEBROW}>Two questions</h3>
              <label className="m-0 flex flex-col gap-1 text-ink">
                What went well?
                <textarea
                  name="biggestWin"
                  rows={2}
                  maxLength={1000}
                  defaultValue={card.review?.biggestWin ?? ''}
                />
              </label>
              <label className="m-0 flex flex-col gap-1 text-ink">
                What will you change?
                <textarea
                  name="nextWeekChange"
                  rows={2}
                  maxLength={1000}
                  defaultValue={card.review?.nextWeekChange ?? ''}
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button name="intent" value="complete" className="min-h-11">
                Close the week
              </Button>
              <Button
                variant="link"
                name="intent"
                value="draft"
                className="min-h-11"
              >
                Save answers
              </Button>
            </div>
          </ActionForm>
        </div>
      </SidePanel>
    </>
  );
}

/** After closing (WI-157): one short line, on that Sunday evening and the Monday after. */
export function WeekClosedLine({
  close,
}: {
  close: Extract<CloseWeekState, { kind: 'closed' }>;
}) {
  return (
    <p
      role="status"
      // Close the week's panel hands the focus here once the card has gone (CloseWithCard).
      id="week-closed"
      tabIndex={-1}
      className={cn(
        PANEL,
        'flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-ink outline-none',
      )}
    >
      <span>
        <b>Week of {shortWeekLabel(close.week)} closed</b>
        {close.total
          ? ` · ${close.done} of ${plural(close.total, 'goal')}`
          : ''}
      </span>
      <Link
        {...linkProps('inline-flex min-h-11 items-center')}
        href={`/review?week=${close.week}`}
        prefetch={false}
      >
        Read it
      </Link>
    </p>
  );
}

/** Monday with nothing left to close and no goals yet (WI-157): one line to Goal. */
export function ChooseGoalsLine({
  close,
}: {
  close: Extract<CloseWeekState, { kind: 'choose' }>;
}) {
  return (
    <p
      className={cn(
        PANEL,
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-ink',
      )}
    >
      <span>No goals for {shortWeekLabel(close.week)} yet</span>
      <Link {...buttonProps({}, 'min-h-11')} href="/calendar" prefetch={false}>
        Choose this week’s goals
      </Link>
    </p>
  );
}
