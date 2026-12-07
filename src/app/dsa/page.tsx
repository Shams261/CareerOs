import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { areaGate } from '@/features/areas/gate';
import { dsaSnapshot } from '@/features/dsa/service';
import {
  ladderLine,
  ladderState,
  STATUS_FILTERS,
  type StatusFilter,
  confidenceWord,
} from '@/features/dsa/domain';
import {
  chooseView,
  LEVELS,
  practiceWorkspace,
  recalls,
  VIEW_LABEL,
  VIEWS,
  viewOfTarget,
  type Level,
  type View,
} from '@/features/dsa/workspace';
import { recommend, relevantDue } from '@/features/dsa/recommend';
import {
  PHASE_LABEL,
  PHASE_PURPOSE,
  lessonOrder,
  patternLabel,
  patternMeta,
  type Phase,
} from '@/features/dsa/manifest';
import {
  PRACTICE_PILL,
  PROBLEM_LINK,
  PROBLEM_TITLE,
} from '@/features/dsa/classes';
import { PhaseTabs } from '@/features/dsa/phase-tabs';
import { TopicForm, ProblemForm } from '@/features/dsa/forms';
import { LibraryFilters } from '@/features/dsa/library-filters';
import { PatternGroups, type Group } from '@/features/dsa/pattern-groups';
import { PendingRegion } from '@/components/pending-region';
import { StartTarget } from '@/features/quicklog/start-button';
import { runningSession } from '@/features/execution/page-data';
import { ActionForm } from '@/components/action-form';
import { makeCurrentAction } from '@/features/dsa/actions';
import { Disclosure } from '@/components/disclosure';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { UtilityMenu } from '@/components/utility-menu';
import { dayKey, hhmm } from '@/lib/time';
import { recordedText } from '@/features/schedule/row';
import { cn } from '@/lib/utils';
import { resourceUrl } from '@/lib/validation';
import { formatInTimeZone } from 'date-fns-tz';
import {
  practiceDay,
  practiceLessons,
  solvedIndependently,
} from '@/features/dsa/page-data';
import { buttonProps } from '@/components/ui/button-class';
import {
  CARD,
  CARD_FLAT,
  EYEBROW,
  MUTED,
  PAGE_HEAD_ACTIONS_PRACTICE,
  PAGE_HEAD_PRACTICE,
  PLAIN_LIST,
  PRACTICE_FACTS,
  SECTION_HEAD,
  SETUP_CARD,
  TODAY_UTIL,
  pillClass,
  ui,
} from '@/components/ui/classes';
import { PAGE_HEAD_BUTTONS } from '@/components/ui/classes';
export const metadata = { title: 'Practice' };

const tone = { RED: 'danger', YELLOW: 'warning', GREEN: 'success' } as const;
const PHASE_OF: Record<Exclude<View, 'all'>, Phase> = {
  essentials: 'ESSENTIALS',
  variations: 'VARIATIONS',
  advanced: 'ADVANCED',
};
/** A lesson's role in the owner's words. */
const ROLE_LABEL: Record<string, string> = {
  CONCEPT: 'Concept',
  EXPLANATION: 'Explanation',
  EXERCISE: 'Exercise',
  REVISION: 'Drill',
  RESOURCE: 'Reading',
};
// A row of the Due for revision panel: the name, its chips, then a meta line under the name.
// On a phone the chips go under each other at the row's end.
const DUE_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-5 gap-y-0.5 border-t border-t-divider px-0 py-3 first:[border-top:0] phone:grid-cols-[minmax(0,1fr)_auto]';
const DUE_PILL = `${PRACTICE_PILL} phone:col-start-2 phone:row-start-2 phone:justify-self-end`;
const DUE_DATE =
  'min-w-14 text-right text-[13px] whitespace-nowrap text-meta tabular-nums';
const ROW_META = ui(MUTED, 'col-start-1 text-[13px]');
// A row of the Topics panel: the name wraps, and its actions sit under it from the left; an
// open Edit form takes the row's whole width.
const TOPIC_ROW =
  'grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-0.5 border-t border-t-divider px-0 py-3 first:[border-top:0]';
const TOPIC_ACTIONS =
  'flex flex-wrap items-center justify-start gap-x-4 gap-y-2 [&_[data-ui~=disclosure-panel]]:col-[1/-1] [&_[data-ui~=disclosure-panel]]:basis-full [&>[data-ui~=disclosure]]:contents';
const dayLabel = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'd MMM');

