import Link from 'next/link';
import { formatInTimeZone } from 'date-fns-tz';
import { ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROW_DETAILS } from '@/features/schedule/block-row';
import { ConfirmDelete } from '@/components/confirm-delete';
import {
  deletePrepItemAction,
  deleteRoundAction,
} from '@/features/deletes/actions';
import { dayKey, weekdayDate } from '@/lib/time';
import { ResourceLink } from '@/components/resource-link';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiPolicyLabel, typeText } from '@/features/jobs/formats';
import { interviewTime, label, roundEnd } from '@/features/jobs/domain';
import {
  PrepForm,
  RescheduleForm,
  ResultForm,
  RoundDetailsForm,
  RoundForm,
  ScheduleInterviewForm,
} from '@/features/jobs/forms';
import { MoreMenu } from '@/components/more-menu';
import { PrepCheck } from '@/features/jobs/prep-check';
import { ActionForm } from '@/components/action-form';
import { AGENT_NAME } from '@/features/agent/constants';
import { DebriefPanel } from '@/features/prep/debrief';
import { PrepTools } from './prep-tools';
import { PrepLink } from './prep-link';
import type { ApplicationView } from '../page-data';

// One interview: its date tile, what it is, and its menu at the right; a phone puts the menu
// under the words.
const ROUND =
  'grid grid-cols-[56px_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-t border-t-divider px-0 py-4 first-of-type:[border-top:0] phone:grid-cols-[48px_minmax(0,1fr)]';
// The day over the month, as a small tile.
const DATE_TILE =
  'mt-0.5 rounded-sm border border-border bg-surface-2 px-0 py-1.5 text-center';
// Type, time and place in the secondary ink; a link among them keeps the line's size.
const CONTEXT =
  'mx-0 mt-0.5 mb-0 text-[14px] text-ink-2 [&_.link]:text-[length:inherit]';
const LIST_HEADING =
  'mx-0 mt-2 mb-0.5 text-[13px] font-semibold tracking-[0.04em] text-meta uppercase';
// The round's buttons on one line, whatever forms wrap them; a link among them is quiet.
const ACTIONS =
  'mt-2 flex flex-wrap items-center gap-2 [&_.actions]:contents [&_.link-button]:min-h-7 [&_.link-button]:text-[15px] [&_.link-button]:font-medium [&_.link-button]:text-ink-2 [&_.link-button]:no-underline [&_.link-button:hover]:text-primary [&_.link-button:hover]:underline [&_fieldset]:contents [&_form]:contents';
// The menu and the chevron; on a phone they start the row, so the menu's list opens rightward.
const SIDE =
  'flex items-center gap-2.5 justify-self-end phone:col-[2] phone:justify-self-start phone:[&_.more-menu-items]:right-auto phone:[&_.more-menu-items]:left-0';
// A prep item's ×: a small square that turns red when pointed at.
const REMOVE =
  'inline-grid size-7 min-h-7 min-w-7 cursor-pointer place-items-center rounded-sm border-0 bg-transparent text-meta hover:bg-danger-soft hover:text-danger';

