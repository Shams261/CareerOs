import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { owner } from '@/server/db';
import { dsaSnapshot } from '@/features/dsa/service';
import { cookies } from 'next/headers';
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
  PHASE_COOKIE,
  practiceWorkspace,
  VIEW_LABEL,
  VIEWS,
  type Level,
  type View,
} from '@/features/dsa/workspace';
import {
  PHASE_LABEL,
  PHASE_PURPOSE,
  lessonOrder,
  patternLabel,
  type Phase,
} from '@/features/dsa/manifest';
import { PhaseTabs } from '@/features/dsa/phase-tabs';
import { DEFAULT_SCENARIOS, renderPrompt } from '@/features/roadmap/domain';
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
import { dayKey } from '@/lib/time';
import { resourceUrl } from '@/lib/validation';
import { formatInTimeZone } from 'date-fns-tz';
import { practiceLessons, solvedIndependently } from '@/features/dsa/page-data';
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
const dayLabel = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'MMM d');

export default async function Dsa({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await owner(),
    query = await searchParams,
    now = new Date(),
    day = dayKey(now, user.timezone);
  const { problems, topics, currentTopic } = await dsaSnapshot(user);
  const [curriculum, solvedIds, jar, running] = await Promise.all([
    practiceLessons(user),
    solvedIndependently(user),
    cookies(),
    runningSession(user),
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
  const view = chooseView(query.phase, jar.get(PHASE_COOKIE)?.value, phased);
  // The view model (WI-147): counts over whole phases, rows under the filters, one next
  // action, and what is due today across every phase.
  const ws = practiceWorkspace({
    problems,
    topics,
    lessons,
    solved: new Set(solvedIds),
    currentTopicId: currentTopic?.id ?? null,
    day,
    view,
    q,
    scope,
    status,
    level,
  });
  const filtering = ws.filtering;
  const nextAction = ws.next;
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
  const promptScenario = DEFAULT_SCENARIOS[0];
  const groups: Group[] = ws.groups.map((g) => {
    const platforms = new Set(g.rows.map((p) => p.platform.trim()));
    const study = g.learn.length > 0 || g.rows.length > 0;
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
            // Built from the curriculum's own template, like every Copy prompt.
            copy: study
              ? renderPrompt(
                  curriculum?.promptTemplate,
                  { title: curriculum?.title ?? 'DSA practice' },
                  {
                    title: g.label,
                    section: ws.phase ? PHASE_LABEL[ws.phase] : 'All problems',
                    priority: 1,
                    scope: [
                      g.about,
                      g.learn.length
                        ? `Lessons: ${g.learn.map((l) => l.title).join('; ')}`
                        : null,
                      g.rows.length
                        ? `Problems: ${g.rows.map((p) => `${p.title} (${p.difficulty.toLowerCase()})`).join('; ')}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join('\n'),
                    checkpoint:
                      'I can explain this pattern, recognise it in a new problem, and solve its problems on my own.',
                  },
                  promptScenario,
                )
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
  const nextHref = nextAction
    ? nextAction.kind === 'lesson'
      ? `/dsa/learn/${nextAction.id}`
      : `/dsa/${nextAction.id}`
    : null;
  const counts = (items: typeof problems) =>
    (['GREEN', 'YELLOW', 'RED'] as const)
      .map((c) => [items.filter((p) => p.confidence === c).length, c] as const)
      .filter(([n]) => n > 0)
      .map(([n, c]) => `${n} ${confidenceWord(c)}`)
      .join(' · ');
  return (
    <>
      <div className="page-head is-practice">
        <h1>Practice</h1>
        {topics.length > 0 && (
          <div className="page-head-actions">
            {/* One cluster at the right, the primary last (WI-093). Topics and the quiz sit
                in More; on a phone Add a problem joins them and the primary takes its own
                row under the title. */}
            <UtilityMenu>
              <PanelButton panel="topics" className="link-button today-util">
                Topics
              </PanelButton>
              {problems.length >= 4 && (
                <Link
                  className="link-button today-util"
                  href="/dsa/drill"
                  prefetch={false}
                >
                  Pattern quiz
                </Link>
              )}
              <PanelButton
                panel="add-problem"
                className="link-button today-util only-phone"
              >
                Add a problem
              </PanelButton>
            </UtilityMenu>
            <PanelButton
              panel="add-problem"
              className="button secondary only-desktop"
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
        <section className="card setup-card" aria-labelledby="setup-heading">
          <RumiPose pose="thinking" size={104} className="setup-pose" />
          <p className="eyebrow">Start here</p>
          <h2 id="setup-heading">Practice is organised by topic.</h2>
          <p>
            Add the topic you are working on now. Problems and revisions hang
            off it.
          </p>
          <TopicForm compact />
        </section>
      ) : (
        <>
          {phased && (
            <PhaseTabs tabs={tabs} current={view} cookie={PHASE_COOKIE} />
          )}
          {/* One facts line (WI-093). Since WI-147 it leads with the open phase's progress:
              distinct problems solved on the owner's own over every active problem of the
              phase, whatever the filters; the other measures follow, each on its own. */}
          {/* Next (WI-150): the one thing to do, started from here. */}
          {nextAction && nextHref && (
            <section
              className="card mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
              aria-label="Next in Practice"
            >
              <div className="min-w-0 flex-1 basis-64">
                <p className="eyebrow m-0">
                  {workingTopic ? patternLabel(workingTopic.name) : 'Next'}
                </p>
                <Link
                  className="mt-1 block text-[1.1rem] font-semibold text-ink no-underline hover:underline"
                  href={nextHref}
                  prefetch={false}
                >
                  {nextAction.kind === 'lesson'
                    ? 'Next lesson'
                    : 'Next problem'}{' '}
                  · {nextAction.title}
                </Link>
              </div>
              {!running && (
                <StartTarget
                  target={`${nextAction.kind}:${nextAction.id}`}
                  title={nextAction.title}
                />
              )}
            </section>
          )}
          {/* One facts line. Since WI-150 it holds the phase's progress, its lessons and what
              is due; the week's counts live on Progress. The progress is counted over every
              active problem of the phase, whatever the filters (WI-147). */}
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className="status-line practice-facts m-0">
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
                    className="link-button practice-due"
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
          {/* Due today, across every phase (WI-147), as one line since WI-150: the first
              thing to revise and the way to the rest. */}
          {dueCount > 0 && (
            <section
              className="card mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 p-4"
              aria-labelledby="due-today-heading"
            >
              <h2 id="due-today-heading" className="m-0 text-[1rem]">
                Due today · {dueCount}
              </h2>
              <span className="min-w-0 flex-1 basis-56 text-ink-2">
                {queue[0]?.title ?? ws.due.lessons[0]?.title}
              </span>
              <Link
                prefetch={false}
                className="button secondary small"
                href={
                  queue[0]
                    ? `/dsa/${queue[0].id}`
                    : `/dsa/learn/${ws.due.lessons[0].id}`
                }
              >
                Revise now
              </Link>
              {dueCount > 1 && (
                <PanelButton panel="revision-queue" className="link-button">
                  See all {dueCount}
                </PanelButton>
              )}
            </section>
          )}
          <SidePanel
            id="revision-queue"
            title={`Due for revision · ${dueCount}`}
          >
            <ol className="plain-list">
              {queue.map((p) => {
                const ladder = ladderState(p, day);
                return (
                  <li className="problem-row" key={p.id}>
                    <Link
                      prefetch={false}
                      className="problem-title"
                      href={`/dsa/${p.id}`}
                    >
                      {p.title}
                    </Link>
                    <span className={`pill ${tone[p.confidence]}`}>
                      {confidenceWord(p.confidence)}
                    </span>
                    <span className="problem-date">
                      <span className="pill warning">
                        {ladderLine(ladder, dayLabel) ?? 'Due today'}
                      </span>
                    </span>
                    <span className="problem-meta muted">
                      {patternLabel(p.topic.name)} · {p.platform} ·{' '}
                      {p.difficulty.toLowerCase()}
                      {p.phase ? ` · ${PHASE_LABEL[p.phase]}` : ''}
                    </span>
                  </li>
                );
              })}
              {ws.due.lessons.map((l) => (
                <li className="problem-row" key={l.id}>
                  <Link
                    prefetch={false}
                    className="problem-title"
                    href={`/dsa/learn/${l.id}`}
                  >
                    {l.title}
                  </Link>
                  <span className="pill warning">Revise today</span>
                  <span className="problem-meta muted">
                    {ROLE_LABEL[l.role] ?? 'Lesson'}
                  </span>
                </li>
              ))}
            </ol>
          </SidePanel>
          <PendingRegion
            as="section"
            className="card flat"
            id="library"
            aria-labelledby="library-heading"
          >
            <div className="section-head">
              <h2 id="library-heading">
                {phased ? VIEW_LABEL[view] : 'All problems'}
                {filtering && (
                  <span className="muted">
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
              <p className="muted">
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
              <p className="muted">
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
            <ol className="plain-list">
              {topics.map((t) => {
                const mine = practiced.filter((p) => p.topicId === t.id);
                const total = problems.filter((p) => p.topicId === t.id).length;
                const isCurrent = t.id === currentTopic?.id;
                return (
                  <li className="topic-row" key={t.id}>
                    <span>
                      <span className="problem-title">
                        {t.name}
                        {isCurrent && (
                          <span className="pill success">Current</span>
                        )}
                      </span>
                      <span className="problem-meta muted">
                        {total} problem{total === 1 ? '' : 's'}
                        {mine.length
                          ? ` · ${mine.length} practiced · ${counts(mine)}`
                          : ' · nothing practiced yet'}
                      </span>
                    </span>
                    <span className="topic-actions">
                      {
                        <ActionForm action={makeCurrentAction}>
                          <input type="hidden" name="id" value={t.id} />
                          <button
                            className="button secondary small"
                            disabled={isCurrent}
                            aria-label={`Make current: ${t.name}`}
                          >
                            Make current
                          </button>
                        </ActionForm>
                      }
                      <Disclosure variant="link" label="Edit">
                        <TopicForm topic={t} currentId={currentTopic?.id} />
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