export default async function Dsa({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  // Practice off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const user = gate.user,
    query = await searchParams,
    now = new Date(),
    day = dayKey(now, user.timezone);
  const { problems, topics, currentTopic } = await dsaSnapshot(user);
  const [curriculum, solvedIds, running, dayWork] = await Promise.all([
    practiceLessons(user),
    solvedIndependently(user),
    runningSession(user),
    practiceDay(user, now),
  ]);
  const lessons = (curriculum?.items ?? []).map((l) => ({
    ...l,
    role: l.practiceRole!,
    topicId: l.dsaTopicId,
    ordering: lessonOrder(l.slug, l.ordering),
  }));
  const practiced = problems.filter((p) => p.attemptsCount > 0);
  const q = (query.q ?? '').trim();
  const status: StatusFilter =
    query.status && Object.hasOwn(STATUS_FILTERS, query.status)
      ? (query.status as StatusFilter)
      : '';
  const level = (LEVELS as readonly string[]).includes(query.level ?? '')
    ? (query.level as Level)
    : '';
  const scope = query.scope === 'all' ? 'all' : 'phase';
  const phased = problems.some((p) => p.phase) || lessons.length > 0;
  const bank = {
    problems,
    topics,
    lessons,
    solved: new Set(solvedIds),
    currentTopicId: currentTopic?.id ?? null,
    day,
  };
  // The whole bank first (WI-152): what is due and what comes next do not depend on a tab,
  // and the page opens on the phase the recommended work is in.
  const whole = practiceWorkspace({ ...bank, view: 'all' });
  const offer = (next: typeof whole.next) =>
    recommend({
      blocks: dayWork.blocks,
      untimed: dayWork.untimed,
      due: relevantDue(
        whole.due,
        whole.next?.topic.id ?? currentTopic?.id ?? null,
      ),
      next,
    });
  const view = chooseView(
    query.phase,
    viewOfTarget(offer(whole.next), bank),
    phased,
  );
  // The view model (WI-147): counts over whole phases, rows under the filters, the next
  // lesson or problem of the open phase, and what is due today across every phase.
  const ws = practiceWorkspace({
    ...bank,
    view,
    q,
    scope,
    status,
    level,
  });
  const filtering = ws.filtering;
  const nextAction = ws.next ?? whole.next;
  // The one recommendation: an unfinished session, what is planned today, due recall, then
  // the next lesson or problem (of the open phase while it has one).
  const rec = offer(nextAction);
  const workingTopic = nextAction?.topic ?? currentTopic;
  const queue = ws.due.problems;
  const dueCount = queue.length + ws.due.lessons.length;
  // Filters and the search travel with a phase link; the phase itself is the link's own.
  const carry = new URLSearchParams();
  if (q) carry.set('q', q);
  if (status) carry.set('status', status);
  if (level) carry.set('level', level);
  if (scope === 'all') carry.set('scope', 'all');
  const viewHref = (v: View, hash = '') => {
    const p = new URLSearchParams(carry);
    p.set('phase', v);
    return `/dsa?${p.toString()}${hash}`;
  };
  const row = (p: (typeof problems)[number]) => {
    const ladder = ladderState(p, day);
    return {
      id: p.id,
      title: p.title,
      more: !phased && /More practice/.test(p.notes ?? ''),
      difficulty: p.difficulty,
      url: resourceUrl.safeParse(p.problemUrl).success ? p.problemUrl : null,
      platform: p.platform,
      confidence: p.confidence,
      attempted: p.attemptsCount > 0,
      ladder:
        ladder.state === 'due' ||
        ladder.state === 'upcoming' ||
        ladder.state === 'finished'
          ? {
              state: ladder.state,
              text: ladderLine(ladder, dayLabel)!,
              missed: ladder.missed.length > 0,
            }
          : null,
      // Rows of several phases share a list only in the whole-bank view.
      phase: phased && ws.whole && p.phase ? PHASE_LABEL[p.phase] : null,
      techniques: p.techniques,
    };
  };
  const groups: Group[] = ws.groups.map((g) => {
    const platforms = new Set(g.rows.map((p) => p.platform.trim()));
    return {
      id: g.topic.id,
      name: g.label,
      // Named once on the band when every problem of the pattern shares it (WI-093).
      platform:
        platforms.size === 1 && g.rows[0].platform.trim()
          ? g.rows[0].platform.trim()
          : null,
      current: g.topic.id === currentTopic?.id,
      attempted: g.attempted,
      due: g.due,
      rows: g.rows.map(row),
      ...(phased
        ? {
            total: g.total,
            solved: g.solved,
            about: g.about,
            prerequisites: g.prerequisites
              .filter((p) => p.topicId)
              .map((p) => ({
                label: p.label,
                // In this view when the pattern is listed here, else in Essentials.
                href: ws.groups.some((x) => x.topic.id === p.topicId)
                  ? `#p-${p.topicId}`
                  : viewHref('essentials', `#p-${p.topicId}`),
              })),
            learn: g.learn.map((l) => ({
              id: l.id,
              title: l.title,
              href: `/dsa/learn/${l.id}`,
              status: l.status,
              kind: ROLE_LABEL[l.role] ?? 'Lesson',
              minutes: l.estimateMinutes,
              due:
                recalls(l.role) &&
                l.status === 'DONE' &&
                !!l.nextRevisionAt &&
                l.nextRevisionAt.toISOString().slice(0, 10) <= day,
            })),
            fundamentals: g.fundamentals
              ? {
                  label: g.fundamentals.label,
                  href: viewHref(
                    g.fundamentals.view,
                    `#p-${g.fundamentals.topicId}`,
                  ),
                  done: g.fundamentals.done,
                  total: g.fundamentals.total,
                }
              : null,
          }
        : {}),
    };
  });
  if (ws.needsClassification.length)
    groups.unshift({
      id: 'needs-classification',
      name: 'Needs classification',
      platform: null,
      current: false,
      attempted: ws.needsClassification.filter((p) => p.attemptsCount > 0)
        .length,
      due: 0,
      rows: ws.needsClassification.map(row),
    });
  const openIds = groups
    .filter(
      (g) =>
        filtering ||
        g.id === (workingTopic?.id ?? currentTopic?.id) ||
        g.id === 'needs-classification',
    )
    .map((g) => g.id);
  // Nothing current and nothing due: open the first pattern so there is a place to start.
  if (!openIds.length && groups.length) openIds.push(groups[0].id);
  const active = ws.phase ? ws.phases[ws.phase] : null;
  const tabs = VIEWS.map((v) => ({
    view: v,
    label: VIEW_LABEL[v],
    count:
      v === 'all'
        ? `${problems.length} problems`
        : `${ws.phases[PHASE_OF[v]].solved} of ${ws.phases[PHASE_OF[v]].total} solved`,
    href: viewHref(v),
  }));
  const recHref = rec
    ? rec.kind === 'lesson'
      ? `/dsa/learn/${rec.id}`
      : `/dsa/${rec.id}`
    : null;
  // A session running on something else: Practice offers no second Start.
  const busyElsewhere = !!running && !rec?.running;
  const recEyebrow = !rec
    ? ''
    : rec.reason === 'unfinished'
      ? rec.running
        ? 'Continue · session running'
        : // Paused, as the running card says it (WI-154), even under a minute.
          `Paused · ${recordedText(rec.recorded)} so far`
      : rec.reason === 'planned'
        ? rec.start
          ? `Planned today · ${hhmm(rec.start, user.timezone)}`
          : 'Planned today'
        : rec.reason === 'due'
          ? `Due for recall${dueCount > 1 ? ` · 1 of ${dueCount}` : ''}`
          : workingTopic
            ? `Next · ${patternLabel(workingTopic.name)}`
            : 'Next';
  const counts = (items: typeof problems) =>
    (['GREEN', 'YELLOW', 'RED'] as const)
      .map((c) => [items.filter((p) => p.confidence === c).length, c] as const)
      .filter(([n]) => n > 0)
      .map(([n, c]) => `${n} ${confidenceWord(c)}`)
      .join(' · ');
  return (
    <>
      <div
        className={ui(PAGE_HEAD_PRACTICE, PAGE_HEAD_BUTTONS)}
        data-ui="page-head practice-head"
      >
        <h1>Practice</h1>
        {topics.length > 0 && (
          <div className={PAGE_HEAD_ACTIONS_PRACTICE}>
            {/* One cluster at the right, the primary last (WI-093). Topics and the quiz sit
                in More; on a phone Add a problem joins them and the primary takes its own
                row under the title. */}
            <UtilityMenu>
              <PanelButton
                panel="topics"
                {...buttonProps(
                  { variant: 'link', hook: 'today-util' },
                  TODAY_UTIL,
                )}
              >
                Topics
              </PanelButton>
              {problems.length >= 4 && (
                <Link
                  {...buttonProps(
                    { variant: 'link', hook: 'today-util' },
                    TODAY_UTIL,
                  )}
                  href="/dsa/drill"
                  prefetch={false}
                >
                  Pattern quiz
                </Link>
              )}
              <PanelButton
                panel="add-problem"
                {...buttonProps(
                  { variant: 'link', hook: 'today-util' },
                  TODAY_UTIL,
                  'hidden phone:flex',
                )}
              >
                Add a problem
              </PanelButton>
            </UtilityMenu>
            <PanelButton
              panel="add-problem"
              {...buttonProps({ variant: 'secondary' }, 'phone:hidden')}
            >
              Add a problem
            </PanelButton>
          </div>
        )}
      </div>
      {topics.length > 0 && (
        <SidePanel id="add-problem" title="Add a problem" variant="modal">
          {/* The topic defaults to the working one (WI-095). */}
          <ProblemForm
            topics={topics}
            currentId={currentTopic?.id ?? workingTopic?.id}
            phase={phased ? (ws.phase ?? '') : undefined}
            inPanel
          />
        </SidePanel>
      )}
      {!topics.length ? (
        <section className={SETUP_CARD} aria-labelledby="setup-heading">
          <RumiPose pose="thinking" size={104} className="mb-3.5 block" />
          <p className={EYEBROW}>Start here</p>
          <h2 id="setup-heading">Practice is organised by topic.</h2>
          <p>
            Add the topic you are working on now. Problems and revisions hang
            off it.
          </p>
          <TopicForm compact />
        </section>
      ) : (
        <>
          {phased && <PhaseTabs tabs={tabs} current={view} />}
          {/* One recommendation (WI-152): an unfinished session, what is planned for today,
              recall that is due, then the next lesson or problem. One Start, here. */}
          {rec && recHref && (
            <section
              className={ui(
                CARD,
                'mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 p-4',
              )}
              aria-label="Next in Practice"
              id="due-today-heading"
            >
              <div className="min-w-0 flex-1 basis-64">
                <p className={ui(EYEBROW, 'm-0')}>{recEyebrow}</p>
                <Link
                  className="mt-1 block text-[1.1rem] font-semibold text-ink no-underline hover:underline"
                  href={recHref}
                  prefetch={false}
                >
                  {rec.kind === 'lesson' ? 'Lesson' : 'Problem'} · {rec.title}
                </Link>
              </div>
              {rec.reason === 'unfinished' && rec.blockId ? (
                <Link
                  {...buttonProps({})}
                  href={`/focus?block=${rec.blockId}`}
                  prefetch={false}
                >
                  {rec.running ? 'Open the session' : 'Resume'}
                </Link>
              ) : (
                !busyElsewhere && (
                  <StartTarget
                    target={`${rec.kind}:${rec.id}`}
                    title={rec.title}
                  />
                )
              )}
            </section>
          )}
          {/* One facts line. Since WI-150 it holds the phase's progress, its lessons and what
              is due; the week's counts live on Progress. The progress is counted over every
              active problem of the phase, whatever the filters (WI-147). */}
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className={ui(PRACTICE_FACTS, 'm-0')} data-ui="practice-facts">
              {active ? (
                <>
                  <span>
                    <b>
                      {active.solved} of {active.total} solved independently
                    </b>
                  </span>
                  {active.lessons > 0 && (
                    <span>
                      {active.lessonsDone} of {active.lessons} lessons done
                    </span>
                  )}
                </>
              ) : (
                <span>
                  {problems.length} problem{problems.length === 1 ? '' : 's'}
                  {phased && ` · ${ws.totals.solved} solved independently`}
                </span>
              )}
              {dueCount > 0 && (
                <span>
                  <PanelButton
                    panel="revision-queue"
                    {...buttonProps(
                      { variant: 'link' },
                      'text-[length:inherit] font-semibold',
                    )}
                  >
                    {dueCount} due for revision{' '}
                    <ArrowRight size={14} aria-hidden="true" />
                  </PanelButton>
                </span>
              )}
            </p>
            {/* Rumi beside the facts (WI-113): revision cards while something is due. */}
            <RumiPose
              pose={dueCount ? 'revision-cards' : 'working'}
              size={56}
            />
          </div>
          <SidePanel
            id="revision-queue"
            title={`Due for revision · ${dueCount}`}
          >
            <ol className={PLAIN_LIST}>
              {queue.map((p) => {
                const ladder = ladderState(p, day);
                return (
                  <li className={DUE_ROW} key={p.id}>
                    <Link
                      prefetch={false}
                      className={PROBLEM_LINK}
                      href={`/dsa/${p.id}`}
                    >
                      {p.title}
                    </Link>
                    <span className={pillClass(tone[p.confidence], DUE_PILL)}>
                      {confidenceWord(p.confidence)}
                    </span>
                    <span className={DUE_DATE}>
                      <span className={pillClass('warning', DUE_PILL)}>
                        {ladderLine(ladder, dayLabel) ?? 'Due today'}
                      </span>
                    </span>
                    <span className={ROW_META}>
                      {patternLabel(p.topic.name)} · {p.platform} ·{' '}
                      {p.difficulty.toLowerCase()}
                      {p.phase ? ` · ${PHASE_LABEL[p.phase]}` : ''}
                    </span>
                  </li>
                );
              })}
              {ws.due.lessons.map((l) => (
                <li className={DUE_ROW} key={l.id}>
                  <Link
                    prefetch={false}
                    className={PROBLEM_LINK}
                    href={`/dsa/learn/${l.id}`}
                  >
                    {l.title}
                  </Link>
                  <span className={pillClass('warning', DUE_PILL)}>
                    Revise today
                  </span>
                  <span className={ROW_META}>
                    {ROLE_LABEL[l.role] ?? 'Lesson'}
                  </span>
                </li>
              ))}
            </ol>
          </SidePanel>
          <PendingRegion
            as="section"
            className={CARD_FLAT}
            id="library"
            aria-labelledby="library-heading"
          >
            <div className={SECTION_HEAD} data-ui="section-head">
              <h2 id="library-heading">
                {phased ? VIEW_LABEL[view] : 'All problems'}
                {filtering && (
                  <span className={MUTED}>
                    {' '}
                    · {ws.shown} of {ws.listed}
                    {ws.whole && view !== 'all' ? ' in all phases' : ''}
                  </span>
                )}
              </h2>
            </div>
            {problems.length > 8 && (
              <Disclosure
                variant="link"
                label="Search and filter"
                defaultOpen={filtering}
                className="mb-3"
              >
                <LibraryFilters
                  q={q}
                  status={status}
                  level={level}
                  scope={scope}
                  phaseName={phased && view !== 'all' ? VIEW_LABEL[view] : null}
                />
              </Disclosure>
            )}
            {ws.phase && !filtering && (
              <p className="mt-0 mb-4 text-[0.92rem] text-ink-2">
                {PHASE_PURPOSE[ws.phase]}
              </p>
            )}
            {!problems.length && !lessons.length && (
              <p className={MUTED}>
                No problems yet. Add the first one with the button above, or
                import a roadmap.
              </p>
            )}
            {groups.length > 0 && (
              <PatternGroups
                key={`${view}|${q}|${scope}|${status}|${level}|${currentTopic?.id ?? ''}`}
                groups={groups}
                openIds={openIds}
              />
            )}
            {!groups.length && problems.length > 0 && (
              <p className={MUTED}>
                {filtering
                  ? 'No matching problems.'
                  : 'Nothing in this phase yet.'}
              </p>
            )}
          </PendingRegion>
          <SidePanel id="topics" title={`Topics · ${topics.length}`}>
            <Disclosure variant="link" label="Add a topic">
              <TopicForm />
            </Disclosure>
            <ol className={PLAIN_LIST}>
              {topics.map((t) => {
                const mine = practiced.filter((p) => p.topicId === t.id);
                const total = problems.filter((p) => p.topicId === t.id).length;
                const isCurrent = t.id === currentTopic?.id;
                return (
                  <li className={TOPIC_ROW} key={t.id}>
                    <span className="grid min-w-0 gap-0.5">
                      <span className={cn(PROBLEM_TITLE, 'whitespace-normal')}>
                        {t.name}
                        {isCurrent && (
                          <span className={pillClass('success')}>Current</span>
                        )}
                      </span>
                      <span className={ROW_META}>
                        {total} problem{total === 1 ? '' : 's'}
                        {mine.length
                          ? ` · ${mine.length} practiced · ${counts(mine)}`
                          : ' · nothing practiced yet'}
                      </span>
                    </span>
                    <span className={TOPIC_ACTIONS}>
                      {
                        <ActionForm action={makeCurrentAction}>
                          <input type="hidden" name="id" value={t.id} />
                          <button
                            {...buttonProps({
                              variant: 'secondary',
                              size: 'small',
                            })}
                            disabled={isCurrent}
                            aria-label={`Make current: ${t.name}`}
                          >
                            Make current
                          </button>
                        </ActionForm>
                      }
                      <Disclosure variant="link" label="Edit">
                        {/* A curriculum pattern keeps its name (WI-154). */}
                        <TopicForm
                          topic={t}
                          currentId={currentTopic?.id}
                          curriculum={!!patternMeta(t.name)}
                        />
                      </Disclosure>
                    </span>
                  </li>
                );
              })}
            </ol>
          </SidePanel>
        </>
      )}
    </>
  );
}