/** The interviews, each with its prep, debrief, result and panel. */
export function Interviews({ v }: { v: ApplicationView }) {
  const { app, now, zone, open, primary, resultRound, links, prepRound } = v;
  return (
    <section className="card" aria-labelledby="interviews-heading">
      <div className="section-head">
        <h2 id="interviews-heading">Interviews</h2>
        {open && (
          <PanelButton panel="add-round" className="link-button">
            Add interview
          </PanelButton>
        )}
      </div>
      <FeedbackOutlet channel="rounds" className="mb-3" />
      {!app.rounds.length && <p className="empty">No interviews yet.</p>}
      {app.rounds.map((r) => {
        const prep = r.prepItems.filter((p) => p.kind === 'PREP'),
          gaps = r.prepItems.filter((p) => p.kind === 'GAP'),
          awaitingResult = r.status === 'SCHEDULED' && roundEnd(r) <= now,
          panelId = `round:${r.id}`,
          blockState = !r.scheduleBlock
            ? null
            : ['CANCELLED', 'SKIPPED'].includes(r.scheduleBlock.status)
              ? 'cancelled'
              : 'on';
        return (
          <article className={ROUND} id={`round-${r.id}`} key={r.id}>
            <div className={DATE_TILE} aria-hidden="true">
              <b className="block text-[18px] leading-[1.1]">
                {formatInTimeZone(r.scheduledStart, zone, 'd')}
              </b>
              <small className="block text-[11px] tracking-[0.06em] text-meta uppercase">
                {formatInTimeZone(r.scheduledStart, zone, 'MMM')}
              </small>
            </div>
            <div className="min-w-0">
              <h3 className="m-0 flex flex-wrap items-center gap-2 text-[17px]">
                {r.title}
                <span className={`pill${awaitingResult ? ' warning' : ''}`}>
                  {awaitingResult ? 'Result needed' : label(r.status)}
                </span>
              </h3>
              <p className={CONTEXT}>
                {typeText(r.type)}
                {r.aiPolicy !== 'UNKNOWN'
                  ? ` · ${aiPolicyLabel[r.aiPolicy]}`
                  : ''}{' '}
                · {interviewTime(r, zone)}
                {r.interviewers ? ` · With ${r.interviewers}` : ''}
                {r.location ? ` · ${r.location}` : ''}
                {blockState === 'on' && r.scheduleBlock && (
                  <>
                    {' · '}
                    <Link
                      className="link"
                      href={`/today?date=${dayKey(r.scheduleBlock.plannedStart, zone)}#block-${r.scheduleBlock.id}`}
                      prefetch={false}
                    >
                      On your schedule{' '}
                      {weekdayDate(dayKey(r.scheduleBlock.plannedStart, zone))}
                    </Link>
                  </>
                )}
                {blockState === 'cancelled' && ' · Schedule cancelled'}
                {!blockState &&
                  r.status === 'SCHEDULED' &&
                  ' · Not on your schedule'}
              </p>
              {r.meetingUrl && (
                <p className={CONTEXT}>
                  <ResourceLink url={r.meetingUrl}>Meeting link</ResourceLink>
                </p>
              )}
              {r.notes && <p className="learning-notes">{r.notes}</p>}
              {(r.outcomeNotes ||
                r.topicsAsked ||
                r.wentWell ||
                r.toImprove) && (
                <dl className="job-facts">
                  {[
                    ['How it went', r.outcomeNotes],
                    ['Topics asked', r.topicsAsked],
                    ['Went well', r.wentWell],
                    ['To improve', r.toImprove],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt className="muted">{k}</dt>
                        <dd className="learning-notes">{v}</dd>
                      </div>
                    ))}
                </dl>
              )}
              {/* WI-108: three questions after a completed interview. */}
              {r.status === 'COMPLETED' && (
                <>
                  <PanelButton
                    panel={`debrief-${r.id}`}
                    className="button secondary small mt-2"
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
              {(prep.length > 0 || gaps.length > 0) && (
                <div className="mt-2.5 grid gap-0.5">
                  {prep.length > 0 && (
                    <>
                      <h4 className={LIST_HEADING}>Preparation</h4>
                      <ul className="plain-list">
                        {prep.map((p) => (
                          <li
                            className={`prep-item${p.completed ? ' is-done' : ''}`}
                            key={p.id}
                          >
                            <PrepCheck
                              id={p.id}
                              completed={p.completed}
                              title={p.title}
                            >
                              {p.title}
                            </PrepCheck>
                            <PrepLink item={p} />
                            <ActionForm
                              action={deletePrepItemAction}
                              broadcast={`round-${r.id}`}
                              label={`Delete ${p.title}`}
                              className="inline-delete"
                            >
                              <input type="hidden" name="id" value={p.id} />
                              <button
                                className={REMOVE}
                                aria-label={`Delete ${p.title}`}
                              >
                                <X size={14} aria-hidden="true" />
                              </button>
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {gaps.length > 0 && (
                    <>
                      <h4 className={LIST_HEADING}>Weak areas to study</h4>
                      <ul className="plain-list">
                        {gaps.map((p) => (
                          <li
                            className={`prep-item${p.completed ? ' is-done' : ''}`}
                            key={p.id}
                          >
                            <PrepCheck
                              id={p.id}
                              completed={p.completed}
                              title={p.title}
                            >
                              {p.title}
                            </PrepCheck>
                            <PrepLink item={p} />
                            <ActionForm
                              action={deletePrepItemAction}
                              broadcast={`round-${r.id}`}
                              label={`Delete ${p.title}`}
                              className="inline-delete"
                            >
                              <input type="hidden" name="id" value={p.id} />
                              <button
                                className={REMOVE}
                                aria-label={`Delete ${p.title}`}
                              >
                                <X size={14} aria-hidden="true" />
                              </button>
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
              <FeedbackOutlet channel={`round-${r.id}`} />
              <div className={ACTIONS}>
                {prepRound?.id === r.id && <PrepTools v={v} />}
                {r.status === 'SCHEDULED' && !awaitingResult && (
                  <PanelButton
                    panel={panelId}
                    focus="prep"
                    className="button secondary small"
                  >
                    Add prep
                  </PanelButton>
                )}
                {awaitingResult && (
                  <PanelButton
                    panel={panelId}
                    focus="result"
                    className={
                      primary === 'log-result' && resultRound?.id === r.id
                        ? 'button'
                        : 'button secondary small'
                    }
                  >
                    Log the result
                  </PanelButton>
                )}
              </div>
            </div>
            <div className={SIDE}>
              {/* Prep, reschedule and the schedule block in one menu (WI-063). */}
              {r.status !== 'CANCELLED' && (
                <MoreMenu label={`More for ${r.title}`}>
                  {r.status === 'COMPLETED' && (
                    <PanelButton
                      panel={panelId}
                      focus="result"
                      className="button secondary small"
                    >
                      {r.outcomeNotes || r.toImprove
                        ? 'Edit reflection'
                        : 'Add reflection'}
                    </PanelButton>
                  )}
                  {r.status !== 'COMPLETED' && (
                    <PanelButton
                      panel={panelId}
                      focus="reschedule"
                      className="more-menu-item"
                    >
                      Reschedule
                    </PanelButton>
                  )}
                  {r.status === 'SCHEDULED' && blockState !== 'on' && (
                    <ScheduleInterviewForm
                      roundId={r.id}
                      name={r.title}
                      label={
                        blockState === 'cancelled'
                          ? 'Add back to schedule'
                          : 'Add to schedule'
                      }
                    />
                  )}
                  <PanelButton
                    panel={panelId}
                    focus="edit"
                    className="more-menu-item"
                  >
                    Edit details
                  </PanelButton>
                </MoreMenu>
              )}
              <PanelButton
                panel={panelId}
                data-part="details"
                className={cn(ROW_DETAILS, 'no-underline')}
                aria-label={`Details: ${r.title}`}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </PanelButton>
            </div>
            <SidePanel id={panelId} title={r.title}>
              <p className="muted">
                {typeText(r.type)} · {interviewTime(r, zone)}
              </p>
              {r.status !== 'CANCELLED' && (
                <div className="panel-section">
                  <h3 data-panel-focus="result" tabIndex={-1}>
                    {r.status === 'COMPLETED' ? 'Reflection' : 'Log the result'}
                  </h3>
                  <ResultForm round={r} stage={app.stage} />
                </div>
              )}
              <div className="panel-section">
                <h3 data-panel-focus="prep" tabIndex={-1}>
                  Add prep item
                </h3>
                <PrepForm roundId={r.id} kind="PREP" links={links} />
              </div>
              <div className="panel-section">
                <h3 data-panel-focus="gap" tabIndex={-1}>
                  Add weak area
                </h3>
                <PrepForm roundId={r.id} kind="GAP" links={links} />
              </div>
              {r.status !== 'COMPLETED' && (
                <div className="panel-section">
                  <h3 data-panel-focus="reschedule" tabIndex={-1}>
                    Reschedule
                  </h3>
                  <RescheduleForm round={r} />
                </div>
              )}
              <div className="panel-section">
                <h3 data-panel-focus="edit" tabIndex={-1}>
                  Edit details
                </h3>
                <RoundDetailsForm round={r} />
              </div>
              <div className="panel-danger">
                <ConfirmDelete
                  action={deleteRoundAction}
                  id={r.id}
                  label="Delete interview"
                  question={`Delete the ${r.title} interview and its prep? This cannot be undone.`}
                  broadcast="rounds"
                />
              </div>
            </SidePanel>
          </article>
        );
      })}
      {open && (
        <SidePanel id="add-round" title="Add interview" variant="modal">
          <RoundForm applicationId={app.id} zone={zone} />
        </SidePanel>
      )}
    </section>
  );
}
