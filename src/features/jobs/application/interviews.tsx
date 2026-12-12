import Link from 'next/link';
import { formatInTimeZone } from 'date-fns-tz';
import {
  CalendarCheck,
  ChevronRight,
  Clock,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROW_DETAILS } from '@/features/schedule/block-row';
import { ConfirmDelete } from '@/components/confirm-delete';
import {
  deletePrepItemAction,
  deleteRoundAction,
} from '@/features/deletes/actions';
import { dayKey, shortDate, weekdayDate } from '@/lib/time';
import { ResourceLink } from '@/components/resource-link';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiPolicyLabel, typeText } from '@/features/jobs/formats';
import {
  interviewTime,
  roundEnd,
  roundNumbers,
  roundOutcome,
} from '@/features/jobs/domain';
import { StandingTag } from '@/features/jobs/components';
import { PrepForm } from '@/features/jobs/prep-form';
import {
  RescheduleForm,
  RoundDetailsForm,
  RoundForm,
  RoundNotesForm,
  RoundStatusForm,
  ScheduleInterviewForm,
} from '@/features/jobs/forms';
import { MoreMenu } from '@/components/more-menu';
import { PrepCheck } from '@/features/jobs/prep-check';
import { ActionForm } from '@/components/action-form';
import { AnswerButtons } from '@/features/jobs/answer-buttons';
import { AGENT_NAME } from '@/features/agent/constants';
import { DebriefPanel } from '@/features/prep/debrief';
import { LIST_HEADING } from '../classes';
import { PrepTools } from './prep-tools';
import { PrepLink } from './prep-link';
import type { ApplicationView } from '../page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  EMPTY,
  LABEL,
  MENU_ITEM,
  MUTED,
  PANEL_DANGER,
  PANEL_SECTION,
  PLAIN_LIST,
} from '@/components/ui/classes';

// One interview still to come: its date tile, what it is, and its menu at the right; a phone
// puts the menu under the words.
const ROUND =
  'grid grid-cols-[56px_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-t border-t-divider px-0 py-4 first-of-type:[border-top:0] phone:grid-cols-[48px_minmax(0,1fr)]';
// The day over the month, as a small tile.
const DATE_TILE =
  'mt-0.5 rounded-sm border border-border bg-surface-2 px-0 py-1.5 text-center';
// One fact of a round: its icon, then the words, which wrap under themselves.
const FACT = 'grid grid-cols-[15px_minmax(0,1fr)] items-start gap-2';
// The round's buttons on one line, whatever forms wrap them.
const ACTIONS =
  'mt-2.5 flex flex-wrap items-center gap-2 [&_[data-ui~=actions]]:contents [&_fieldset]:contents [&_form]:contents';
// The menu; on a phone it starts the row, so its list opens rightward.
const SIDE =
  'flex items-center gap-2.5 justify-self-end phone:col-[2] phone:justify-self-start phone:[&_[data-ui~=more-menu-items]]:right-auto phone:[&_[data-ui~=more-menu-items]]:left-0';
// A prep item's ×: a small square that turns red when pointed at; 44px on a phone (WI-160).
const REMOVE =
  'inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-sm border-0 bg-transparent text-meta hover:bg-danger-soft hover:text-danger phone:size-11';
// One prep item (WI-160, UX-2): the box and the title that wraps, its link under it, and the
// × on the same line. Nothing in it is wider than the card.
const PREP_ROW = 'flex min-w-0 items-start gap-1 px-0 py-1';
// A finished interview as one line (WI-161, T): the day, what it was, how it went, ›.
const PAST_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-t-divider py-2 first:[border-top:0]';

type Round = ApplicationView['app']['rounds'][number];
type PrepRowItem = Round['prepItems'][number];

