'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { confidenceWord } from '@/features/dsa/words';
import { useRef } from 'react';
import { Check, ExternalLink, MessageCircle } from 'lucide-react';
import { PanelButton, SidePanel, closePanel } from '@/components/side-panel';
import { MoreMenu } from '@/components/more-menu';
import { ScheduleTargetForm } from '@/features/schedule/target-form';
import { AddToWeek } from '@/features/week/add-form';
import { ActionForm } from '@/components/action-form';
import { askedNoteAction, itemOpAction, noteAction } from './actions';
import { ItemForm } from './item-form';
import { StudyPrompt } from './study-prompt';
import type { ItemStatus, Reference, Scenario } from './domain';
import {
  kindBadge,
  linkTitle,
  primaryAction,
  problemFacts,
  scopeLines,
} from './week-items-domain';
import { Button } from '@/components/ui/button';
import { AGENT_NAME, studyWithRumi } from '@/lib/rumi';
import { removeCardAction } from '@/features/ai/actions';
import type { Row } from './week-items';
import { StudyHint } from './study-hint';
import { cn } from '@/lib/utils';
import { statusBadgeClass } from './classes';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CHIP,
  EYEBROW,
  ITEM_LINKS,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  MUTED,
  PLAIN_LIST,
  pillClass,
  ui,
} from '@/components/ui/classes';

// A part of the card and the small capital label over it.
const BLOCK = 'grid gap-2';
const LABEL = 'text-[11px] font-semibold tracking-[0.1em] text-meta uppercase';
// A problem's four facts as small bordered cells, two to a line on a phone.
const STATS =
  'm-0 grid grid-cols-[repeat(4,minmax(0,1fr))] gap-2.5 phone:grid-cols-[repeat(2,minmax(0,1fr))]';
const STAT = 'min-w-0 rounded-md border border-border bg-surface px-3 py-2.5';
const STAT_NAME =
  'text-[11px] font-semibold tracking-[0.06em] text-meta uppercase';
const STAT_VALUE =
  'mx-0 mt-1 mb-0 text-[16px] font-semibold [overflow-wrap:anywhere]';
// Done when: the goal first, marked by a teal edge.
const GOAL =
  'grid gap-1 rounded-md border border-l-4 border-border border-l-primary bg-surface px-4 py-3.5';
// The scope as bullets; five or more go in two columns (one on a phone), so seven take four lines.
const SCOPE = 'm-0 list-disc pl-[22px] text-[15px] text-ink-2';
const SCOPE_SHORT = 'grid gap-[3px]';
const SCOPE_LONG = 'block columns-2 gap-x-7 gap-y-[3px] phone:columns-1';
// A reference is a row to press: its kind, its title, Open (not on a phone).
const REF =
  'grid min-h-[52px] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-surface px-3 py-[9px] text-[14.5px] text-ink no-underline hover:border-primary phone:grid-cols-[40px_minmax(0,1fr)]';
const REF_KIND =
  'grid h-[34px] place-items-center rounded-[8px] bg-surface-2 text-[10.5px] font-bold tracking-[0.04em] text-meta';
const REF_TITLE = 'min-w-0 font-medium [overflow-wrap:anywhere]';
const REF_UNDER = 'block text-[12.5px] font-normal text-meta';
const REF_OPEN =
  'inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-primary phone:hidden';
// The study tools side by side: three columns, as many as there are tools, one on a phone.
const TOOLS =
  'grid grid-cols-[repeat(3,minmax(0,1fr))] items-stretch gap-2.5 has-[>:only-child]:grid-cols-[minmax(0,1fr)] has-[>:nth-child(2):last-child]:grid-cols-[repeat(2,minmax(0,1fr))] phone:grid-cols-[minmax(0,1fr)] phone:has-[>:nth-child(2):last-child]:grid-cols-[minmax(0,1fr)]';
// The foot: one primary, Asked in an interview and the menu on one line with room between.
// (Its old top rule named a token that does not exist, so no line was ever drawn.)
const FOOT =
  'flex flex-wrap items-center gap-x-3 gap-y-2 pt-3.5 [&_[data-ui~=more-menu]]:ml-0';
