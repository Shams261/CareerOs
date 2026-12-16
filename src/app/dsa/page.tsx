import { RumiPose } from '@/features/agent/pose';
import { plural, sentenceStart, TODAY_FIRST } from '@/lib/copy';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { areaGate } from '@/features/areas/gate';
import { dsaSnapshot } from '@/features/dsa/service';
import { makeCurrentAction } from '@/features/dsa/actions';
import {
  ladderState,
  STATUS_FILTERS,
  type StatusFilter,
} from '@/features/dsa/domain';
import {
  currentStudy,
  LEVELS,
  practiceWorkspace,
  type Level,
  type View,
} from '@/features/dsa/workspace';
import { nextAction } from '@/features/dsa/recommend';
import {
  PHASE_LABEL,
  patternLabel,
  patternMeta,
} from '@/features/dsa/manifest';
import {
  openPhase,
  PHASE_WORD,
  practiceView,
  problemRow,
  type PatternView,
} from '@/features/dsa/practice-view';
import { PhaseSections } from '@/features/dsa/phase-sections';
import { NextCard } from '@/features/dsa/next-card';
import { StudyBanner, StudyLink } from '@/features/dsa/study-banner';
import { TopicForm, ProblemForm } from '@/features/dsa/forms';
import { LibraryFilters } from '@/features/dsa/library-filters';
import { PatternGroups, ProblemRows } from '@/features/dsa/pattern-groups';
import { PendingRegion } from '@/components/pending-region';
import { StartTarget } from '@/features/quicklog/start-button';
import { runningSession } from '@/features/execution/page-data';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/disclosure';
import { MoreMenu } from '@/components/more-menu';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { dayKey } from '@/lib/time';
import { resourceUrl } from '@/lib/validation';
import {
  lessonRows,
  practiceDay,
  practiceLessons,
} from '@/features/dsa/page-data';
import { buttonProps } from '@/components/ui/button-class';
import { readyRoadmaps } from '@/features/curriculum/service';
import { addReadyRoadmapAction } from '@/features/curriculum/actions';
import {
  EYEBROW,
  MENU_ITEM,
  MUTED,
  PLAIN_LIST,
  SETUP_CARD,
} from '@/components/ui/classes';
export const metadata = { title: 'Practice' };