function PrepRow({ p, roundId }: { p: PrepRowItem; roundId: string }) {
  return (
    <li className={PREP_ROW} data-ui="prep-item">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <PrepCheck id={p.id} completed={p.completed} title={p.title}>
          {p.title}
        </PrepCheck>
        <PrepLink item={p} />
      </div>
      <ActionForm
        action={deletePrepItemAction}
        broadcast={`round-${roundId}`}
        label={`Delete ${p.title}`}
        className="m-0 shrink-0 [&_fieldset]:m-0 [&_fieldset]:min-w-0 [&_fieldset]:border-0 [&_fieldset]:p-0"
      >
        <input type="hidden" name="id" value={p.id} />
        <button className={REMOVE} aria-label={`Delete ${p.title}`}>
          <X size={14} aria-hidden="true" />
        </button>
      </ActionForm>
    </li>
  );
}

/** A round's panel: its notes once it happened, prep, reschedule, details and delete. */
function RoundPanel({ r, zone }: { r: Round; zone: string }) {
  return (
    <SidePanel id={`round:${r.id}`} title={r.title}>
      <p className={MUTED}>
        {typeText(r.type)} · {interviewTime(r, zone)}
      </p>
      {r.status === 'COMPLETED' && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3 data-panel-focus="notes" tabIndex={-1}>
            Notes
          </h3>
          <RoundNotesForm round={r} />
        </div>
      )}
      {r.status === 'SCHEDULED' && (
        <>
          <div className={PANEL_SECTION} data-ui="panel-section">
            <h3 data-panel-focus="prep" tabIndex={-1}>
              Add prep
            </h3>
            <PrepForm roundId={r.id} kind="PREP" />
          </div>
          <div className={PANEL_SECTION} data-ui="panel-section">
            <h3 data-panel-focus="gap" tabIndex={-1}>
              Add a weak area
            </h3>
            <PrepForm roundId={r.id} kind="GAP" />
          </div>
        </>
      )}
      {r.status !== 'COMPLETED' && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3 data-panel-focus="reschedule" tabIndex={-1}>
            Reschedule
          </h3>
          <RescheduleForm round={r} />
        </div>
      )}
      <div className={PANEL_SECTION} data-ui="panel-section">
        <h3 data-panel-focus="edit" tabIndex={-1}>
          Edit details
        </h3>
        <RoundDetailsForm round={r} />
      </div>
      <div className={PANEL_DANGER}>
        <ConfirmDelete
          action={deleteRoundAction}
          id={r.id}
          label="Delete interview"
          question={`Delete the ${r.title} interview and its prep? This cannot be undone.`}
          broadcast="rounds"
        />
      </div>
    </SidePanel>
  );
}

/**
 * The interviews (WI-161, T): the ones still to come first and open, soonest first, with their
 * prep, the one Prepare on the next, and How did it go? on one that ended; the finished ones
 * after as one line each, newest first, with their notes behind ›. Debrief only on the latest
 * finished interview without notes (decision 6).
 */
