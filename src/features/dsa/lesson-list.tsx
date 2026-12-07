'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Check, ChevronDown } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { MoreMenu } from '@/components/more-menu';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import { buttonProps } from '@/components/ui/button-class';
import { MENU_ITEM, MENU_ITEM_DANGER } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { AGENT_NAME, studyWithRumi } from '@/lib/rumi';
import {
  askedNoteAction,
  itemOpAction,
  noteAction,
} from '@/features/roadmap/actions';
import { addLinkedGoalAction } from '@/features/week/actions';

/** One mark on a lesson as its own form; its answer (Done · Undo) floats at the foot. */
function Op({
  id,
  op,
  flip,
  settle,
  children,
}: {
  id: string;
  op: string;
  flip: (id: string, f: FormData) => void;
  settle: (id: string, ok: boolean | undefined) => void;
  children: ReactNode;
}) {
  return (
    <ActionForm
      action={itemOpAction}
      broadcast="practice-lessons"
      label={op === 'done' ? 'Mark done' : undefined}
      onPending={(f) => flip(id, f)}
      onSettled={(r) => settle(id, r.ok)}
    >
      <input type="hidden" name="id" value={id} />
      {children}
    </ActionForm>
  );
}

type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
export type LessonView = {
  id: string;
  title: string;
  status: Status;
  /** A reading: a link to read and Mark done; no Start and no revision. */
  reading: boolean;
  /** Where a reading is read. */
  readHref: string | null;
  checkpoint: string | null;
  /** One short paragraph of what it covers. */
  scope: string | null;
  notes: string | null;
  asked: boolean;
  askedNote: string | null;
  /** Its revision is due today: Revised is offered beside Start. */
  revise: boolean;
  /** What Rumi is told when asked about it. */
  study: {
    id: string;
    title: string;
    scope: string | null;
    checkpoint: string | null;
    references: unknown;
  };
  grillable: boolean;
  listenable: boolean;
};
/** What the server draws for a lesson: its Start, the study prompt and the edit form. */
export type LessonSlots = {
  start: ReactNode;
  prompt: ReactNode;
  edit: ReactNode;
};

const FLOAT =
  'fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] left-1/2 z-60 m-0 max-w-[calc(100vw-32px)] [transform:translateX(-50%)] border border-primary text-[14px] [box-shadow:var(--shadow-md)] phone:bottom-[calc(84px+env(safe-area-inset-bottom,0px))]';
const TOGGLE =
  'grid min-h-14 w-full cursor-pointer grid-cols-[22px_minmax(0,1fr)_auto_16px] items-center gap-3 border-0 bg-transparent px-5 py-3 text-left text-ink [font:inherit] hover:bg-subtle focus-visible:outline-offset-[-3px] phone:px-4';

/**
 * A pattern's lessons as one calm checklist (WI-155): a tick, the title and "Done" when done.
 * A row opens in place to what it is for (Done when, a short scope) and its actions: Start, Mark
 * done and one ⋯ with the rest. After a lesson's session the row asks "Done with this lesson?".
 * Practice's own list: the Roadmap page keeps its item cards (`WeekItems`) as they were.
 */