// A row of the revision list: the name over the whole width, what it is under it, Start at
// the end (UX-3).
const DUE_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-t border-t-divider py-3 first:[border-top:0]';
const TOPIC_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-t-divider py-3 first:[border-top:0] [&_[data-ui~=disclosure-panel]]:col-span-full [&>[data-ui~=disclosure]]:contents';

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
  const { problems, topics, currentTopic, currentPhase, completed } =
    await dsaSnapshot(user);
  const [curriculum, running, dayWork, ready] = await Promise.all([
    practiceLessons(user),
    runningSession(user),
    practiceDay(user, now),
    readyRoadmaps(user),
  ]);
  // WI-159 (the owner's decision 5): a new workspace starts empty; Practice offers the
  // published DSA curriculum itself, through the same copy as Roadmap's ready roadmaps.
  const dsaOffer = ready.find((r) => r.dsa) ?? null;
  const lessons = lessonRows(curriculum);
  const q = (query.q ?? '').trim();
  const status: StatusFilter =
    query.status && Object.hasOwn(STATUS_FILTERS, query.status)
      ? (query.status as StatusFilter)
      : '';
  const level = (LEVELS as readonly string[]).includes(query.level ?? '')
    ? (query.level as Level)
    : '';
  const filtering = !!(q || status || level);
  const phased = problems.some((p) => p.phase) || lessons.length > 0;
  const bank = { problems, topics, lessons, day };
  // The whole bank: the phases' counts and what is due never depend on the open phase.
  const whole = practiceWorkspace({ ...bank, view: 'all' });
  // What the owner is studying now (WI-155, ADR-038): the pattern they pressed Start on, in
  // the phase they pressed it in (WI-168), else the first pattern in curriculum order that is
  // not marked done.
  const study = currentStudy({
    problems,
    topics,
    lessons,
    currentTopicId: currentTopic?.id ?? null,
    currentPhase,
    completed,
  });
  // A session running or paused on Practice work still leads (WI-154).
  const rec = nextAction({
    problems,
    topics,
    lessons,
    currentTopicId: currentTopic?.id ?? null,
    currentPhase,
    completed,
    day,
    blocks: dayWork.blocks,
    untimed: dayWork.untimed,
  });
  const unfinished = rec?.why === 'unfinished' ? rec : null;
  // The open phase: the address's, else the current study's.
  const open = phased ? openPhase(query.phase, study?.phase ?? null) : null;
  const listed = phased
    ? open
      ? practiceWorkspace({ ...bank, view: PHASE_WORD[open] as View })
      : null
    : whole;
  const urlOf = (p: { problemUrl: string }) =>
    resourceUrl.safeParse(p.problemUrl).success ? p.problemUrl : null;
  const rowOf = (p: (typeof problems)[number]) => problemRow(p, day, urlOf(p));
  const groups = listed?.groups ?? [];
  const view = practiceView({
    phases: whole.phases,
    open,
    groups,
    currentTopicId: study?.topic.id ?? null,
    // WI-167 (T1-8): a pattern's rows in the other phases are not "current". Start and Mark
    // done are on every phase's row and act on the pattern in that phase (WI-168).
    currentPhase: study?.phase ?? null,
    completed,
    rowOf,
    asked: query.p,
  });
  // The owner's own problems without a phase: under the phases, never inside one.
  const unphased: PatternView | null =
    phased && whole.needsClassification.length
      ? practiceView({
          phases: whole.phases,
          open: null,
          groups: [
            {
              topic: { id: 'needs-classification', name: '' },
              label: 'Not in a phase',
              rows: whole.needsClassification,
              learn: [],
              total: whole.needsClassification.length,
              solved: whole.needsClassification.filter(
                (p) => p.attemptsCount > 0,
              ).length,
              due: 0,
              workable: false,
            },
          ],
          currentTopicId: null,
          completed,
          rowOf,
        }).patterns[0]
      : null;
  // Find a problem: every phase, whatever is open (UX-14).
  const found = filtering
    ? practiceWorkspace({ ...bank, view: 'all', q, status, level })
    : null;
  const foundRows = found
    ? [
        ...found.groups.flatMap((g) =>
          g.rows.map((p) => ({ ...rowOf(p), pattern: g.label })),
        ),
        ...found.needsClassification.map((p) => ({
          ...rowOf(p),
          pattern: 'Not in a phase',
        })),
      ]
    : [];
  const queue = whole.due.problems;
  const dueCount = queue.length + whole.due.lessons.length;
  // The queue as rows, problems first in due order, then lessons (WI-174: today's three first).
  const dueRows = [
    ...queue.map((p) => {
      const step = ladderState(p, day).dueStep;
      return {
        key: p.id,
        href: `/dsa/${p.id}`,
        title: sentenceStart(p.title),
        meta: `${step ? `Revision ${step} · ` : ''}${patternLabel(p.topic.name)}`,
        target: `problem:${p.id}` as const,
      };
    }),
    ...whole.due.lessons.map((l) => ({
      key: l.id,
      href: `/dsa/learn/${l.id}`,
      title: sentenceStart(l.title),
      meta: 'Lesson',
      target: `lesson:${l.id}` as const,
    })),
  ];
  const dueRow = (r: (typeof dueRows)[number]) => (
    <li className={DUE_ROW} key={r.key}>
      <span className="min-w-0">
        <Link
          prefetch={false}
          className="font-semibold text-ink no-underline [overflow-wrap:anywhere] hover:underline"
          href={r.href}
        >
          {r.title}
        </Link>
        <span className={`${MUTED} block`}>{r.meta}</span>
      </span>
      {!running && (
        <StartTarget
          target={r.target}
          title={r.title}
          variant="secondary"
          compact
        />
      )}
    </li>
  );
  // Owner-made topics only: the curriculum's patterns are the list itself (PM-8).
  const ownTopics = topics.filter((t) => !patternMeta(t.name));
  // Add a problem offers the patterns that hold problems, by their labels, and the owner's
  // own topics; never another roadmap's lessons (Foundations, Practical Coding).
  const problemTopics = topics
    .filter((t) => !patternMeta(t.name)?.lessons)
    .map((t) => ({ ...t, name: patternLabel(t.name) }));
  // A session running on something else: Practice offers no second Start.
  const busyElsewhere = !!running && !unfinished?.running;
  const href = (n: { kind: 'problem' | 'lesson'; id: string }) =>
    n.kind === 'lesson' ? `/dsa/learn/${n.id}` : `/dsa/${n.id}`;
  return (
    <>
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>Practice</h1>
        {topics.length > 0 && (
          <div className="flex items-center gap-2">
            <PanelButton
              panel="add-problem"
              {...buttonProps({ variant: 'secondary', size: 'small' })}
            >
              Add a problem
            </PanelButton>
            <MoreMenu label="Practice options">
              {problems.length >= 4 && (
                <Link className={MENU_ITEM} href="/dsa/drill" prefetch={false}>
                  Pattern quiz
                </Link>
              )}
              <PanelButton panel="topics" className={MENU_ITEM}>
                Patterns
              </PanelButton>
            </MoreMenu>
          </div>
        )}
      </header>
      {topics.length > 0 && (
        <SidePanel id="add-problem" title="Add a problem" variant="modal">
          {/* No pattern is chosen for the owner (WI-155): never Foundations by default. */}
          <ProblemForm
            topics={problemTopics}
            phase={phased && open ? open : undefined}
            inPanel
          />
        </SidePanel>
      )}
      {dsaOffer && (
        <section
          className={SETUP_CARD}
          aria-labelledby="dsa-offer-heading"
          data-ui="dsa-offer"
        >
          <p className={EYEBROW}>Ready to add</p>
          <h2 id="dsa-offer-heading">The DSA curriculum</h2>
          <p>
            Patterns in three phases, {dsaOffer.items} lessons and problems,
            with Start and revision dates.
          </p>
          <ActionForm
            action={addReadyRoadmapAction}
            label="Add the DSA curriculum"
            broadcast="roadmaps"
            toast
          >
            <input type="hidden" name="title" value={dsaOffer.title} />
            <Button>Add the DSA curriculum</Button>
          </ActionForm>
        </section>
      )}
      {!topics.length ? (
        <section className={SETUP_CARD} aria-labelledby="setup-heading">
          <RumiPose pose="thinking" size={104} className="mb-3.5 block" />
          <p className={EYEBROW}>Start here</p>
          <h2 id="setup-heading">Practice is organised by pattern.</h2>
          <p>
            Add the pattern you are working on now. Problems and revisions hang
            off it.
          </p>
          <TopicForm compact />
        </section>
      ) : (
        <>
          {/* A session running or paused on Practice work leads, as on Home (WI-154). */}
          {unfinished?.blockId ? (
            <NextCard
              eyebrow={unfinished.running ? 'Running' : 'Paused'}
              title={sentenceStart(unfinished.title)}
              href={href(unfinished)}
              reason={unfinished.reason}
              action={
                <Link
                  {...buttonProps({})}
                  href={`/focus?block=${unfinished.blockId}`}
                  prefetch={false}
                >
                  {unfinished.running ? 'Open the session' : 'Resume'}
                </Link>
              }
            />
          ) : study ? (
            /* What the owner is studying now (WI-155): the pattern, its progress and its next
               item with Start. */
            <StudyBanner
              eyebrow={study.chosen ? 'Current study' : "Let's start"}
              line={
                <>
                  {study.phase && (
                    <>
                      <span className="font-medium text-ink-2">
                        {PHASE_LABEL[study.phase]}
                      </span>{' '}
                      <span aria-hidden="true" className="text-meta">
                        ›
                      </span>
                      <span className="sr-only">,</span>{' '}
                    </>
                  )}
                  {study.label}
                  {/* The count never splits over two lines (WI-167, UX-13), and never starts
                      one with its dot (WI-174). */}
                  {'\u00a0'}
                  <span className="text-[15px] font-normal tracking-normal whitespace-nowrap text-ink-2">
                    · {study.done} of {study.total}{' '}
                    {study.kind === 'lessons' ? 'done' : 'solved'}
                  </span>
                </>
              }
              next={
                study.next ? (
                  <>
                    <span className="text-meta">Next: </span>
                    <StudyLink href={href(study.next)}>
                      {sentenceStart(study.next.title)}
                    </StudyLink>
                  </>
                ) : study.then ? (
                  <>
                    {/* Marked done with problems still open (WI-167, T1-8): never
                        "Nothing left". */}
                    {study.marked
                      ? `You marked ${study.label} done.`
                      : `Nothing left in ${study.label}.`}{' '}
                    Next pattern: <b className="text-ink">{study.then.label}</b>
                    {/* The walk may offer a pattern in another phase (WI-168). */}
                    {study.then.phase && study.then.phase !== study.phase
                      ? ` in ${PHASE_LABEL[study.then.phase]}`
                      : ''}
                  </>
                ) : (
                  'Every pattern is done.'
                )
              }
              action={
                study.next ? (
                  busyElsewhere ? null : (
                    <StartTarget
                      target={`${study.next.kind}:${study.next.id}`}
                      title={sentenceStart(study.next.title)}
                    />
                  )
                ) : study.then ? (
                  <ActionForm
                    action={makeCurrentAction}
                    label={`Start ${study.then.label}`}
                    toast
                  >
                    <input
                      type="hidden"
                      name="id"
                      value={study.then.topic.id}
                    />
                    {study.then.phase && (
                      <input
                        type="hidden"
                        name="phase"
                        value={study.then.phase}
                      />
                    )}
                    <Button aria-label={`Start ${study.then.label}`}>
                      Start
                    </Button>
                  </ActionForm>
                ) : null
              }
            />
          ) : null}
          {/* What is due, one quiet line, and Find a problem over every phase (UX-14). */}
          <PendingRegion
            id="library"
            className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2 [&_[data-ui~=disclosure-panel]]:basis-full [&>[data-ui~=disclosure]]:contents"
          >
            {dueCount > 0 ? (
              <PanelButton
                panel="revision-queue"
                {...buttonProps(
                  { variant: 'link' },
                  'text-small font-semibold',
                )}
                data-ui="practice-due"
              >
                {/* Today's three first (WI-174, the owner's choice): a long queue read as debt. */}
                {dueCount > TODAY_FIRST
                  ? `${TODAY_FIRST} revisions for today · ${dueCount - TODAY_FIRST} more`
                  : `${plural(dueCount, 'revision')} due today`}{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </PanelButton>
            ) : (
              <span />
            )}
            {problems.length > 8 && (
              <Disclosure
                variant="link"
                label="Find a problem"
                defaultOpen={filtering}
              >
                <LibraryFilters q={q} status={status} level={level} />
                {filtering && (
                  <div className="mt-3 rounded-xl border border-border bg-surface px-3 py-2">
                    <p className={`${MUTED} m-0 px-1 py-1`}>
                      {foundRows.length
                        ? `${foundRows.length} found, in every phase`
                        : 'No matching problems in any phase.'}
                    </p>
                    <ProblemRows rows={foundRows} label="Matching problems" />
                  </div>
                )}
              </Disclosure>
            )}
          </PendingRegion>
          <SidePanel
            id="revision-queue"
            title={
              dueCount > TODAY_FIRST
                ? `For today · ${TODAY_FIRST} of ${dueCount}`
                : `To revise today · ${dueCount}`
            }
          >
            <ol className={PLAIN_LIST}>
              {dueRows.slice(0, TODAY_FIRST).map(dueRow)}
            </ol>
            {dueRows.length > TODAY_FIRST && (
              <Disclosure
                variant="link"
                label={`Show ${dueRows.length - TODAY_FIRST} more`}
              >
                <ol className={PLAIN_LIST}>
                  {dueRows.slice(TODAY_FIRST).map(dueRow)}
                </ol>
              </Disclosure>
            )}
          </SidePanel>
          {/* While a problem is being found, its answer stands in for the phases. */}
          {filtering ? null : phased ? (
            <PhaseSections phases={view.phases}>
              {view.patterns.length ? (
                <PatternGroups
                  key={open ?? ''}
                  patterns={view.patterns}
                  openId={view.openPattern}
                  label={`${view.phases.find((p) => p.open)?.label ?? ''} patterns`}
                />
              ) : (
                <p className={`${MUTED} m-0 px-2`}>
                  Nothing in this phase yet.
                </p>
              )}
            </PhaseSections>
          ) : (
            <section className="mb-4" aria-label="Patterns">
              {view.patterns.length ? (
                <PatternGroups
                  patterns={view.patterns}
                  openId={view.openPattern ?? view.patterns[0]?.id ?? null}
                  label="Patterns"
                />
              ) : (
                <p className={`${MUTED} px-2`}>
                  No problems yet. Add the first one with Add a problem.
                </p>
              )}
            </section>
          )}
          {unphased && !filtering && (
            <section className="mb-4" aria-label="Not in a phase">
              <PatternGroups
                patterns={[unphased]}
                openId={unphased.id}
                label="Problems not in a phase"
                inAddress={false}
              />
            </section>
          )}
          <SidePanel id="topics" title="Patterns">
            {/* The curriculum's patterns are the list on the page; here are the owner's own
                topics, to add or rename (PM-8). Start is on each pattern. */}
            <Disclosure variant="link" label="Add a pattern">
              <TopicForm />
            </Disclosure>
            {ownTopics.length > 0 && (
              <ol className={PLAIN_LIST}>
                {ownTopics.map((t) => {
                  const total = problems.filter(
                    (p) => p.topicId === t.id,
                  ).length;
                  return (
                    <li className={TOPIC_ROW} key={t.id}>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="font-medium [overflow-wrap:anywhere]">
                          {t.name}
                        </span>
                        <span className={MUTED}>
                          {total} problem{total === 1 ? '' : 's'}
                        </span>
                      </span>
                      <Disclosure
                        variant="link"
                        label="Edit"
                        srLabel={`Edit pattern ${t.name}`}
                      >
                        <TopicForm topic={t} currentId={currentTopic?.id} />
                      </Disclosure>
                    </li>
                  );
                })}
              </ol>
            )}
          </SidePanel>
        </>
      )}
    </>
  );
}
