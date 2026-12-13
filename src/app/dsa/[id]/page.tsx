import Link from 'next/link';
import { sentenceStart } from '@/lib/copy';
import { MoreMenu } from '@/components/more-menu';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { ActionForm } from '@/components/action-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { Button } from '@/components/ui/button';
import { BAR_TITLE, PAGE_TITLE_LONG } from '@/components/bar-title';
import {
  removeProblemAction,
  unhideProblemAction,
} from '@/features/deletes/actions';
import { notFound } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { ArrowUpRight, ArrowLeft } from 'lucide-react';
import { areaGate, areaOffTitle } from '@/features/areas/gate';
import { InterviewMentions } from '@/features/jobs/summary';
import { ProblemForm, RemoveProblemForm } from '@/features/dsa/forms';
import { ladderState, ownNote } from '@/features/dsa/domain';
import { RevisionTable } from '@/features/dsa/ladder';
import { HowDidItGo, WhatILearned } from '@/features/dsa/problem-lead';
import { RumiItems } from '@/features/dsa/rumi-items';
import { addressId, resourceUrl } from '@/lib/validation';
import { dayKey } from '@/lib/time';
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
import { StartTarget } from '@/features/quicklog/start-button';
import { addLinkedGoalAction } from '@/features/week/actions';
import { aiState } from '@/features/ai/service';
import { budgetLine } from '@/features/ai/domain';
import { isTestNamed } from '@/lib/test-data';
import {
  PHASE_LABEL,
  leetcodeSlug,
  manifestProblem,
  patternLabel,
  patternMeta,
} from '@/features/dsa/manifest';
import { inPractice, itemHref } from '@/lib/item-href';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  ITEM_LINKS,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';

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
    // WI-166: an address that cannot be an id (a NUL byte, say) is not found, unread.
    id = addressId((await params).id);
  const p = id ? await problemName(user, id) : null;
  if (!p) notFound();
  return { title: `${sentenceStart(p.title)} · Practice` };
}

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
    id = addressId((await params).id),
    query = await searchParams,
    // WI-166: an address value that cannot be an id is treated as not given.
    from = addressId(query.from),
    finishedBlock = addressId(query.block),
    now = new Date();
  if (!id) notFound();
  const page = await problemPage(user, id, from);
  if (!page) notFound();
  const { p, topics, origin, running, imported } = page;
  const today = dayKey(now, user.timezone);
  // Focus sends the owner here after a session for this problem (WI-149); Rumi only where the
  // roadmap has Study AI on.
  const [finished, ai] = await Promise.all([
    finishedSession(user, finishedBlock, id),
    origin?.roadmap.studyAi ? aiState(user) : null,
  ]);
  const grill =
    origin &&
    ai &&
    ai.configured &&
    ai.enabled &&
    !ai.blocked &&
    !isTestNamed(origin.title, origin.roadmap.title)
      ? { budget: budgetLine(ai.spent, ai.limit) }
      : null;
  const validUrl = resourceUrl.safeParse(p.problemUrl).success;
  const ladder = ladderState(p, today);
  const number = manifestProblem(leetcodeSlug(p.problemUrl))?.p[1];
  const platform = p.platform.trim() || 'the web';
  // While the DSA curriculum is shown in Practice (WI-147) there is no roadmap week to go
  // back to: the way back is the problem's phase with its pattern open (WI-155).
  const back = origin && !inPractice(origin) ? itemHref(origin, 'all') : null;
  const home = p.phase
    ? `/dsa?phase=${p.phase.toLowerCase()}&p=${p.topicId}#p-${p.topicId}`
    : '/dsa';
  const prompt = origin
    ? {
        template: origin.roadmap.promptTemplate,
        scenarios: (origin.roadmap.scenarios as Scenario[] | null)?.length
          ? (origin.roadmap.scenarios as Scenario[])
          : DEFAULT_SCENARIOS,
      }
    : null;
  // Patterns that hold problems, by their labels, and the problem's own (WI-155).
  const patterns = topics
    .filter((t) => !patternMeta(t.name)?.lessons || t.id === p.topicId)
    .map((t) => ({ ...t, name: patternLabel(t.name) }));
  return (
    <>
      <header className={BAR_TITLE}>
        <Link
          prefetch={false}
          {...linkProps(
            'inline-flex min-h-10 items-center gap-1 text-[14px] no-underline hover:underline',
          )}
          href={back && from ? back : home}
        >
          <ArrowLeft size={14} aria-hidden="true" />{' '}
          {back && from && origin
            ? `Back to ${origin.title} on the roadmap`
            : 'Practice'}
        </Link>
      </header>
      {p.hiddenAt && (
        <div className={ui(STATUS_LINE, 'mb-4')} role="status">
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
      <p
        className="m-0 text-label font-bold tracking-[0.1em] text-meta uppercase"
        data-ui="eyebrow"
      >
        {[
          p.phase ? PHASE_LABEL[p.phase] : null,
          patternLabel(p.topic.name),
          number ? `${platform} ${number}` : null,
          p.difficulty.toLowerCase(),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <h1 className={ui(PAGE_TITLE_LONG, 'mt-1.5')}>
        {sentenceStart(p.title)}
      </h1>
      <FeedbackOutlet channel="problem" className="mt-3" />
      {/* One action row (WI-155): the length and Start, Open on LeetCode, and ⋯, all one
          height (40px, 44px for a finger) on one line. */}
      <div className="mt-5 mb-6 flex flex-wrap items-center gap-2">
        {!p.hiddenAt && !running && (
          <StartTarget
            target={`problem:${p.id}`}
            title={sentenceStart(p.title)}
          />
        )}
        {validUrl && (
          <a
            {...buttonProps(
              { variant: 'secondary' },
              'min-h-10 py-0 pointer-coarse:min-h-11',
            )}
            href={p.problemUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open on {platform}
            <ArrowUpRight size={16} aria-hidden="true" className="ml-1" />
          </a>
        )}
        <MoreMenu
          label={`More for ${sentenceStart(p.title)}`}
          className="size-10 min-h-10 px-0 pointer-coarse:size-11 pointer-coarse:min-h-11"
        >
          {prompt && (
            <PanelButton panel="problem-prompt" className={MENU_ITEM}>
              Copy the study prompt
            </PanelButton>
          )}
          {grill && origin && (
            <RumiItems
              item={{
                id: origin.id,
                title: origin.title,
                scope: origin.scope,
                checkpoint: origin.checkpoint,
                references: origin.references,
              }}
              budget={grill.budget}
              status={p.attemptsCount ? 'IN_PROGRESS' : 'NOT_STARTED'}
              due={ladder.dueStep !== null}
            />
          )}
          {!p.hiddenAt && (
            <ActionForm
              action={addLinkedGoalAction}
              label={`Add ${sentenceStart(p.title)} to this week`}
              broadcast="problem"
              toast
            >
              <input type="hidden" name="target" value={`problem:${p.id}`} />
              <input type="hidden" name="independent" value="false" />
              <button className={MENU_ITEM}>Add to this week</button>
            </ActionForm>
          )}
          <PanelButton panel="problem-edit" className={MENU_ITEM}>
            Edit
          </PanelButton>
          {!p.hiddenAt && (
            <PanelButton panel="problem-remove" className={MENU_ITEM_DANGER}>
              Delete
            </PanelButton>
          )}
        </MoreMenu>
      </div>
      {!p.hiddenAt && (
        <HowDidItGo
          problemId={p.id}
          requestId={randomUUID()}
          finished={finished}
        />
      )}
      <WhatILearned problemId={p.id} notes={ownNote(p.notes)} />
      <RevisionTable
        problemId={p.id}
        ladder={ladder}
        attempted={p.attemptsCount > 0}
      />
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
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          ))}
        </p>
      )}
      {traceForTopic(p.topic.name) && (
        <WatchItRun kind={traceForTopic(p.topic.name)!} />
      )}
      {/* Jobs off (WI-154): its mentions are neither read nor linked to. */}
      <InterviewMentions user={user} dsaProblemId={p.id} />
      {prompt && origin && (
        <SidePanel
          id="problem-prompt"
          title="Copy the study prompt"
          variant="modal"
        >
          <StudyPrompt
            card
            title="Copy the study prompt"
            roadmap={{ title: origin.roadmap.title }}
            template={prompt.template}
            scenarios={prompt.scenarios}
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
        </SidePanel>
      )}
      <SidePanel id="problem-edit" title="Edit problem" variant="modal">
        <ProblemForm problem={p} topics={patterns} inPanel />
      </SidePanel>
      {!p.hiddenAt && (
        <SidePanel id="problem-remove" title="Delete problem" variant="modal">
          {/* One from the curriculum is hidden, not deleted: an import would bring it back. */}
          <RemoveProblemForm
            action={removeProblemAction}
            id={p.id}
            label="Delete problem"
            question={
              imported
                ? `Delete ${sentenceStart(p.title)} from Practice? It came with the curriculum, so its attempts are kept and Show again brings it back.`
                : `Delete ${sentenceStart(p.title)} and its ${p.attemptsCount} attempt${p.attemptsCount === 1 ? '' : 's'}? This cannot be undone.`
            }
          />
        </SidePanel>
      )}
    </>
  );
}