export function LessonList({
  lessons,
  slots,
  openId,
  asking,
  grill,
}: {
  lessons: LessonView[];
  slots: Record<string, LessonSlots>;
  /** The lesson open on arrival: the one the address names. */
  openId: string | null;
  /** The lesson whose session just ended: it asks whether it is done. */
  asking: string | null;
  /** Rumi's study help, with the month's budget line; null while it is off. */
  grill: { budget: string } | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(openId);
  const [ask, setAsk] = useState<string | null>(asking);
  // Done flips the row at once and moves the open row to the next lesson left (WI-088).
  const [flipped, setFlipped] = useState<Map<string, Status>>(new Map());
  const statusOf = (l: LessonView) => flipped.get(l.id) ?? l.status;
  const [seen, setSeen] = useState(lessons);
  if (seen !== lessons) {
    setSeen(lessons);
    if (flipped.size) {
      const n = new Map(flipped);
      for (const l of lessons) if (n.get(l.id) === l.status) n.delete(l.id);
      if (n.size !== flipped.size) setFlipped(n);
    }
  }
  const listRef = useRef<HTMLOListElement>(null);
  // The asked row comes into view once, with its question first.
  useEffect(() => {
    if (!asking) return;
    const el = document.getElementById(`lesson-${asking}`);
    el?.scrollIntoView({ block: 'center' });
    el?.querySelector<HTMLButtonElement>('[data-ask-done]')?.focus({
      preventScroll: true,
    });
  }, [asking]);
  const flip = (id: string, f: FormData) => {
    const op = f.get('op');
    const to: Status | null =
      op === 'done' ? 'DONE' : op === 'reopen' ? 'IN_PROGRESS' : null;
    if (!to) return;
    setFlipped((m) => new Map(m).set(id, to));
    if (to === 'DONE' && open === id) {
      const at = lessons.findIndex((l) => l.id === id);
      const next = [...lessons.slice(at + 1), ...lessons.slice(0, at)].find(
        (l) => statusOf(l) !== 'DONE',
      );
      setOpen(next?.id ?? null);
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
  // Keyboard: the page's shortcut list presses these hidden buttons.
  const toggles = () => [
    ...(listRef.current?.querySelectorAll<HTMLButtonElement>(
      'button[data-lesson]',
    ) ?? []),
  ];
  const move = (delta: 1 | -1) => {
    const all = toggles();
    if (!all.length) return;
    const focused = all.findIndex((b) => b === document.activeElement);
    const current =
      focused >= 0 ? focused : all.findIndex((b) => b.dataset.lesson === open);
    const at = Math.min(all.length - 1, Math.max(0, current + delta));
    all[at].focus();
    all[at].scrollIntoView({ block: 'nearest' });
  };
  const study = (l: LessonView, kind: 'grill' | 'listen' | 'explain') =>
    grill &&
    studyWithRumi({
      kind,
      item: l.study,
      budget: grill.budget,
      status: statusOf(l),
      revisionDue: l.revise,
    });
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
          onClick={() =>
            document
              .getElementById(`lesson-${open}`)
              ?.querySelector<HTMLButtonElement>(
                'button[value="revised"], button[value="done"]',
              )
              ?.click()
          }
        />
        <button
          type="button"
          data-shortcut="row-close"
          tabIndex={-1}
          onClick={() => {
            toggles()
              .find((b) => b.dataset.lesson === open)
              ?.focus();
            setOpen(null);
          }}
        />
      </span>
      {/* Done · Undo floats at the foot of the screen, wherever the row sits (WI-089). */}
      <FeedbackOutlet channel="practice-lessons" className={FLOAT} floating />
      <ol
        ref={listRef}
        className="m-0 list-none overflow-hidden rounded-xl border border-border bg-surface p-0"
      >
        {lessons.map((l) => {
          const status = statusOf(l);
          const done = status === 'DONE';
          const isOpen = open === l.id;
          const slot = slots[l.id];
          return (
            <li
              key={l.id}
              id={`lesson-${l.id}`}
              data-lesson-row
              data-status={status.toLowerCase()}
              data-open={isOpen || undefined}
              className="scroll-mt-20 border-t border-divider first:border-t-0"
            >
              <h2 className="m-0 text-[length:inherit]">
                <button
                  type="button"
                  className={cn(
                    TOGGLE,
                    isOpen && 'bg-primary-soft hover:bg-primary-soft',
                  )}
                  data-lesson={l.id}
                  aria-expanded={isOpen}
                  aria-controls={`lesson-body-${l.id}`}
                  onClick={() => setOpen(isOpen ? null : l.id)}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 place-items-center rounded-full border',
                      done
                        ? 'border-success bg-success text-surface'
                        : 'border-border-strong bg-surface',
                    )}
                  >
                    {done && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span
                    className={cn(
                      'min-w-0 text-[16px] [overflow-wrap:anywhere]',
                      done && !isOpen
                        ? 'font-medium text-ink-2'
                        : 'font-semibold',
                    )}
                  >
                    {l.title}
                  </span>
                  <span className="text-[13px] whitespace-nowrap text-meta">
                    {done ? (l.revise ? 'Revise today' : 'Done') : ''}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={cn(
                      'text-meta [transition:transform_var(--motion-fast)_var(--motion-easing)]',
                      isOpen && '[transform:rotate(180deg)]',
                    )}
                  />
                </button>
              </h2>
              <div
                id={`lesson-body-${l.id}`}
                hidden={!isOpen}
                className="grid gap-3 px-5 pt-1 pb-5 pl-[54px] phone:px-4"
              >
                {isOpen && (
                  <>
                    {ask === l.id && !done && (
                      <div
                        className="grid gap-2 rounded-lg border border-primary bg-primary-soft px-4 py-3"
                        role="group"
                        aria-label="Done with this lesson?"
                      >
                        <p className="m-0 font-semibold text-ink">
                          Done with this lesson?
                        </p>
                        <ActionForm
                          action={itemOpAction}
                          broadcast="practice-lessons"
                          onPending={(f) => flip(l.id, f)}
                          onSettled={(r) => {
                            settle(l.id, r.ok);
                            if (r.ok) router.replace(`/dsa/learn/${l.id}`);
                          }}
                        >
                          <input type="hidden" name="id" value={l.id} />
                          <div className="flex flex-wrap gap-2">
                            <Button name="op" value="done" data-ask-done>
                              Done
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => {
                                setAsk(null);
                                router.replace(`/dsa/learn/${l.id}`);
                              }}
                            >
                              Not yet
                            </Button>
                          </div>
                        </ActionForm>
                      </div>
                    )}
                    {l.checkpoint && (
                      <p className="m-0 text-[15px] text-ink">
                        <span className="font-semibold">Done when: </span>
                        {l.checkpoint}
                      </p>
                    )}
                    {l.scope && (
                      <p className="m-0 text-[14.5px] leading-relaxed text-ink-2">
                        {l.scope}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {l.reading
                        ? l.readHref && (
                            <a
                              {...buttonProps({
                                variant: done ? 'secondary' : 'primary',
                              })}
                              href={l.readHref}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Read it{' '}
                              <ArrowUpRight
                                size={15}
                                aria-hidden="true"
                                className="ml-1"
                              />
                            </a>
                          )
                        : (!done || l.revise) && ask !== l.id && slot?.start}
                      {!done && ask !== l.id && (
                        <Op id={l.id} op="done" flip={flip} settle={settle}>
                          <Button variant="secondary" name="op" value="done">
                            Mark done
                          </Button>
                        </Op>
                      )}
                      {done && l.revise && !l.reading && (
                        <Op id={l.id} op="revised" flip={flip} settle={settle}>
                          <Button variant="secondary" name="op" value="revised">
                            Revised
                          </Button>
                        </Op>
                      )}
                      <MoreMenu label={`More for ${l.title}`}>
                        {!l.reading && (
                          <PanelButton
                            panel={`lesson-prompt:${l.id}`}
                            className={MENU_ITEM}
                          >
                            Copy the study prompt
                          </PanelButton>
                        )}
                        {grill && l.grillable && (
                          <button
                            type="button"
                            className={MENU_ITEM}
                            data-grill-open
                            onClick={() => study(l, 'grill')}
                          >
                            Ask {AGENT_NAME}: Grill me
                          </button>
                        )}
                        {grill && l.listenable && (
                          <button
                            type="button"
                            className={MENU_ITEM}
                            onClick={() => study(l, 'listen')}
                          >
                            Ask {AGENT_NAME}: Read it to me
                          </button>
                        )}
                        {grill && (
                          <button
                            type="button"
                            className={MENU_ITEM}
                            onClick={() => study(l, 'explain')}
                          >
                            Ask {AGENT_NAME}: Explain it
                          </button>
                        )}
                        {/* One of this week's goals (WI-152); a time is set on the Goal page. */}
                        {!done && (
                          <ActionForm
                            action={addLinkedGoalAction}
                            label={`Add ${l.title} to this week`}
                            broadcast="practice-lessons"
                            toast
                          >
                            <input
                              type="hidden"
                              name="target"
                              value={`lesson:${l.id}`}
                            />
                            <button className={MENU_ITEM}>
                              Add to this week
                            </button>
                          </ActionForm>
                        )}
                        <PanelButton
                          panel={`lesson-note:${l.id}`}
                          className={MENU_ITEM}
                        >
                          {l.notes ? 'Note' : 'Add a note'}
                        </PanelButton>
                        <Op id={l.id} op="asked" flip={flip} settle={settle}>
                          <button
                            className={MENU_ITEM}
                            name="op"
                            value={l.asked ? 'unasked' : 'asked'}
                            aria-pressed={l.asked}
                          >
                            Asked in an interview
                          </button>
                        </Op>
                        <PanelButton
                          panel={`lesson-edit:${l.id}`}
                          className={MENU_ITEM}
                        >
                          Edit
                        </PanelButton>
                        {done && (
                          <Op id={l.id} op="reopen" flip={flip} settle={settle}>
                            <button
                              className={MENU_ITEM}
                              name="op"
                              value="reopen"
                            >
                              Not done
                            </button>
                          </Op>
                        )}
                        <Op id={l.id} op="remove" flip={flip} settle={settle}>
                          <button
                            className={MENU_ITEM_DANGER}
                            name="op"
                            value="remove"
                          >
                            Remove
                          </button>
                        </Op>
                      </MoreMenu>
                    </div>
                    <SidePanel
                      id={`lesson-prompt:${l.id}`}
                      title="Copy the study prompt"
                      variant="modal"
                    >
                      {slot?.prompt}
                    </SidePanel>
                    <SidePanel
                      id={`lesson-note:${l.id}`}
                      title={`Note · ${l.title}`}
                      variant="modal"
                    >
                      <ActionForm
                        action={noteAction}
                        label={`Note for ${l.title}`}
                        closePanelOnSuccess
                        className="grid gap-3"
                      >
                        <input type="hidden" name="id" value={l.id} />
                        <label className="m-0 grid gap-1.5">
                          Note
                          <textarea
                            name="notes"
                            rows={5}
                            maxLength={20000}
                            defaultValue={l.notes ?? ''}
                            placeholder="What tripped me up, a link, a reminder for next time"
                          />
                        </label>
                        <Button className="justify-self-start">
                          Save note
                        </Button>
                      </ActionForm>
                      {l.asked && (
                        <ActionForm
                          action={askedNoteAction}
                          label={`Where ${l.title} came up`}
                          className="mt-5 grid gap-3"
                        >
                          <input type="hidden" name="id" value={l.id} />
                          <label className="m-0 grid gap-1.5">
                            Asked at
                            <input
                              name="askedNote"
                              maxLength={200}
                              defaultValue={l.askedNote ?? ''}
                              placeholder="Amazon phone screen, Oct 2026"
                            />
                          </label>
                          <Button
                            variant="secondary"
                            className="justify-self-start"
                          >
                            Save
                          </Button>
                        </ActionForm>
                      )}
                    </SidePanel>
                    <SidePanel
                      id={`lesson-edit:${l.id}`}
                      title={`Edit ${l.title}`}
                    >
                      {slot?.edit}
                    </SidePanel>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
