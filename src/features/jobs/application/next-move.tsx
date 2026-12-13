import Link from 'next/link';
import { randomUUID } from 'node:crypto';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { MoreMenu } from '@/components/more-menu';
import { dayKey, shortDate } from '@/lib/time';
import {
  calendarDate,
  followUpVersion,
  label,
  roundNumbers,
  shownStage,
} from '@/features/jobs/domain';
import { StandingTag } from '@/features/jobs/components';
import { FollowUpDoneForm, FollowUpForm } from '@/features/jobs/forms';
import { NextActionBox } from '@/features/jobs/next-action';
import { AnswerButtons } from '@/features/jobs/answer-buttons';
import type { ApplicationView } from '../page-data';
import {
  ATTENTION_LABEL,
  MENU_ITEM,
  PANEL_SECTION,
  ui,
} from '@/components/ui/classes';
import { buttonProps } from '@/components/ui/button-class';
import { cn } from '@/lib/utils';

// The next step as one strip: the words, then what to press; a phone stacks them. Teal when
// calm, amber when due today or late, grey once closed.
const STRIP =
  'm-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 rounded-md px-4 py-3.5 phone:grid-cols-[minmax(0,1fr)]';
const CONTEXT = 'text-[14px] text-ink-2';
// The buttons sit in the strip's own line, whatever forms wrap them.
const ACTIONS =
  'flex flex-wrap items-center justify-end gap-x-3 gap-y-2 phone:justify-start [&_[data-ui~=actions]]:contents [&_fieldset]:contents [&_form]:contents';

/**
 * The application's one next step (WI-161, Q): the same move and words as its row on /jobs, and
 * the one button that does it: How did it go? for an interview that ended, Prepare for the next
 * one, Done for the owner's step or an offer's, Set a next step when there is none. When an
 * interview leads, the owner's own step is the second line, with its own Done. A closed
 * application says when and why, and nothing more.
 */
export function NextMove({ v }: { v: ApplicationView }) {
  const { app, zone, follow, open, move, resultRound } = v;
  const hasStep = !!(app.nextAction || app.nextActionDate);
  const own =
    (move.kind === 'result' || move.kind === 'prepare') &&
    hasStep &&
    app.actionOwner === 'ME';
  const late = ['overdue', 'today'].includes(follow.state);
  const round = move.roundId
    ? roundNumbers(app.rounds).get(move.roundId)
    : undefined;
  if (!open) {
    // When it closed and how far it had got, from its history (UX-11).
    const close = app.activities.find(
      (a) => a.type === 'STAGE_CHANGED' && a.toStage === app.stage,
    );
    return (
      <section aria-label="Next step" className="mx-0 mt-4 mb-5" id="next-step">
        <p className={cn(STRIP, 'block bg-subtle')}>
          <strong className="text-[17px]">
            {label(app.stage)} ·{' '}
            {shortDate(dayKey(close?.occurredAt ?? app.updatedAt, zone))}
          </strong>
          {close?.fromStage && (
            <small className={cn(CONTEXT, 'block')}>
              After {shownStage(close.fromStage)}
            </small>
          )}
        </p>
      </section>
    );
  }
  return (
    <section aria-label="Next step" className="mx-0 mt-4 mb-5" id="next-step">
      <div
        className={cn(
          STRIP,
          // The page's one poster card (WI-170, the owner's review): its next step.
          'border-2 border-outline [box-shadow:var(--shadow-poster-sm)]',
          move.urgent || late ? 'bg-warning-soft' : 'bg-primary-soft',
        )}
      >
        <div className="grid min-w-0 gap-0.5">
          {/* The label in the secondary ink: meta grey is too faint on the tint (WI-052, axe). */}
          <span className={ui(ATTENTION_LABEL, 'block text-ink-2')}>
            {move.kind === 'offer' ? 'Offer' : 'Next step'}
          </span>
          <strong className="flex flex-wrap items-center gap-2 text-[17px] [overflow-wrap:anywhere]">
            {/* The round it is about, as on the list's card (the owner's review). */}
            {round && (
              <StandingTag text={`Round ${round}`} className="bg-surface" />
            )}
            {move.kind === 'result' && resultRound
              ? `How did ${resultRound.title} go?`
              : move.kind === 'none'
                ? 'No next step yet'
                : move.title}
          </strong>
          {move.detail && <small className={CONTEXT}>{move.detail}</small>}
          {own && (
            <small className={cn(CONTEXT, 'mt-1')}>
              Also yours: {app.nextAction ?? 'Follow up'}
              {app.nextActionDate
                ? ` · ${shortDate(calendarDate(app.nextActionDate))}`
                : ''}
            </small>
          )}
        </div>
        <div className={ACTIONS}>
          {move.kind === 'result' && resultRound && (
            <AnswerButtons
              roundId={resultRound.id}
              title={resultRound.title}
              primary
            />
          )}
          {move.kind === 'prepare' && (
            <Link
              {...buttonProps({})}
              href={`#round-${move.roundId}`}
              prefetch={false}
            >
              Prepare
            </Link>
          )}
          {(move.kind === 'step' || move.kind === 'offer' || own) && (
            <NextActionBox
              id={app.id}
              requestId={randomUUID()}
              version={followUpVersion(app)}
              title={app.nextAction ?? 'Follow up'}
              primary={!own}
              small={own}
            />
          )}
          {move.kind === 'none' ? (
            <PanelButton panel="next-action" focus="edit" {...buttonProps({})}>
              Set a next step
            </PanelButton>
          ) : (
            <MoreMenu label="More for the next step">
              {hasStep && (
                <PanelButton
                  panel="next-action"
                  focus="done"
                  className={MENU_ITEM}
                >
                  Done with a note
                </PanelButton>
              )}
              <PanelButton
                panel="next-action"
                focus="edit"
                className={MENU_ITEM}
              >
                {hasStep ? 'Edit next step' : 'Set a next step'}
              </PanelButton>
            </MoreMenu>
          )}
        </div>
      </div>
      <FeedbackOutlet channel="next-action" className="mt-3" />
      <SidePanel id="next-action" title="Next step">
        {hasStep && (
          <div className={PANEL_SECTION} data-ui="panel-section">
            <h3 data-panel-focus="done" tabIndex={-1}>
              Done with a note
            </h3>
            <FollowUpDoneForm app={app} />
          </div>
        )}
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3 data-panel-focus="edit" tabIndex={-1}>
            {hasStep ? 'Edit next step' : 'Set a next step'}
          </h3>
          <FollowUpForm app={app} />
        </div>
      </SidePanel>
    </section>
  );
}
