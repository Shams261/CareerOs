import Link from 'next/link';
import { confidenceWord } from '@/features/dsa/words';
import { MoreMenu } from '@/components/more-menu';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  removeProblemAction,
  unhideProblemAction,
} from '@/features/deletes/actions';
import { notFound } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { formatInTimeZone } from 'date-fns-tz';
import { ExternalLink, ArrowLeft, ArrowRight } from 'lucide-react';
import { areaGate, areaOffTitle } from '@/features/areas/gate';
import { areasOf } from '@/features/areas/domain';
import { InterviewMentions } from '@/features/jobs/summary';
import {
  ProblemForm,
  RemoveProblemForm,
  RevisionForm,
} from '@/features/dsa/forms';
import { AttemptForm } from '@/features/dsa/attempt-form';
import {
  ladderLine,
  ladderState,
  problemNoteLine,
  sessionServes,
  solvedText,
} from '@/features/dsa/domain';
import { RevisionLadder } from '@/features/dsa/ladder';
import { resourceUrl } from '@/lib/validation';
import { dayKey, shortDate } from '@/lib/time';
import { traceForTopic } from '@/features/drills/trace';
import { WatchItRun } from '@/features/drills/watch-it-run';
import { StudyPrompt } from '@/features/roadmap/study-prompt';
import {
  DEFAULT_SCENARIOS,
  type Reference,
  type Scenario,
} from '@/features/roadmap/domain';
import {
  finishedSession,
  problemName,
  problemPage,
} from '@/features/dsa/page-data';
import { QuickAttempt } from '@/features/quicklog/quick-attempt';
import { StartTarget } from '@/features/quicklog/start-button';
import { AddToWeek } from '@/features/week/add-form';
import { Disclosure } from '@/components/disclosure';
import { PHASE_LABEL, patternLabel } from '@/features/dsa/manifest';
import { PRACTICE_PILL } from '@/features/dsa/classes';
import { inPractice } from '@/lib/item-href';
import { ScheduleTargetForm } from '@/features/schedule/target-form';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  CARD_FLAT,
  EYEBROW,
  ITEM_LINKS,
  JOB_FACTS,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  MUTED,
  PAGE_HEAD_ACTIONS,
  PAGE_HEAD_PROBLEM,
  PLAIN_LIST,
  SECTION_HEAD,
  STATUS_LINE,
  pillClass,
  ui,
} from '@/components/ui/classes';
import { PAGE_HEAD_BUTTONS } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
/** The tab names the problem; an id that is not the owner's answers 404 (WI-090). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Practice off (WI-154): the tab says so, and nothing is read.
  const gate = await areaGate('practice');
  if (gate.off) return areaOffTitle('practice');
  const user = gate.user,
    { id } = await params;
  const p = await problemName(user, id);
  if (!p) notFound();
  return { title: `${p.title} · Practice` };
}

const tone = { RED: 'danger', YELLOW: 'warning', GREEN: 'success' } as const;

// An attempt: when, then what happened; on a phone the date sits over it.
const ATTEMPT_ROW =
  'grid grid-cols-[160px_minmax(0,1fr)] gap-x-5 gap-y-0.5 border-t border-t-divider px-0 py-3 text-[14px] first:[border-top:0] phone:grid-cols-[1fr]';
const ATTEMPT_NOTE = ui(MUTED, 'mt-0.5 block');

export default async function Problem({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; block?: string }>;
}) {
  // Practice off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const user = gate.user,
    { id } = await params,
    { from, block: finishedBlock } = await searchParams,
    now = new Date();
  const page = await problemPage(user, id, from, now);
  if (!page) notFound();
  // Focus sends the owner here after a session for this problem (WI-149).
  const finished = await finishedSession(user, finishedBlock, id);
  const { p, topics, origin, running, imported } = page;
  const date = (d: Date | null) =>
    d ? formatInTimeZone(d, user.timezone, 'd MMM yyyy · HH:mm') : 'Not yet';
  const legacy = p.attemptsCount - p.attempts.length;
  // The running session's minutes only when it is this problem's time (WI-154).
  const defaultMinutes =
    running && sessionServes(running, p.id)
      ? Math.max(1, Math.round((+now - +running.startedAt) / 60000))
      : null;
  const validUrl = resourceUrl.safeParse(p.problemUrl).success;
  // The revision fact is the ladder's line (WI-094): "Revision 1 of 3 · Due today",
  // "2 of 3 · Nov 7 · missed 1", "Revised 3 of 3", or Not started.
  const today = dayKey(now, user.timezone);
  const ladder = ladderState(p, today);
  const revisionFact = ladderLine(ladder, shortDate) ?? 'Not started';
  const note = problemNoteLine(p.notes);
  // While the DSA curriculum is shown in Practice (WI-147) there is no roadmap week to go
  // back to: the way back is the problem's phase and pattern in Practice.
  const back =
    origin && !inPractice(origin)
      ? `/roadmap/${origin.roadmapId}?section=${encodeURIComponent(origin.section)}&show=all#item-${origin.id}`
      : null;
  const home = p.phase
    ? `/dsa?phase=${p.phase.toLowerCase()}#p-${p.topicId}`
    : '/dsa';
  const attempt = (
    <section className={CARD} aria-labelledby="attempt-heading">
      <h2 id="attempt-heading">How did it go?</h2>
      {/* One press saves the attempt (WI-149); the detailed form stays one link away. */}
      <QuickAttempt
        problemId={p.id}
        requestId={randomUUID()}
        finished={finished}
      />
      <Disclosure variant="link" label="Add details" className="mt-3">
        <AttemptForm
          problemId={p.id}
          requestId={randomUUID()}
          defaultMinutes={defaultMinutes}
        />
      </Disclosure>
      {origin && from && back && (
        <p className={ui(STATUS_LINE, 'mt-4')}>
          <Link prefetch={false} {...linkProps()} href={back!}>
            <ArrowLeft size={14} aria-hidden="true" /> Back to {origin.title}
          </Link>
        </p>
      )}
    </section>
  );
  return (
    <>
      {origin && from && back ? (
        <Link prefetch={false} {...linkProps()} href={back}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to {origin.title} on
          the roadmap
        </Link>
      ) : (
        <Link prefetch={false} {...linkProps()} href={home}>
          <ArrowLeft size={14} aria-hidden="true" /> Practice
        </Link>
      )}
      {p.hiddenAt && (
        <div className={ui(STATUS_LINE, 'mt-4')} role="status">
          <span>Hidden from Practice and revisions.</span>
          <ActionForm
            action={unhideProblemAction}
            label="Show this problem again"
          >
            <input type="hidden" name="id" value={p.id} />
            <Button variant="secondary" size="small">
              Show again
            </Button>
          </ActionForm>
        </div>
      )}
      <p className={ui(EYEBROW, 'mt-4')} data-ui="eyebrow">
        {p.phase ? `${PHASE_LABEL[p.phase]} · ` : ''}
        {patternLabel(p.topic.name)} · {p.platform} ·{' '}
        {p.difficulty.toLowerCase()}
        {p.techniques.map((t) => ` · ${t}`).join('')}
        {!p.phase && note.list === 'core' && ' · core'}
        {!p.phase && note.list === 'more' && ' · more practice'}
      </p>
      <div
        className={ui(PAGE_HEAD_PROBLEM, PAGE_HEAD_BUTTONS)}
        data-ui="page-head"
      >
        <h1>{p.title}</h1>
        {/* The less-used actions in one ⋯ beside the link (WI-093): Edit problem, Change
            revision date, Hide or Delete, each in a modal. */}
        <div className={PAGE_HEAD_ACTIONS}>
          {!p.hiddenAt && !running && (
            <StartTarget target={`problem:${p.id}`} title={p.title} />
          )}
          {validUrl && (
            <a
              {...buttonProps({ variant: 'secondary' })}
              href={p.problemUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={16} aria-hidden="true" /> Open on {p.platform}
            </a>
          )}
          {/* One of this week's goals in one press (WI-152): to practise, or to solve alone. */}
          {!p.hiddenAt && (
            <AddToWeek target={`problem:${p.id}`} title={p.title} problem />
          )}
          <MoreMenu label={`More for ${p.title}`}>
            {!p.hiddenAt && (
              <PanelButton panel="problem-schedule" className={MENU_ITEM}>
                Schedule
              </PanelButton>
            )}
            <PanelButton panel="problem-edit" className={MENU_ITEM}>
              Edit problem
            </PanelButton>
            {ladder.step && (
              <PanelButton panel="problem-revision" className={MENU_ITEM}>
                Change revision date
              </PanelButton>
            )}
            {!p.hiddenAt && (
              <PanelButton panel="problem-remove" className={MENU_ITEM_DANGER}>
                {imported ? 'Hide problem' : 'Delete problem'}
              </PanelButton>
            )}
          </MoreMenu>
        </div>
      </div>
      {!p.hiddenAt && (
        <SidePanel
          id="problem-schedule"
          title={`Schedule ${p.title}`}
          variant="modal"
        >
          <ScheduleTargetForm
            target={`problem:${p.id}`}
            title={p.title}
            day={today}
          />
        </SidePanel>
      )}
      <SidePanel id="problem-edit" title="Edit problem" variant="modal">
        <ProblemForm problem={p} topics={topics} inPanel />
      </SidePanel>
      {ladder.step && (
        <SidePanel
          id="problem-revision"
          title="Change revision date"
          variant="modal"
        >
          <RevisionForm problem={p} inPanel today={today} />
        </SidePanel>
      )}
      {!p.hiddenAt && (
        <SidePanel
          id="problem-remove"
          title={imported ? 'Hide problem' : 'Delete problem'}
          variant="modal"
        >
          <RemoveProblemForm
            action={removeProblemAction}
            id={p.id}
            label={imported ? 'Hide problem' : 'Delete problem'}
            question={
              imported
                ? `Hide ${p.title} from Practice and revisions? Its attempts stay, and Show again brings it back.`
                : `Delete ${p.title} and its ${p.attemptsCount} attempt${p.attemptsCount === 1 ? '' : 's'}? This cannot be undone.`
            }
          />
        </SidePanel>
      )}
      <dl data-facts className={ui(JOB_FACTS, 'mb-3 pb-1 [border-bottom:0]')}>
        <div>
          <dt className={MUTED}>Confidence</dt>
          <dd>
            <span
              className={pillClass(
                p.attemptsCount ? tone[p.confidence] : null,
                PRACTICE_PILL,
              )}
            >
              {p.attemptsCount ? confidenceWord(p.confidence) : 'Unattempted'}
            </span>
          </dd>
        </div>
        <div>
          <dt className={MUTED}>Revision</dt>
          <dd
            className={
              ladder.state === 'due' ? 'font-semibold text-warning-text' : ''
            }
          >
            {revisionFact}
            {p.revisionManual ? ' (set by hand)' : ''}
          </dd>
        </div>
        <div>
          <dt className={MUTED}>Attempts</dt>
          <dd>{p.attemptsCount}</dd>
        </div>
        <div>
          <dt className={MUTED}>Last attempt</dt>
          <dd>{date(p.lastAttemptedAt)}</dd>
        </div>
      </dl>
      {p.attemptsCount > 0 && (
        <RevisionLadder problemId={p.id} ladder={ladder} today={today} />
      )}
      {/* The attempts sit under their ladder (WI-141): the revision steps and what happened
          at each are read together; with none yet the form below says enough. */}
      {p.attemptsCount > 0 && (
        <section className={CARD_FLAT} aria-labelledby="history-heading">
          <div className={SECTION_HEAD} data-ui="section-head">
            <h2 id="history-heading">
              Attempts <span className={MUTED}>· {p.attemptsCount}</span>
            </h2>
          </div>
          {legacy > 0 && (
            <p className={MUTED}>
              {legacy} earlier attempt{legacy === 1 ? '' : 's'} without details.
            </p>
          )}
          {!p.attempts.length && <p className={MUTED}>No attempts yet.</p>}
          <ol className={PLAIN_LIST}>
            {p.attempts.map((a) => (
              <li className={ATTEMPT_ROW} key={a.id}>
                <span className="text-[13px] text-meta tabular-nums">
                  {date(a.attemptedAt)}
                </span>
                <span>
                  <span
                    className={pillClass(
                      tone[a.confidenceAfter],
                      PRACTICE_PILL,
                    )}
                  >
                    {confidenceWord(a.confidenceAfter)}
                  </span>{' '}
                  {solvedText[a.solvedIndependently]}
                  {a.durationMinutes ? ` · ${a.durationMinutes} min` : ''}
                  {a.actualSessionId ? ' · during a recorded session' : ''}
                  {a.mistake && (
                    <span className={ATTEMPT_NOTE}>Missed: {a.mistake}</span>
                  )}
                  {a.notes && <span className={ATTEMPT_NOTE}>{a.notes}</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {note.line && <p className={ui(MUTED, 'mb-5')}>{note.line}</p>}
      {p.resources.length > 0 && (
        <p className={ui(ITEM_LINKS, 'mb-5')}>
          {p.resources.map((r) => (
            <a
              key={r.id}
              {...linkProps()}
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {r.title}
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          ))}
        </p>
      )}
      {/* From the roadmap the owner comes to study first, so Study leads and the form
          follows; from the list the form leads (WI-091). */}
      {!(origin && from) && attempt}
      {origin && (
        <section
          // The roadmap's tool card keeps to a column's width here (WI-095).
          className={ui(
            CARD_FLAT,
            '[&_[data-ui~=pane-tool][data-ui~=is-prompt]]:mt-1 [&_[data-ui~=pane-tool][data-ui~=is-prompt]]:max-w-[480px]',
          )}
          aria-labelledby="study-heading"
        >
          <div className={SECTION_HEAD} data-ui="section-head">
            <h2 id="study-heading">Study</h2>
            {back && (
              <Link prefetch={false} {...linkProps()} href={back}>
                Open in the roadmap <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
          {/* The roadmap's tool card, here too (WI-095): copying is the card's action, the
              scenario a setting under it. */}
          <StudyPrompt
            card
            title="Copy the study prompt"
            roadmap={{ title: origin.roadmap.title }}
            template={origin.roadmap.promptTemplate}
            scenarios={
              (origin.roadmap.scenarios as Scenario[] | null)?.length
                ? (origin.roadmap.scenarios as Scenario[])
                : DEFAULT_SCENARIOS
            }
            storageKey={`silsila-scenario:${origin.roadmapId}`}
            item={{
              title: origin.title,
              section: origin.section,
              scope: origin.scope,
              checkpoint: origin.checkpoint,
              priority: origin.priority,
              estimateMinutes: origin.estimateMinutes,
              references: origin.references as Reference[] | null,
              notes: origin.notes,
              url: origin.url,
            }}
          />
        </section>
      )}
      {origin && from && attempt}
      {traceForTopic(p.topic.name) && (
        <WatchItRun kind={traceForTopic(p.topic.name)!} />
      )}
      {/* Jobs off (WI-154): its mentions are neither read nor linked to. */}
      {areasOf(user).jobs && (
        <InterviewMentions userId={user.id} dsaProblemId={p.id} />
      )}
    </>
  );
}