// A card kept from Grill Me.
const KEPT =
  'grid gap-1 rounded-md border border-border px-3 py-2.5 [&_form]:m-0 [&_p]:m-0';

const tone = { RED: 'danger', YELLOW: 'warning', GREEN: 'success' } as const;

/**
 * One item as a task card (WI-085), inside its row since WI-088: the goal (Done when) first,
 * the scope as bullets, the references as rows to study from, the three study tools as cards,
 * the note always present, and one foot with one primary action for the state (Mark done, Mark
 * revised, Record an attempt), the interview mark and ⋯. A problem-linked item shows the
 * problem card instead: its facts, Open on LeetCode, Record an attempt. The status is shown,
 * never chosen: copying the prompt or opening a reference starts an item by itself.
 */
export function ItemBody({
  row,
  status,
  roadmap,
  scenarios,
  sections,
  grill,
  flip,
  settle,
  today,
}: {
  row: Row;
  status: ItemStatus;
  roadmap: { id: string; title: string; promptTemplate: string | null };
  scenarios: Scenario[];
  sections: string[];
  grill: { budget: string } | null;
  flip: (id: string, f: FormData) => void;
  settle: (id: string, ok: boolean | undefined) => void;
  /** The owner's day; with it the item can be scheduled from its menu (WI-148). */
  today?: string;
}) {
  const { item, revision, links, cards, grillable, listenable } = row;
  const references = (item.references as Reference[] | null) ?? [];
  // An item edited into another week is followed there, with the row open (WI-089).
  const router = useRouter();
  const editedSection = useRef<string | null>(null);
  const followMove = (r: { ok?: boolean }) => {
    const to = editedSection.current;
    editedSection.current = null;
    if (!r.ok || !to || to === item.section) return;
    // The panel closes itself only on a path change; this is the same path, another week.
    closePanel();
    router.push(
      `/roadmap/${roadmap.id}?section=${encodeURIComponent(to)}#item-${item.id}`,
    );
  };
  // A problem item follows Practice (WI-046): its marks come from attempts there.
  const practice = links.dsaProblem
    ? `/dsa/${links.dsaProblem.id}?from=${item.id}`
    : null;
  const due = revision === 'due' || revision === 'overdue';
  const primary = primaryAction({ status, revision, practice: !!practice });
  const facts = practice ? problemFacts(item.scope) : null;
  const scope = practice ? [] : scopeLines(item.scope);
  // Studying starts the item by itself: the prompt copied or a reference opened.
  const startRef = useRef<HTMLButtonElement>(null);
  const autoStart = () => {
    if (status === 'NOT_STARTED' && !practice) startRef.current?.click();
  };
  const promptItem = {
    title: item.title,
    section: item.section,
    scope: item.scope,
    checkpoint: item.checkpoint,
    priority: item.priority,
    estimateMinutes: item.estimateMinutes,
    references,
    notes: item.notes,
    url: item.url,
  };
  const studyItem = {
    id: item.id,
    title: item.title,
    scope: item.scope,
    checkpoint: item.checkpoint,
    references: item.references,
  };
  // WI-144: the item's study fields to Rumi's drawer, as Grill me, Read it to me or Explain it.
  const study = (kind: 'grill' | 'listen' | 'explain') =>
    grill &&
    studyWithRumi({
      kind,
      item: studyItem,
      budget: grill.budget,
      status,
      revisionDue: due,
    });
  const estimate = item.estimateMinutes
    ? item.estimateMinutes >= 60
      ? `${Math.round((item.estimateMinutes / 60) * 10) / 10} h`
      : `${item.estimateMinutes} min`
    : null;
  const meta = [
    item.askedInInterview ? 'asked' : null,
    facts?.difficulty,
    estimate,
    !practice && status !== 'DONE' ? 'Revision 7 days after done' : null,
  ].filter(Boolean);
  return (
    <div className="grid min-w-0 gap-4">
      {meta.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13.5px] text-ink-2">
          {item.askedInInterview && (
            <span className={pillClass('success')}>Asked in an interview</span>
          )}
          {facts?.difficulty && <span>{facts.difficulty}</span>}
          {estimate && <span>{estimate}</span>}
          {!practice && status !== 'DONE' && (
            <span className={MUTED}>Revision 7 days after done</span>
          )}
        </p>
      )}
      {facts && links.dsaProblem && (
        <dl className={STATS}>
          <div className={STAT}>
            <dt className={STAT_NAME}>Confidence</dt>
            <dd className={STAT_VALUE}>
              <span
                className={pillClass(
                  links.dsaProblem.attemptsCount
                    ? tone[links.dsaProblem.confidence]
                    : null,
                )}
              >
                {links.dsaProblem.attemptsCount
                  ? confidenceWord(links.dsaProblem.confidence)
                  : 'Unattempted'}
              </span>
            </dd>
          </div>
          <div className={STAT}>
            <dt className={STAT_NAME}>Attempts</dt>
            <dd className={STAT_VALUE}>{links.dsaProblem.attemptsCount}</dd>
          </div>
          <div className={STAT}>
            <dt className={STAT_NAME}>Next revision</dt>
            <dd className={STAT_VALUE}>
              {links.dsaProblem.nextRevision ?? 'Not scheduled'}
            </dd>
          </div>
          {facts.pattern && (
            <div className={STAT}>
              <dt className={STAT_NAME}>Pattern</dt>
              <dd className={STAT_VALUE}>{facts.pattern}</dd>
            </div>
          )}
        </dl>
      )}
      {facts && (facts.lists.length > 0 || facts.companies.length > 0) && (
        <p className="flex flex-wrap gap-1.5">
          {facts.lists.map((l) => (
            <span className={CHIP} key={l}>
              {l}
            </span>
          ))}
          {facts.companies.length > 0 && (
            <span className={CHIP}>Asked at {facts.companies.join(', ')}</span>
          )}
        </p>
      )}
      {item.checkpoint && (
        <div className={GOAL}>
          <b className="text-[11px] tracking-[0.1em] text-primary uppercase">
            Done when
          </b>
          <span className="text-[16px] leading-[1.5]">{item.checkpoint}</span>
        </div>
      )}
      {scope.length > 1 && (
        <div className={BLOCK}>
          <b className={LABEL}>Scope</b>
          <ul
            className={cn(SCOPE, scope.length >= 5 ? SCOPE_LONG : SCOPE_SHORT)}
          >
            {scope.map((line) => (
              <li
                key={line}
                className={cn(
                  'break-inside-avoid marker:text-meta',
                  scope.length >= 5 && 'mb-[3px]',
                )}
              >
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
      {scope.length === 1 && (
        <div className={BLOCK}>
          <b className={LABEL}>Scope</b>
          <p className="text-[15px] whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]">
            {scope[0]}
          </p>
        </div>
      )}
      {(references.length > 0 || item.url) && (
        <div className={BLOCK}>
          <b className={LABEL}>{practice ? 'Solve' : 'Study here first'}</b>
          <ul className={ui(PLAIN_LIST, 'grid gap-1.5')}>
            {item.url && (
              <li>
                <a
                  className={REF}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={autoStart}
                >
                  <span className={REF_KIND} aria-hidden="true">
                    {practice ? 'GO' : 'LINK'}
                  </span>
                  <span className={REF_TITLE}>
                    {linkTitle(item.url)}
                    <small className={REF_UNDER}>
                      {item.url.replace(/^https?:\/\/(www\.)?/, '')}
                    </small>
                  </span>
                  <span className={REF_OPEN}>
                    Open <ExternalLink size={13} aria-hidden="true" />
                  </span>
                </a>
              </li>
            )}
            {references.map((r) => (
              <li key={r.url}>
                <a
                  className={REF}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={autoStart}
                >
                  <span className={REF_KIND} aria-hidden="true">
                    {kindBadge(r.kind)}
                  </span>
                  <span className={REF_TITLE}>
                    {r.label}
                    {r.kind && <small className={REF_UNDER}>{r.kind}</small>}
                  </span>
                  <span className={REF_OPEN}>
                    Open <ExternalLink size={13} aria-hidden="true" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(links.learningTopic || links.dsaTopic) && (
        <p className={ITEM_LINKS}>
          {links.learningTopic && (
            <Link
              prefetch={false}
              {...linkProps()}
              href={`/learn/topics/${links.learningTopic.id}`}
            >
              {links.learningTopic.subject} — {links.learningTopic.title}
            </Link>
          )}
          {links.dsaTopic && (
            <span className={MUTED}>Practice topic: {links.dsaTopic.name}</span>
          )}
        </p>
      )}
      <div className={BLOCK}>
        <b className={LABEL}>{practice ? 'If stuck' : 'Then, with Silsila'}</b>
        <StudyHint />
        <div className={TOOLS}>
          <StudyPrompt
            card
            title={
              practice ? 'Copy the pattern prompt' : 'Copy the study prompt'
            }
            roadmap={{ title: roadmap.title }}
            template={roadmap.promptTemplate}
            scenarios={scenarios}
            storageKey={`silsila-scenario:${roadmap.id}`}
            item={promptItem}
            onCopy={autoStart}
          />
          {/* WI-144, the owner's choice: one way to study with help, Rumi. Grill me and
              Read it to me open in Rumi as a card; Explain it asks Rumi. */}
          {grill && (
            <div className="grid content-start gap-1 rounded-md border border-border bg-surface px-3.5 py-3">
              <b className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold">
                <MessageCircle size={15} aria-hidden="true" /> Ask {AGENT_NAME}
              </b>
              <span className="text-[12.5px] text-meta">
                {practice
                  ? 'Questions on the pattern, or an explanation'
                  : 'Questions kept as cards, the references read aloud, or an explanation'}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {grillable && (
                  <button
                    type="button"
                    {...buttonProps({ variant: 'secondary', size: 'small' })}
                    data-grill-open
                    onClick={() => study('grill')}
                  >
                    Grill me on this
                  </button>
                )}
                {listenable && (
                  <button
                    type="button"
                    {...buttonProps({ variant: 'secondary', size: 'small' })}
                    data-listen-open
                    onClick={() => study('listen')}
                  >
                    Read it to me
                  </button>
                )}
                <button
                  type="button"
                  {...buttonProps({ variant: 'secondary', size: 'small' })}
                  onClick={() => study('explain')}
                >
                  Explain it
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <ActionForm
        action={noteAction}
        label={`Note for ${item.title}`}
        className="[&_fieldset]:m-0 [&_fieldset]:[border:0] [&_fieldset]:p-0"
      >
        <input type="hidden" name="id" value={item.id} />
        <label className="m-0 grid gap-1.5">
          <b className={LABEL}>My note</b>
          <textarea
            className="min-h-0 w-full text-[14.5px]"
            name="notes"
            rows={item.notes ? 3 : 1}
            maxLength={20000}
            defaultValue={item.notes ?? ''}
            placeholder="What tripped me up, a link, a reminder for next time"
            onFocus={(e) => {
              e.currentTarget.rows = 3;
            }}
            onBlur={(e) => {
              if (e.currentTarget.value !== (item.notes ?? ''))
                e.currentTarget.form?.requestSubmit();
            }}
          />
        </label>
      </ActionForm>
      {item.askedInInterview && (
        <ActionForm
          action={askedNoteAction}
          label={`Where ${item.title} came up`}
          className="[&_fieldset]:grid"
        >
          <input type="hidden" name="id" value={item.id} />
          <label className="m-0 max-w-[360px] text-[13px] text-meta">
            Asked at
            <input
              name="askedNote"
              maxLength={200}
              defaultValue={item.askedNote ?? ''}
              placeholder="Amazon phone screen, Oct 2026"
              onBlur={(e) => {
                if (e.currentTarget.value !== (item.askedNote ?? ''))
                  e.currentTarget.form?.requestSubmit();
              }}
            />
          </label>
        </ActionForm>
      )}
      {cards.length > 0 && (
        <section
          className="grid gap-2"
          aria-label={`Kept cards for ${item.title}`}
        >
          <p className={ui(EYEBROW, 'm-0')}>Kept cards · {cards.length}</p>
          <ul className={PLAIN_LIST}>
            {cards.map((c) => (
              <li key={c.id} className={KEPT}>
                <p className="font-semibold">{c.question}</p>
                {c.change && (
                  <p className={ui(MUTED, 'text-[14px]')}>{c.change}</p>
                )}
                <ul className="m-0 list-disc pl-[18px] text-[14px]">
                  {c.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <ActionForm
                  action={removeCardAction}
                  broadcast="roadmap-items"
                  label={`Remove the card ${c.question}`}
                >
                  <input type="hidden" name="id" value={c.id} />
                  <Button variant="link" tone="danger">
                    Remove card
                  </Button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Started by itself, quietly: the badge and the row icon are the only answer. */}
      <ActionForm
        action={itemOpAction}
        className="hidden"
        onPending={(f) => flip(item.id, f)}
        onSettled={(r) => settle(item.id, r.ok)}
      >
        <input type="hidden" name="id" value={item.id} />
        <button ref={startRef} name="op" value="start" tabIndex={-1} hidden />
      </ActionForm>
      <ActionForm
        action={itemOpAction}
        broadcast="roadmap-items"
        className="item-foot-form"
        onPending={(f) => flip(item.id, f)}
        onSettled={(r) => settle(item.id, r.ok)}
      >
        <input type="hidden" name="id" value={item.id} />
        <div className={FOOT}>
          {primary === 'attempt' && (
            <Link prefetch={false} {...buttonProps({})} href={practice!}>
              Record an attempt
            </Link>
          )}
          {primary === 'done' && (
            <button {...buttonProps({})} name="op" value="done">
              <Check size={15} aria-hidden="true" /> Mark done
            </button>
          )}
          {primary === 'revised' && (
            <button {...buttonProps({})} name="op" value="revised">
              <Check size={15} aria-hidden="true" /> Mark revised
            </button>
          )}
          {primary === 'is-done' && (
            <span className={statusBadgeClass('on', 'foot')}>
              <Check size={14} aria-hidden="true" /> Done
            </span>
          )}
          <button
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              // Pressed, it keeps the teal tint.
              item.askedInInterview &&
                'border-primary-soft bg-primary-soft text-primary',
            )}
            name="op"
            value={item.askedInInterview ? 'unasked' : 'asked'}
            aria-pressed={item.askedInInterview}
          >
            Asked in an interview
          </button>
          <MoreMenu label={`More for ${item.title}`}>
            {today && !practice && (
              <PanelButton
                panel={`item-schedule:${item.id}`}
                className={MENU_ITEM}
              >
                Schedule
              </PanelButton>
            )}
            <PanelButton panel={`item-edit:${item.id}`} className={MENU_ITEM}>
              Edit
            </PanelButton>
            {!practice && status === 'DONE' && (
              <button className={MENU_ITEM} name="op" value="reopen">
                Reopen
              </button>
            )}
            {!practice && status === 'IN_PROGRESS' && (
              <button className={MENU_ITEM} name="op" value="unstart">
                Back to not started
              </button>
            )}
            <button className={MENU_ITEM_DANGER} name="op" value="remove">
              Remove
            </button>
          </MoreMenu>
        </div>
      </ActionForm>
      {/* One of this week's goals in one press (WI-152). Its own form, so outside the marks'. */}
      {today && !practice && status !== 'DONE' && (
        <div className="mt-2">
          <AddToWeek target={`lesson:${item.id}`} title={item.title} />
        </div>
      )}
      {today && !practice && (
        <SidePanel
          id={`item-schedule:${item.id}`}
          title={`Schedule ${item.title}`}
          variant="modal"
        >
          {/* The plan's own block form (WI-147): the block remembers this item. */}
          <ScheduleTargetForm
            target={`lesson:${item.id}`}
            title={item.title}
            day={today}
            kind="TECHNICAL"
          />
        </SidePanel>
      )}
      <SidePanel id={`item-edit:${item.id}`} title={`Edit ${item.title}`}>
        <ItemForm
          item={item}
          sections={sections}
          onPending={(f) => {
            editedSection.current = String(f.get('section') ?? '').trim();
          }}
          onSettled={followMove}
        />
      </SidePanel>
    </div>
  );
}