export function Interviews({ v }: { v: ApplicationView }) {
  const {
    app,
    now,
    zone,
    open,
    resultRound,
    prepRound,
    upcomingRounds,
    pastRounds,
    debriefRound,
    move,
  } = v;
  const numbers = roundNumbers(app.rounds);
  return (
    <section aria-labelledby="interviews-heading" className="mb-6">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="interviews-heading" className={LIST_HEADING}>
          Interviews
        </h2>
        {open && (
          <PanelButton
            panel="add-round"
            {...buttonProps({ variant: 'link' }, 'phone:min-h-11')}
          >
            Add interview
          </PanelButton>
        )}
      </div>
      <FeedbackOutlet channel="rounds" className="mb-3" />
      {!app.rounds.length && <p className={EMPTY}>No interviews yet.</p>}
      {upcomingRounds.map((r) => {
        const prep = r.prepItems.filter((p) => p.kind === 'PREP'),
          gaps = r.prepItems.filter((p) => p.kind === 'GAP'),
          ended = roundEnd(r) <= now,
          block = r.scheduleBlock,
          onPlan = block && !['CANCELLED', 'SKIPPED'].includes(block.status);
        return (
          <article className={ROUND} id={`round-${r.id}`} key={r.id}>
            <div className={DATE_TILE} aria-hidden="true">
              <b className="block text-[18px] leading-[1.1]">
                {formatInTimeZone(r.scheduledStart, zone, 'd')}
              </b>
              <small className="block text-[11px] tracking-[0.06em] text-meta">
                {formatInTimeZone(r.scheduledStart, zone, 'MMM')}
              </small>
            </div>
            <div className="min-w-0">
              <h3 className="m-0 flex flex-wrap items-center gap-2 text-[17px] [overflow-wrap:anywhere]">
                {numbers.get(r.id) && (
                  <StandingTag text={`Round ${numbers.get(r.id)}`} />
                )}
                {r.title}
                {ended && (
                  <span className="rounded-pill bg-warning-soft px-2 py-px text-[12.5px] font-semibold text-warning-text">
                    Ended
                  </span>
                )}
              </h3>
              {/* What, when, who and where, each on its own line with its icon (the owner's
                  review): a round reads apart from the others at a glance. */}
              <ul className="m-0 mt-1.5 grid list-none gap-1 p-0 text-[14px] text-ink-2">
                <li className={FACT}>
                  <Clock
                    size={15}
                    aria-hidden="true"
                    className="mt-0.5 text-meta"
                  />
                  <span>
                    {interviewTime(r, zone)}
                    {typeText(r.type) !== r.title
                      ? ` · ${typeText(r.type)}`
                      : ''}
                    {r.aiPolicy !== 'UNKNOWN'
                      ? ` · ${aiPolicyLabel[r.aiPolicy]}`
                      : ''}
                  </span>
                </li>
                {r.interviewers && (
                  <li className={FACT}>
                    <Users
                      size={15}
                      aria-hidden="true"
                      className="mt-0.5 text-meta"
                    />
                    <span>{r.interviewers}</span>
                  </li>
                )}
                {(r.location || r.meetingUrl) && (
                  <li className={FACT}>
                    <MapPin
                      size={15}
                      aria-hidden="true"
                      className="mt-0.5 text-meta"
                    />
                    <span>
                      {r.location}
                      {r.location && r.meetingUrl ? ' · ' : ''}
                      {r.meetingUrl && (
                        <ResourceLink url={r.meetingUrl}>
                          Meeting link
                        </ResourceLink>
                      )}
                    </span>
                  </li>
                )}
                {onPlan && block && (
                  <li className={FACT}>
                    <CalendarCheck
                      size={15}
                      aria-hidden="true"
                      className="mt-0.5 text-meta"
                    />
                    <Link
                      {...linkProps('text-[length:inherit]')}
                      href={`/today?date=${dayKey(block.plannedStart, zone)}#block-${block.id}`}
                      prefetch={false}
                    >
                      Goal on {weekdayDate(dayKey(block.plannedStart, zone))}
                    </Link>
                  </li>
                )}
              </ul>
              {r.notes && (
                <p className="mx-0 mt-2.5 mb-0 border-l-2 border-l-divider pl-3 text-[14px] text-ink-2 [overflow-wrap:anywhere]">
                  {r.notes}
                </p>
              )}
              {(prep.length > 0 || gaps.length > 0) && (
                <div className="mt-2.5 grid gap-0.5">
                  {prep.length > 0 && (
                    <h4 className="mx-0 mt-1 mb-0.5 text-[14px] font-semibold text-ink-2">
                      Prep · {prep.filter((p) => p.completed).length} of{' '}
                      {prep.length} done
                    </h4>
                  )}
                  {prep.length > 0 && (
                    <ul className={PLAIN_LIST} aria-label="Prep">
                      {prep.map((p) => (
                        <PrepRow key={p.id} p={p} roundId={r.id} />
                      ))}
                    </ul>
                  )}
                  {gaps.length > 0 && (
                    <>
                      <h4 className="mx-0 mt-2 mb-0.5 text-[14px] font-semibold text-ink-2">
                        Weak areas
                      </h4>
                      <ul className={PLAIN_LIST}>
                        {gaps.map((p) => (
                          <PrepRow key={p.id} p={p} roundId={r.id} />
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
              <FeedbackOutlet channel={`round-${r.id}`} />
              <div className={ACTIONS}>
                {/* The card above asks for the earliest result; a later one asks here. */}
                {ended &&
                  open &&
                  !(move.kind === 'result' && resultRound?.id === r.id) && (
                    <AnswerButtons roundId={r.id} title={r.title} />
                  )}
                {prepRound?.id === r.id && <PrepTools v={v} />}
                {!ended && (
                  <PanelButton
                    panel={`round:${r.id}`}
                    focus="prep"
                    {...buttonProps(
                      { variant: 'secondary', size: 'small' },
                      'phone:min-h-11',
                    )}
                  >
                    Add prep
                  </PanelButton>
                )}
              </div>
            </div>
            <div className={SIDE}>
              <MoreMenu label={`More for ${r.title}`} className="phone:size-11">
                <PanelButton
                  panel={`round:${r.id}`}
                  focus="reschedule"
                  className={MENU_ITEM}
                >
                  Reschedule
                </PanelButton>
                {!onPlan && (
                  <ScheduleInterviewForm roundId={r.id} name={r.title} />
                )}
                <RoundStatusForm round={r} status="CANCELLED" />
                {ended && <RoundStatusForm round={r} status="NO_SHOW" />}
                <PanelButton
                  panel={`round:${r.id}`}
                  focus="edit"
                  className={MENU_ITEM}
                >
                  Edit details
                </PanelButton>
              </MoreMenu>
            </div>
            <RoundPanel r={r} zone={zone} />
          </article>
        );
      })}
      {pastRounds.length > 0 && (
        <>
          {upcomingRounds.length > 0 && (
            // A group inside the section: the scale's label (WI-168, UX-8).
            <h3 className={cn('mx-0 mt-4 mb-1', LABEL)}>Earlier</h3>
          )}
          <ul className={PLAIN_LIST} aria-label="Earlier interviews">
            {pastRounds.map((r) => {
              const outcome = roundOutcome(r.status, r.activities[0]?.note);
              return (
                <li key={r.id} id={`round-${r.id}`} className={PAST_ROW}>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] [overflow-wrap:anywhere]">
                    {numbers.get(r.id) && (
                      <span className="w-[4.2rem] text-[13px] font-semibold text-meta">
                        Round {numbers.get(r.id)}
                      </span>
                    )}
                    <span className="font-medium text-ink">{r.title}</span>
                    <span className="text-[14px] text-meta">
                      {shortDate(dayKey(r.scheduledStart, zone))}
                    </span>
                    {outcome && (
                      <span
                        className={cn(
                          'rounded-pill px-2 py-px text-[12.5px] font-semibold',
                          outcome === 'Through'
                            ? 'bg-success-soft text-success-text'
                            : outcome === 'Not through' || outcome === 'No-show'
                              ? 'bg-danger-soft text-danger'
                              : 'bg-subtle text-ink-2',
                        )}
                      >
                        {outcome}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1">
                    {debriefRound === r.id && (
                      <>
                        <PanelButton
                          panel={`debrief-${r.id}`}
                          {...buttonProps(
                            { variant: 'secondary', size: 'small' },
                            'phone:min-h-11',
                          )}
                        >
                          Debrief with {AGENT_NAME}
                        </PanelButton>
                        <SidePanel
                          id={`debrief-${r.id}`}
                          title={`Debrief · ${r.title}`}
                        >
                          <DebriefPanel
                            roundId={r.id}
                            initial={{
                              topicsAsked: r.topicsAsked ?? '',
                              wentWell: r.wentWell ?? '',
                              toImprove: r.toImprove ?? '',
                            }}
                          />
                        </SidePanel>
                      </>
                    )}
                    <PanelButton
                      panel={`round:${r.id}`}
                      focus={r.status === 'COMPLETED' ? 'notes' : 'edit'}
                      data-part="details"
                      className={cn(ROW_DETAILS, 'no-underline phone:size-11')}
                      aria-label={`Details: ${r.title}`}
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </PanelButton>
                  </span>
                  <RoundPanel r={r} zone={zone} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      {open && (
        <SidePanel id="add-round" title="Add interview" variant="modal">
          <RoundForm applicationId={app.id} zone={zone} />
        </SidePanel>
      )}
    </section>
  );
}
