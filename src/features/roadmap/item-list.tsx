'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { MoreMenu } from '@/components/more-menu';
import {
  PanelButton,
  SidePanel,
  closePanel,
  openPanel,
} from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { MENU_ITEM, MENU_ITEM_DANGER } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { AGENT_NAME, studyWithRumi } from '@/lib/rumi';
import { itemHref } from '@/lib/item-href';
import { StartTarget } from '@/features/quicklog/start-button';
import { addToWeekAction } from '@/features/quicklog/actions';
import { removeCardAction } from '@/features/ai/actions';
import {
  askedNoteAction,
  itemOpAction,
  itemRevisionStepAction,
  noteAction,
} from './actions';
import { ItemForm, type ItemFormItem } from './item-form';
import { renderPrompt, type PromptItem, type Scenario } from './prompt';
import { useGrill } from './grill';
import { OPEN_ITEM_EVENT } from './events';
import { upNextOf, type UpNextRule } from './up-next';

type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';

/**
 * One roadmap item or Practice lesson as its row shows it (WI-159). Built on the server
 * (`itemRows`); the list only draws it.
 */
export type ItemRow = {
  id: string;
  /** As the screen names it: no code prefix (WI-159, X). */
  title: string;
  status: Status;
  /** A reading: Read it and Done; no Start, no prompt and no revision. */
  reading: boolean;
  readHref: string | null;
  checkpoint: string | null;
  /** The scope as one line after "Covers:", with its short form when long; null when none. */
  covers: { text: string; short: string | null } | null;
  /** "Study here first": the item's link and its references. */
  /** `href` is null for an address that is not http(s): drawn as plain text (SEC-6). */
  links: {
    href: string | null;
    label: string;
    under: string | null;
    kind: string;
  }[];
  /** The Learn topic it is linked to, in Links & note. */
  learn: { href: string; label: string } | null;
  notes: string | null;
  asked: boolean;
  askedNote: string | null;
  /**
   * The item follows a Practice problem (ADR-025): its row leads there, and Done, Start and
   * Reopen stay refused. `href` is null while Practice is off.
   */
  problem: { href: string | null } | null;
  /** "Done 30 Oct", "Due since 5 Dec", "Started"; null before. Never "overdue". */
  state: { text: string; due: boolean } | null;
  /** The three revisions once done on a roadmap that revises (ADR-040). */
  ladder: { n: number; day: string; done: boolean; due: boolean }[] | null;
  /** A step is due today: Rumi is told so. */
  due: boolean;
  /** One of this week's goals: "This week · Tue" (shown while the item is not done). */
  week: { label: string } | null;
  study: {
    id: string;
    title: string;
    scope: string | null;
    checkpoint: string | null;
    references: unknown;
  };
  grillable: boolean;
  listenable: boolean;
  /** The item as its prompt names it (ADR-033: built here, never stored). */
  prompt: PromptItem;
  /** Start's length: the item's estimate when it is one of the lengths, else 25. */
  minutes: number;
  cards: {
    id: string;
    question: string;
    change: string | null;
    points: string[];
  }[];
  edit: ItemFormItem;
};

/** The roadmap's prompt: its template, its first copy and its three follow-ups. */
export type ListPrompt = {
  roadmap: string;
  template: string | null;
  main: Scenario | null;
  followUps: Scenario[];
};

const FLOAT =
  'fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] left-1/2 z-60 m-0 max-w-[calc(100vw-32px)] [transform:translateX(-50%)] border border-primary text-[14px] [box-shadow:var(--shadow-md)] phone:bottom-[calc(84px+env(safe-area-inset-bottom,0px))]';
const TOGGLE =
  'grid min-h-14 w-full cursor-pointer grid-cols-[22px_minmax(0,1fr)_auto_16px] items-center gap-3 border-0 bg-transparent px-5 py-3 text-left text-ink [font:inherit] hover:bg-subtle focus-visible:outline-offset-[-3px] phone:grid-cols-[22px_minmax(0,1fr)_16px] phone:px-4';
const REF =
  'grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-[14.5px] text-ink no-underline hover:border-primary';
const LABEL = 'text-[12px] font-semibold tracking-[0.08em] text-meta uppercase';

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/**
 * A roadmap's part, or a Practice pattern's lessons, as one calm checklist (WI-155, shared since
 * WI-159): a tick, the title and its state. A row opens in place to what it is for (Done when),
 * what it covers in one line, and its actions: the length and Start, then Done, Copy prompt with
 * its follow-ups under the caret, and one ⋯ (Ask Rumi, Add to this week, Asked in an interview,
 * Edit, Remove). Links & note holds where to study first and the owner's note. After an item's
 * session the row asks "Done with this lesson?". Done leaves the row where it is and marks the
 * next one "Up next": the page never jumps. Keys: J and K move along the rows, D marks the open
 * one done, C copies its prompt, G asks Rumi to quiz, Esc closes it.
 */
export function ItemList({
  rows,
  openId,
  asking,
  grill: given = null,
  prompt,
  channel,
  canStart,
  days,
  sections,
  more = null,
  roadmapId = null,
  empty = 'Nothing matches here.',
  nextRule = 'started',
}: {
  rows: ItemRow[];
  /** The row open on arrival when the address names none. */
  openId: string | null;
  /** The row whose session just ended: it asks whether it is done. */
  asking: string | null;
  /** Rumi's study help with the month's budget line; else the streamed one; null while off. */
  grill?: { budget: string } | null;
  prompt: ListPrompt;
  /** Where Done · Undo floats. */
  channel: string;
  /** No session is running elsewhere: Start is offered. */
  canStart: boolean;
  /** This week's days from today, for Add to this week. */
  days: { value: string; label: string }[];
  /** The roadmap's parts, for the item form. */
  sections: string[];
  /** A long part shows its first rows (WI-159): the rest one press away. */
  more?: { href: string; left: number; all: string[]; allHref: string } | null;
  /** The roadmap's id: an item edited into another part is followed there. */
  roadmapId?: string | null;
  empty?: string;
  /**
   * Which row reads "Up next" (`up-next.ts`): a roadmap's Continue rule, or Practice's
   * Current study rule for a pattern's lessons (WI-167, T1-11).
   */
  nextRule?: UpNextRule;
}) {
  const router = useRouter();
  const streamed = useGrill();
  const grill = given ?? streamed;
  const hashId = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.replace('#item-', ''),
    () => '',
  );
  const [open, setOpen] = useState<string | null>(() =>
    hashId && rows.some((r) => r.id === hashId) ? hashId : openId,
  );
  const [seenHash, setSeenHash] = useState(hashId);
  if (hashId !== seenHash) {
    setSeenHash(hashId);
    if (hashId && rows.some((r) => r.id === hashId)) setOpen(hashId);
  }
  // A link to a row past the first page loads the whole part, then opens it.
  useEffect(() => {
    if (more && hashId && !rows.some((r) => r.id === hashId))
      if (more.all.includes(hashId))
        window.location.replace(`${more.allHref}${window.location.hash}`);
  }, [hashId, more, rows]);
  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (rows.some((r) => r.id === id)) setOpen(id);
    };
    window.addEventListener(OPEN_ITEM_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ITEM_EVENT, onOpen);
  }, [rows]);
  const [ask, setAsk] = useState<string | null>(asking);
  // The asked row comes into view once, its question first; a hashed row comes into view.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const id = asking ?? (hashId || null);
    if (!id) return;
    const el = document.getElementById(`week-item-${id}`);
    if (!el) return;
    if (asking) {
      el.scrollIntoView({ block: 'center' });
      el.querySelector<HTMLButtonElement>('[data-ask-done]')?.focus({
        preventScroll: true,
      });
    } else if (
      el.getBoundingClientRect().top < 0 ||
      el.getBoundingClientRect().top > window.innerHeight
    )
      el.scrollIntoView({ block: 'start' });
  }, [asking, hashId]);
  // Optimistic marks (WI-017): a row flips at once and puts itself back when refused.
  const [flipped, setFlipped] = useState<Map<string, Status>>(new Map());
  const [seen, setSeen] = useState(rows);
  if (seen !== rows) {
    setSeen(rows);
    if (flipped.size) {
      const n = new Map(flipped);
      for (const r of rows) if (n.get(r.id) === r.status) n.delete(r.id);
      if (n.size !== flipped.size) setFlipped(n);
    }
    // The open row left the list (removed): its neighbour opens.
    if (open && !rows.some((r) => r.id === open)) {
      const at = seen.findIndex((r) => r.id === open);
      const stays = new Set(rows.map((r) => r.id));
      const next =
        seen.slice(at + 1).find((r) => stays.has(r.id)) ??
        [...seen.slice(0, Math.max(at, 0))]
          .reverse()
          .find((r) => stays.has(r.id));
      setOpen(next?.id ?? null);
    }
  }
  const statusOf = (r: ItemRow) => flipped.get(r.id) ?? r.status;
  const [popped, setPopped] = useState<string | null>(null);
  const flip = (id: string, f: FormData) => {
    const op = f.get('op');
    const to: Status | null =
      op === 'done'
        ? 'DONE'
        : op === 'start' || op === 'reopen'
          ? 'IN_PROGRESS'
          : op === 'unstart'
            ? 'NOT_STARTED'
            : null;
    if (!to) return;
    setFlipped((m) => new Map(m).set(id, to));
    if (to === 'DONE') {
      setPopped(id);
      setTimeout(() => setPopped((p) => (p === id ? null : p)), 900);
    }
    if (ask === id) setAsk(null);
  };
  const settle = (id: string, ok: boolean | undefined) => {
    if (ok) return;
    setFlipped((m) => {
      const n = new Map(m);
      n.delete(id);
      return n;
    });
  };
  const upNext = upNextOf(rows, statusOf, nextRule);
  // The study prompt, copied by Copy prompt (ADR-033: built here, never stored). Where the
  // clipboard is refused, the text opens in a panel to copy by hand.
  const [copied, setCopied] = useState<{ id: string; text: string } | null>(
    null,
  );
  const [manual, setManual] = useState<{ id: string; text: string } | null>(
    null,
  );
  const copy = async (r: ItemRow, scenario: Scenario) => {
    const text = renderPrompt(
      prompt.template,
      { title: prompt.roadmap },
      r.prompt,
      scenario,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied({
        id: r.id,
        text: 'Copied · paste it into Claude or ChatGPT',
      });
      setTimeout(() => setCopied((c) => (c?.id === r.id ? null : c)), 4000);
    } catch {
      setManual({ id: r.id, text });
      openPanel(
        `item-prompt:${r.id}`,
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
    }
  };
  const study = (r: ItemRow, kind: 'grill' | 'listen' | 'explain') =>
    grill &&
    studyWithRumi({
      kind,
      item: r.study,
      budget: grill.budget,
      status: statusOf(r),
      revisionDue: r.due,
    });
  // Keyboard: the page's shortcut list presses these hidden buttons.
  const toggles = () => [
    ...(listRef.current?.querySelectorAll<HTMLButtonElement>(
      'button[data-item]',
    ) ?? []),
  ];
  const move = (delta: 1 | -1) => {
    const all = toggles();
    if (!all.length) return;
    const focused = all.findIndex((b) => b === document.activeElement);
    const current =
      focused >= 0 ? focused : all.findIndex((b) => b.dataset.item === open);
    const at = Math.min(all.length - 1, Math.max(0, current + delta));
    all[at].focus();
    all[at].scrollIntoView({ block: 'nearest' });
  };
  const press = (selector: string) =>
    open &&
    document
      .getElementById(`week-item-${open}`)
      ?.querySelector<HTMLElement>(selector)
      ?.click();
  // An item edited into another part is followed there, with the row open (WI-089).
  const editedSection = useRef<string | null>(null);
  const followMove = (r: ItemRow) => (result: { ok?: boolean }) => {
    const to = editedSection.current;
    editedSection.current = null;
    if (!result.ok || !to || !roadmapId || to === r.edit.section) return;
    closePanel();
    router.push(itemHref({ id: r.id, roadmapId, section: to }));
  };
  // After "Done with this lesson?", the address forgets the session it came from.
  const forgetBlock = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('block');
    router.replace(`${url.pathname}${url.search}${url.hash}`, {
      scroll: false,
    });
  };
  return (
    <div>
      <span hidden>
        <button
          type="button"
          data-shortcut="row-next"
          tabIndex={-1}
          onClick={() => move(1)}
        />
        <button
          type="button"
          data-shortcut="row-prev"
          tabIndex={-1}
          onClick={() => move(-1)}
        />
        <button
          type="button"
          data-shortcut="row-done"
          tabIndex={-1}
          onClick={() => press('button[value="done"]')}
        />
        <button
          type="button"
          data-shortcut="row-copy"
          tabIndex={-1}
          onClick={() => {
            const r = rows.find((x) => x.id === open);
            if (r && prompt.main && !r.reading && !r.problem)
              void copy(r, prompt.main);
          }}
        />
        <button
          type="button"
          data-shortcut="row-grill"
          tabIndex={-1}
          onClick={() => {
            const r = rows.find((x) => x.id === open);
            if (r?.grillable) study(r, 'grill');
          }}
        />
        <button
          type="button"
          data-shortcut="row-close"
          tabIndex={-1}
          onClick={() => {
            toggles()
              .find((b) => b.dataset.item === open)
              ?.focus();
            setOpen(null);
          }}
        />
      </span>
      {/* Done · Undo floats at the foot of the screen, wherever the row sits (WI-089). */}
      <FeedbackOutlet channel={channel} className={FLOAT} floating />
      {!rows.length && (
        <p className="m-0 px-1 py-2 text-[14px] text-meta">{empty}</p>
      )}
      <ol
        ref={listRef}
        data-ui="week-items"
        className={cn(
          'm-0 list-none rounded-xl border-2 border-outline bg-surface p-0 [box-shadow:var(--shadow-poster-sm)]',
          !rows.length && 'hidden',
        )}
      >
        {rows.map((r) => {
          const status = statusOf(r);
          const done = status === 'DONE';
          const isOpen = open === r.id;
          const flippedNow = flipped.has(r.id);
          // A pill only for a done date or a due step (WI-159, X); its words under the title on
          // a phone, and read out everywhere.
          const state = flippedNow
            ? done
              ? { text: 'Done', due: false }
              : status === 'IN_PROGRESS'
                ? { text: 'Started', due: false }
                : null
            : r.state;
          const pill = state && (state.due || done) ? state : null;
          const tags = [
            upNext === r.id && !isOpen ? 'Up next' : null,
            r.week && !done ? r.week.label : null,
            r.asked ? 'Asked' : null,
            !pill && state?.text === 'Started' ? 'Started' : null,
          ].filter(Boolean) as string[];
          return (
            <li
              key={r.id}
              id={`week-item-${r.id}`}
              data-week-item
              data-status={status.toLowerCase()}
              data-open={isOpen || undefined}
              data-up-next={upNext === r.id || undefined}
              className="scroll-mt-20 border-t border-divider first:border-t-0"
            >
              <h2 className="m-0 text-[length:inherit]">
                <button
                  type="button"
                  className={cn(
                    TOGGLE,
                    isOpen && 'bg-primary-soft hover:bg-primary-soft',
                  )}
                  data-item={r.id}
                  aria-expanded={isOpen}
                  aria-controls={`week-item-body-${r.id}`}
                  onClick={() => setOpen(isOpen ? null : r.id)}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 place-items-center rounded-full border',
                      done
                        ? 'border-success bg-success text-surface'
                        : status === 'IN_PROGRESS'
                          ? 'border-primary bg-surface'
                          : 'border-border-strong bg-surface',
                      popped === r.id &&
                        'motion-safe:animate-[silsila-pop_600ms_var(--motion-easing)]',
                    )}
                  >
                    {done && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'block text-[16px] [overflow-wrap:anywhere]',
                        done && !isOpen
                          ? 'font-medium text-ink-2'
                          : 'font-semibold',
                      )}
                    >
                      <span className="sr-only">
                        {done
                          ? 'Done'
                          : status === 'IN_PROGRESS'
                            ? 'Started'
                            : 'Not started'}
                        :{' '}
                      </span>
                      {r.title}
                    </span>
                    {(tags.length > 0 || pill) && (
                      <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-[13px] font-medium text-ink-2">
                        {pill && (
                          <span
                            className={cn(
                              'hidden phone:inline',
                              pill.due && 'text-warning-text',
                            )}
                          >
                            <span className="sr-only">, </span>
                            {pill.text}
                          </span>
                        )}
                        {tags.map((t) => (
                          <span
                            key={t}
                            className={
                              t === 'Up next' ? 'text-primary' : undefined
                            }
                            // The title already says Started to a screen reader.
                            aria-hidden={t === 'Started' || undefined}
                          >
                            <span className="sr-only">, </span>
                            {t}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      'whitespace-nowrap phone:hidden',
                      pill &&
                        'rounded-pill border px-2.5 py-[3px] text-[12.5px] font-semibold',
                      pill?.due
                        ? 'border-warning-soft bg-warning-soft text-warning-text'
                        : pill &&
                            'border-success-soft bg-success-soft text-success-text',
                    )}
                    aria-hidden="true"
                  >
                    {pill?.text ?? ''}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={cn(
                      'text-meta [transition:transform_var(--motion-fast)_var(--motion-easing)] motion-reduce:[transition:none]',
                      isOpen && 'text-primary [transform:rotate(180deg)]',
                    )}
                  />
                </button>
              </h2>
              <div
                id={`week-item-body-${r.id}`}
                hidden={!isOpen}
                className="grid gap-3 px-5 pt-1 pb-5 pl-[54px] phone:px-4"
              >
                {isOpen && (
                  <RowBody
                    r={r}
                    status={status}
                    asking={ask === r.id}
                    onNotYet={() => {
                      setAsk(null);
                      forgetBlock();
                    }}
                    onAnswered={forgetBlock}
                    flip={flip}
                    settle={settle}
                    channel={channel}
                    canStart={canStart}
                    grill={grill}
                    prompt={prompt}
                    copy={copy}
                    copied={copied?.id === r.id ? copied.text : null}
                    study={study}
                    days={days}
                  />
                )}
              </div>
              {isOpen && (
                <>
                  <SidePanel
                    id={`item-prompt:${r.id}`}
                    title="Copy the prompt"
                    variant="modal"
                  >
                    <label className="m-0 grid gap-1.5 text-[13px] text-ink-2">
                      Clipboard unavailable here; select and copy the text.
                      <textarea
                        readOnly
                        rows={12}
                        value={manual?.id === r.id ? manual.text : ''}
                        className="w-full [font-family:var(--font-mono,ui-monospace,monospace)] text-[12.5px]"
                      />
                    </label>
                  </SidePanel>
                  <SidePanel
                    id={`item-week:${r.id}`}
                    title="Add to this week"
                    variant="modal"
                  >
                    <ActionForm
                      action={addToWeekAction}
                      label={`Add ${r.title} to this week`}
                      closePanelOnSuccess
                      broadcast={channel}
                      className="grid gap-3"
                    >
                      <input
                        type="hidden"
                        name="target"
                        value={`lesson:${r.id}`}
                      />
                      <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
                        <label className="m-0 grid gap-1.5">
                          Day
                          <select name="day" defaultValue="">
                            <option value="">Any day</option>
                            {days.map((d) => (
                              <option key={d.value} value={d.value}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="m-0 grid gap-1.5">
                          Time (optional)
                          <TimeField name="startLocal" />
                        </label>
                      </div>
                      <input type="hidden" name="minutes" value={r.minutes} />
                      <Button className="justify-self-start">
                        Add to this week
                      </Button>
                    </ActionForm>
                  </SidePanel>
                  <SidePanel id={`item-edit:${r.id}`} title={`Edit ${r.title}`}>
                    <ItemForm
                      item={r.edit}
                      sections={sections}
                      onPending={(f) => {
                        editedSection.current = String(
                          f.get('section') ?? '',
                        ).trim();
                      }}
                      onSettled={followMove(r)}
                    />
                  </SidePanel>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {more && (
        <p className="mt-3 mb-0 text-center">
          <Link
            prefetch={false}
            scroll={false}
            {...buttonProps({ variant: 'secondary' })}
            href={more.href}
          >
            Show more · {more.left} left
          </Link>
        </p>
      )}
    </div>
  );
}

/** The row's buttons: one height, 40px with a mouse and 44px for a finger or on a phone. */
const ACTION =
  'min-h-10 py-0 pointer-coarse:min-h-11 phone:min-h-11 phone:px-3';
/** A square icon button beside them: the ⋯ and the prompt's caret. */
const ICON_ACTION =
  'min-h-10 min-w-10 px-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 phone:min-h-11 phone:min-w-11';

function RowBody({
  r,
  status,
  asking,
  onNotYet,
  onAnswered,
  flip,
  settle,
  channel,
  canStart,
  grill,
  prompt,
  copy,
  copied,
  study,
  days,
}: {
  r: ItemRow;
  status: Status;
  asking: boolean;
  onNotYet: () => void;
  onAnswered: () => void;
  flip: (id: string, f: FormData) => void;
  settle: (id: string, ok: boolean | undefined) => void;
  channel: string;
  canStart: boolean;
  grill: { budget: string } | null;
  prompt: ListPrompt;
  copy: (r: ItemRow, s: Scenario) => Promise<void>;
  copied: string | null;
  study: (r: ItemRow, kind: 'grill' | 'listen' | 'explain') => unknown;
  days: { value: string; label: string }[];
}) {
  const done = status === 'DONE';
  const [more, setMore] = useState(false);
  const [kept, setKept] = useState(false);
  const op = (value: string, children: React.ReactNode, className?: string) => (
    <ActionForm
      action={itemOpAction}
      broadcast={channel}
      label={
        value === 'done'
          ? `Done: ${r.title}`
          : value === 'reopen'
            ? `Not done: ${r.title}`
            : undefined
      }
      onPending={(f) => flip(r.id, f)}
      onSettled={(res) => settle(r.id, res.ok)}
      className={className}
    >
      <input type="hidden" name="id" value={r.id} />
      {children}
    </ActionForm>
  );
  // The way in: the problem, the reading, or the length and Start (the one primary).
  const lead = r.problem
    ? r.problem.href && (
        <Link
          prefetch={false}
          {...buttonProps({}, ACTION)}
          href={r.problem.href}
        >
          Open the problem
        </Link>
      )
    : r.reading
      ? r.readHref && (
          <a
            {...buttonProps(
              { variant: done ? 'secondary' : 'primary' },
              ACTION,
            )}
            href={r.readHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            Read it{' '}
            <ArrowUpRight size={15} aria-hidden="true" className="ml-1" />
          </a>
        )
      : canStart &&
        !asking &&
        (!done || r.due) && (
          <StartTarget
            target={`lesson:${r.id}`}
            title={r.title}
            minutes={r.minutes}
            variant={done ? 'secondary' : 'primary'}
          />
        );
  const prompted = !r.reading && !r.problem && !!prompt.main;
  const rumi = grill
    ? ([
        r.grillable && (['grill', 'Quiz me'] as const),
        r.listenable && (['listen', 'Read it to me'] as const),
        ['explain', 'Explain it'] as const,
      ].filter(Boolean) as (readonly [
        'grill' | 'listen' | 'explain',
        string,
      ])[])
    : [];
  const hasMore = r.links.length > 0 || !!r.learn || !!r.notes;
  return (
    <>
      {asking && !done && (
        <div
          className="grid gap-2 rounded-lg border border-primary bg-primary-soft px-4 py-3"
          role="group"
          aria-label="Done with this lesson?"
        >
          <p className="m-0 font-semibold text-ink">Done with this lesson?</p>
          <ActionForm
            action={itemOpAction}
            broadcast={channel}
            onPending={(f) => flip(r.id, f)}
            onSettled={(res) => {
              settle(r.id, res.ok);
              if (res.ok) onAnswered();
            }}
          >
            <input type="hidden" name="id" value={r.id} />
            <div className="flex flex-wrap gap-2">
              <Button name="op" value="done" data-ask-done>
                Done
              </Button>
              <Button type="button" variant="secondary" onClick={onNotYet}>
                Not yet
              </Button>
            </div>
          </ActionForm>
        </div>
      )}
      {r.checkpoint && (
        <p className="m-0 text-[15px] text-ink">
          <span className="font-semibold">Done when: </span>
          {r.checkpoint}
        </p>
      )}
      {r.covers && <Covers covers={r.covers} />}
      {r.problem && (
        <p className="m-0 text-[14.5px] text-ink-2">
          This item follows its problem in Practice: an attempt there marks it.
        </p>
      )}
      {/* [length][Start], then [Done][Copy prompt ▾][⋯]: on a phone, two lines. */}
      <div className="flex flex-wrap items-center gap-2" data-ui="item-actions">
        {lead && (
          <div className="flex items-center gap-2 phone:basis-full phone:[&_button]:min-h-11 phone:[&_select]:h-11 phone:[&_select]:min-h-11">
            {lead}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!r.problem &&
            !asking &&
            (done
              ? op(
                  'reopen',
                  <Button
                    variant="secondary"
                    name="op"
                    value="reopen"
                    className={ACTION}
                  >
                    Not done
                  </Button>,
                )
              : op(
                  'done',
                  <Button
                    variant={r.reading ? 'primary' : 'secondary'}
                    name="op"
                    value="done"
                    className={cn(ACTION, 'gap-1.5')}
                  >
                    <Check size={15} aria-hidden="true" /> Done
                  </Button>,
                ))}
          {prompted && (
            <div
              role="group"
              aria-label="Study prompt"
              className="inline-flex items-stretch"
            >
              <button
                type="button"
                {...buttonProps(
                  { variant: 'secondary' },
                  ACTION,
                  'gap-1.5',
                  prompt.followUps.length > 0 && 'rounded-r-none',
                )}
                data-copy-prompt
                onClick={() => void copy(r, prompt.main!)}
              >
                <Copy size={15} aria-hidden="true" className="phone:hidden" />{' '}
                Copy prompt
              </button>
              {prompt.followUps.length > 0 && (
                <MoreMenu
                  label="More prompts"
                  icon={<ChevronDown size={16} aria-hidden="true" />}
                  className={cn(ICON_ACTION, '-ml-px rounded-l-none')}
                >
                  {prompt.followUps.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      className={MENU_ITEM}
                      onClick={() => void copy(r, s)}
                    >
                      {s.name}
                    </button>
                  ))}
                </MoreMenu>
              )}
            </div>
          )}
          <MoreMenu label={`More for ${r.title}`} className={ICON_ACTION}>
            {/* WI-162 (audit F): Rumi's study tools straight in the menu, no middle panel. */}
            {rumi.length > 0 && (
              <div
                role="group"
                aria-label={AGENT_NAME}
                className="grid border-b border-b-divider pb-1"
              >
                <span
                  className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-[0.06em] text-meta uppercase"
                  aria-hidden="true"
                >
                  {AGENT_NAME}
                </span>
                {rumi.map(([kind, label]) => (
                  <button
                    type="button"
                    key={kind}
                    className={MENU_ITEM}
                    onClick={() => study(r, kind)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {!done && !r.problem && days.length > 0 && (
              <PanelButton panel={`item-week:${r.id}`} className={MENU_ITEM}>
                Add to this week
              </PanelButton>
            )}
            {op(
              'asked',
              <button
                className={MENU_ITEM}
                name="op"
                value={r.asked ? 'unasked' : 'asked'}
                aria-pressed={r.asked}
              >
                Asked in an interview
              </button>,
            )}
            <PanelButton panel={`item-edit:${r.id}`} className={MENU_ITEM}>
              Edit
            </PanelButton>
            {op(
              'remove',
              <button className={MENU_ITEM_DANGER} name="op" value="remove">
                Remove
              </button>,
            )}
          </MoreMenu>
        </div>
      </div>
      {/* The command bar's Quiz me and Listen press these (`#week-item-… [data-grill-open]`). */}
      {grill && (
        <span hidden>
          {r.grillable && (
            <button
              type="button"
              tabIndex={-1}
              data-grill-open
              onClick={() => study(r, 'grill')}
            />
          )}
          {r.listenable && (
            <button
              type="button"
              tabIndex={-1}
              data-listen-open
              onClick={() => study(r, 'listen')}
            />
          )}
        </span>
      )}
      {copied && (
        <p
          className="m-0 text-[14px] font-medium text-success-text"
          role="status"
        >
          <Check
            size={14}
            aria-hidden="true"
            className="mr-1 inline align-[-2px]"
          />
          {copied}
        </p>
      )}
      {r.asked && <AskedAt r={r} />}
      {r.week && (
        <p className="m-0 text-[14px] text-ink-2">
          {r.week.label}{' '}
          <Link prefetch={false} {...linkProps()} href="/calendar">
            Open Goal
          </Link>
        </p>
      )}
      {r.ladder && <Ladder id={r.id} steps={r.ladder} />}
      {(hasMore || r.cards.length > 0) && (
        <div className="flex flex-wrap gap-x-5">
          {hasMore && (
            <Toggle
              open={more}
              controls={`week-item-more-${r.id}`}
              onClick={() => setMore((m) => !m)}
            >
              Links &amp; note
            </Toggle>
          )}
          {r.cards.length > 0 && (
            <Toggle
              open={kept}
              controls={`week-item-cards-${r.id}`}
              onClick={() => setKept((k) => !k)}
            >
              Kept cards · {r.cards.length}
            </Toggle>
          )}
        </div>
      )}
      {hasMore && (
        <div
          id={`week-item-more-${r.id}`}
          hidden={!more}
          className="grid gap-4"
        >
          {more && <LinksAndNote r={r} />}
        </div>
      )}
      {r.cards.length > 0 && (
        <div id={`week-item-cards-${r.id}`} hidden={!kept}>
          {kept && <KeptCards r={r} />}
        </div>
      )}
    </>
  );
}

/** A quiet text toggle under the row: "Links & note ⌄", "Kept cards · 2 ⌄". */
function Toggle({
  open,
  controls,
  onClick,
  children,
}: {
  open: boolean;
  controls: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      {...buttonProps({ variant: 'link' }, 'gap-1 text-[14px]')}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
    >
      {children}
      <ChevronDown
        size={14}
        aria-hidden="true"
        className={cn(open && '[transform:rotate(180deg)]')}
      />
    </button>
  );
}

/**
 * "Covers:" (WI-159): the scope as one readable line, shown at once. A long line shows its
 * first points and a quiet "more" that opens the rest in place.
 */
function Covers({ covers }: { covers: NonNullable<ItemRow['covers']> }) {
  const [all, setAll] = useState(false);
  return (
    <p className="m-0 text-[14.5px] text-ink-2" data-ui="item-covers">
      <span className="font-semibold text-ink">Covers: </span>
      {all || !covers.short ? covers.text : covers.short}
      {covers.short && !all && (
        <>
          {' '}
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 text-[14px] font-medium text-meta underline underline-offset-4 [font:inherit] hover:text-ink"
            onClick={() => setAll(true)}
          >
            more<span className="sr-only"> of what it covers</span>
          </button>
        </>
      )}
    </p>
  );
}

/** The three revisions (ADR-040): each on its day, Completed or Not completed by the owner. */
function Ladder({
  id,
  steps,
}: {
  id: string;
  steps: NonNullable<ItemRow['ladder']>;
}) {
  return (
    <div className="grid gap-1">
      <p className={cn(LABEL, 'm-0')}>Revisions</p>
      <ol className="m-0 list-none p-0" aria-label="Revision dates">
        {steps.map((s) => (
          <li
            key={s.n}
            data-revision-step={s.n}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-t-divider py-2 first:border-t-0 [&_form]:m-0 [&_label]:m-0"
          >
            <span className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 text-[14.5px] phone:grid-cols-1 phone:gap-y-0.5">
              <b className="font-semibold text-ink">Revision {s.n}</b>
              <span
                className={cn(
                  'whitespace-nowrap tabular-nums',
                  s.due ? 'font-semibold text-warning-text' : 'text-ink-2',
                )}
              >
                {s.day}
                {s.due && ' · due'}
              </span>
            </span>
            <ActionForm
              action={itemRevisionStepAction}
              label={`Revision ${s.n}`}
              toast
            >
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="step" value={s.n} />
              <label>
                <span className="sr-only">Revision {s.n} status</span>
                <select
                  key={String(s.done)}
                  name="status"
                  defaultValue={s.done ? 'done' : 'open'}
                  className="m-0 h-10 min-h-10 w-auto rounded-md px-2 py-0 text-row-2 pointer-coarse:h-11 pointer-coarse:min-h-11"
                  onChange={(e) => e.currentTarget.form?.requestSubmit()}
                >
                  <option value="open">Not completed</option>
                  <option value="done">Completed</option>
                </select>
              </label>
            </ActionForm>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Where the owner said it came up, once marked Asked in an interview. */
function AskedAt({ r }: { r: ItemRow }) {
  return (
    <ActionForm
      action={askedNoteAction}
      label={`Where ${r.title} came up`}
      className="[&_fieldset]:grid"
    >
      <input type="hidden" name="id" value={r.id} />
      <label className="m-0 max-w-[360px] text-[13px] text-ink-2">
        Asked at
        <input
          name="askedNote"
          maxLength={200}
          defaultValue={r.askedNote ?? ''}
          placeholder="Amazon phone screen, Oct 2026"
          onBlur={(e) => {
            if (e.currentTarget.value !== (r.askedNote ?? ''))
              e.currentTarget.form?.requestSubmit();
          }}
        />
      </label>
    </ActionForm>
  );
}

/** Links & note (WI-159): where to study first, and the owner's note. Nothing else. */
function LinksAndNote({ r }: { r: ItemRow }) {
  return (
    <>
      {(r.links.length > 0 || r.learn) && (
        <div className="grid gap-1.5">
          <p className={cn(LABEL, 'm-0')}>Study here first</p>
          {r.links.length > 0 && (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {r.links.map((l, i) => {
                const text = (
                  <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                    {l.label}
                    {l.under && (
                      <small className="block text-[12.5px] font-normal text-ink-2">
                        {l.under}
                      </small>
                    )}
                  </span>
                );
                return (
                  <li key={`${i}:${l.href ?? l.label}`}>
                    {l.href ? (
                      <a
                        className={REF}
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {text}
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-primary">
                          {l.kind} <ExternalLink size={13} aria-hidden="true" />
                        </span>
                      </a>
                    ) : (
                      // Not an http(s) address (WI-167, SEC-6): its words, never a link.
                      <span className={cn(REF, 'hover:border-border')}>
                        {text}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {r.learn && (
            <p className="m-0 text-[14px]">
              <Link prefetch={false} {...linkProps()} href={r.learn.href}>
                {r.learn.label}
              </Link>
            </p>
          )}
        </div>
      )}
      {!r.problem && (
        <ActionForm
          action={noteAction}
          label={`Note for ${r.title}`}
          className="[&_fieldset]:m-0 [&_fieldset]:[border:0] [&_fieldset]:p-0"
        >
          <input type="hidden" name="id" value={r.id} />
          <label className="m-0 grid gap-1.5">
            <span className={LABEL}>My note</span>
            <textarea
              className="min-h-0 w-full text-[14.5px]"
              name="notes"
              rows={r.notes ? 3 : 2}
              maxLength={20000}
              defaultValue={r.notes ?? ''}
              placeholder="What tripped me up, a link, a reminder for next time"
              onBlur={(e) => {
                if (e.currentTarget.value !== (r.notes ?? ''))
                  e.currentTarget.form?.requestSubmit();
              }}
            />
          </label>
        </ActionForm>
      )}
    </>
  );
}

/** Rumi's cards the owner kept for this item, each with Remove card. */
function KeptCards({ r }: { r: ItemRow }) {
  return (
    <ul
      className="m-0 grid list-none gap-2 p-0"
      aria-label={`Kept cards for ${r.title}`}
    >
      {r.cards.map((c) => (
        <li
          key={c.id}
          className="grid gap-1 rounded-md border border-border px-3 py-2.5 [&_form]:m-0 [&_p]:m-0"
        >
          <p className="font-semibold">{c.question}</p>
          {c.change && <p className="text-[14px] text-ink-2">{c.change}</p>}
          <ul className="m-0 list-disc pl-[18px] text-[14px]">
            {c.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <ActionForm
            action={removeCardAction}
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
  );
}
