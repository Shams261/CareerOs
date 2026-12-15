'use client';
import { useState } from 'react';
import { clockOf, to24 } from '@/lib/time-input';
import Link from 'next/link';
import { X } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import type { ActionState } from '@/lib/action-state';
import { weekdayDate } from '@/lib/time';
import {
  answerSuggestionAction,
  applyProposalAction,
  dismissProposalAction,
  applyRequestAction,
  dismissRequestAction,
} from './actions';
import { undoAction, undoWriteAction } from '@/features/undo/actions';
import { Receipt } from './receipt';
import { HOW_IT_WENT } from '@/features/dsa/answers';
import type { CardView } from './request-domain';
import {
  REQUEST_WORDS,
  WRITE_CARD_WORDS,
  receiptDetail,
  WRITE_LINKS,
  type WriteTool,
} from '@/features/agent/text';
import {
  addGoalsLabel,
  addedGoals,
  goalsFor,
  openFor,
} from '@/features/agent/words';
import type { WriteAction } from './write-domain';
import { AGENT_NAME } from '@/features/agent/constants';
import type { Kept, Proposal, Suggestion } from './plan-domain';
import { addable } from '@/features/agent/card-rules';
import {
  CARD,
  CARD_ACTIONS,
  CARD_DONE,
  CARD_HEAD,
  CARD_REASON,
  PLAN_KIND,
  PLAN_LABEL,
  PLAN_MAIN,
  PLAN_REMOVE,
  PLAN_ROW,
  PLAN_ROW_OPEN,
  PLAN_TIME,
  QUOTED,
} from './classes';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { EYEBROW, PLAIN_LIST, ui } from '@/components/ui/classes';

// A review card's field, its label above it.
const REVIEW_LABEL = 'm-0 grid gap-1 text-[14px]';

const Ids = ({ messageId, cardId }: { messageId: string; cardId: string }) => (
  <>
    <input type="hidden" name="messageId" value={messageId} />
    <input type="hidden" name="cardId" value={cardId} />
  </>
);

/**
 * A plan Rumi proposed (WI-041): each block with its time, kind and reason; blocks that do
 * not fit say why and are never added. Add to plan writes the rest all or none, with Undo.
 */
export function ProposalCard({
  messageId,
  proposal,
  today,
}: {
  messageId: string;
  proposal: Proposal;
  today: string;
}) {
  const [status, setStatus] = useState(proposal.status);
  // WI-162: the receipt's Undo, from the stored answer after a reload or from the press.
  const [undo, setUndo] = useState<ActionState['undo'] | null>(
    proposal.status === 'applied' && proposal.blockIds?.length
      ? {
          kind: 'cancel-blocks',
          payload: {
            ids: proposal.blockIds,
            messageId,
            proposalId: proposal.id,
          },
        }
      : null,
  );
  const [undone, setUndone] = useState(false);
  // Blocks the owner took out before adding; they stay listed under Left out (WI-058).
  const [skip, setSkip] = useState<number[]>([]);
  // Times the owner changed, and blocks they added, before Add to plan (WI-107).
  const [edits, setEdits] = useState<
    Record<number, { start: string; end: string }>
  >({});
  const [editing, setEditing] = useState<number | null>(null);
  const [extra, setExtra] = useState<
    { title: string; kind: string; start: string; end: string }[]
  >([]);
  const [adding, setAdding] = useState(false);
  const can = addable(proposal, skip).length + extra.length;
  const open = status !== 'applied' && status !== 'dismissed';
  const kept = proposal.blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b, i }) => !b.conflict && !skip.includes(i));
  const leftOut = proposal.blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b, i }) => b.conflict || skip.includes(i));
  const link = openFor(proposal.day, today);
  const added =
    (undo?.payload as { ids?: string[] } | undefined)?.ids?.length ??
    proposal.blockIds?.length ??
    0;
  return (
    <div className={CARD} role="group" aria-label={goalsFor(proposal.day)}>
      <p className={CARD_HEAD}>
        <span className={EYEBROW}>{goalsFor(proposal.day)}</span>
        {proposal.day === today && <span>Today</span>}
      </p>
      {proposal.prepares && proposal.status === 'shown' && (
        <p className="text-[13px] text-ink-2">
          Next week is not prepared yet: this first adds your routines for the
          week of {weekdayDate(proposal.prepares)}, then these goals.
        </p>
      )}
      {kept.length > 0 && (
        <ul className={PLAIN_LIST}>
          {kept.map(({ b, i }) => (
            <li key={i} className={open ? PLAN_ROW_OPEN : PLAN_ROW}>
              <span className={PLAN_TIME}>
                {clockOf(edits[i]?.start ?? b.start)}–
                {clockOf(edits[i]?.end ?? b.end)}
              </span>
              <span className={PLAN_MAIN}>
                <span>
                  {b.title} <span className={PLAN_KIND}>· {b.kind}</span>
                </span>
                <span className={CARD_REASON}>{b.reason}</span>
                {open && (
                  <button
                    type="button"
                    {...buttonProps(
                      { variant: 'link' },
                      'mt-0.5 justify-self-start text-[13px] whitespace-nowrap',
                    )}
                    aria-expanded={editing === i}
                    onClick={() => setEditing(editing === i ? null : i)}
                  >
                    {editing === i ? 'Done' : 'Change time'}
                  </button>
                )}
                {open && editing === i && (
                  <span className="mt-1.5 flex flex-wrap gap-2">
                    <label className={PLAN_LABEL}>
                      Start
                      <TimeField
                        defaultValue={edits[i]?.start ?? b.start}
                        onValue={(start) =>
                          setEdits((x) => ({
                            ...x,
                            [i]: {
                              start,
                              end: x[i]?.end ?? b.end,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className={PLAN_LABEL}>
                      End
                      <TimeField
                        defaultValue={edits[i]?.end ?? b.end}
                        onValue={(end) =>
                          setEdits((x) => ({
                            ...x,
                            [i]: {
                              start: x[i]?.start ?? b.start,
                              end,
                            },
                          }))
                        }
                      />
                    </label>
                  </span>
                )}
              </span>

              {open && (
                <button
                  type="button"
                  className={PLAN_REMOVE}
                  aria-label={`Leave out ${b.title} ${clockOf(b.start)}–${clockOf(b.end)}`}
                  onClick={() => setSkip((s) => [...s, i])}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {leftOut.length > 0 && (
        <div>
          <p className={CARD_REASON}>Left out · {leftOut.length}</p>
          <ul className={ui(PLAIN_LIST, 'mt-0.5 gap-0.5')}>
            {leftOut.map(({ b, i }) => (
              <li key={i} className={CARD_REASON}>
                {clockOf(b.start)}–{clockOf(b.end)} {b.title}:{' '}
                {b.conflict ?? 'you took it out'}
                {!b.conflict && open && (
                  <>
                    {' '}
                    <button
                      type="button"
                      {...buttonProps({ variant: 'link' })}
                      onClick={() => setSkip((s) => s.filter((x) => x !== i))}
                    >
                      Put back
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {extra.length > 0 && (
        <ul className={PLAIN_LIST}>
          {extra.map((x, j) => (
            <li key={`extra-${j}`} className={open ? PLAN_ROW_OPEN : PLAN_ROW}>
              <span className={PLAN_TIME}>
                {clockOf(x.start)}–{clockOf(x.end)}
              </span>
              <span className={PLAN_MAIN}>
                <span>
                  {x.title} <span className={PLAN_KIND}>· {x.kind}</span>
                </span>
                <span className={CARD_REASON}>Added by you</span>
              </span>
              {open && (
                <button
                  type="button"
                  className={PLAN_REMOVE}
                  aria-label={`Take out ${x.title} ${clockOf(x.start)}–${clockOf(x.end)}`}
                  onClick={() => setExtra((e) => e.filter((_, k) => k !== j))}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open &&
        extra.length < 4 &&
        (adding ? (
          <form
            className="my-2 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto_auto] items-end gap-2 phone:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
            aria-label="Add a goal to this plan"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setExtra((x) => [
                ...x,
                {
                  title: String(f.get('title') ?? '').trim(),
                  kind: String(f.get('kind') ?? '').trim() || 'Technical',
                  // The field shows "9:30 PM"; the card's times are "HH:MM" (WI-178).
                  start: to24(String(f.get('start'))) ?? String(f.get('start')),
                  end: to24(String(f.get('end'))) ?? String(f.get('end')),
                },
              ]);
              setAdding(false);
            }}
          >
            <label className={PLAN_LABEL}>
              Title
              <input name="title" required maxLength={80} />
            </label>
            <label className={PLAN_LABEL}>
              Kind
              <input name="kind" maxLength={40} placeholder="DSA" />
            </label>
            <label className={PLAN_LABEL}>
              Start
              <TimeField name="start" required />
            </label>
            <label className={PLAN_LABEL}>
              End
              <TimeField name="end" required />
            </label>
            <Button
              variant="secondary"
              size="small"
              className="col-[1/-1] justify-self-start"
            >
              Add to this card
            </Button>
          </form>
        ) : (
          <button
            type="button"
            {...buttonProps(
              { variant: 'link' },
              'mx-0 mt-1.5 mb-1 block justify-self-start text-left',
            )}
            onClick={() => setAdding(true)}
          >
            + Add a goal
          </button>
        ))}
      {(status === 'applied' || undone) && (
        <Receipt
          key={status}
          label={addedGoals(added)}
          detail={weekdayDate(proposal.day)}
          link={link}
          undone={status !== 'applied'}
          undo={
            undo ? () => undoAction(undo.kind, undo.payload, undo.seal) : null
          }
          onUndone={() => {
            setUndone(true);
            setUndo(null);
            setStatus('shown');
          }}
        />
      )}
      {status === 'applied' ? null : status === 'dismissed' ? (
        <p className={CARD_DONE}>Dismissed.</p>
      ) : (
        <div className={CARD_ACTIONS}>
          {can > 0 && (
            <ActionForm
              action={applyProposalAction}
              label="Add these goals"
              onSettled={(r) => {
                if (r.ok) setUndo(r.undo ?? null);
              }}
              onSuccess={() => {
                setUndone(false);
                setStatus('applied');
              }}
            >
              <Ids messageId={messageId} cardId={proposal.id} />
              {skip.map((i) => (
                <input key={i} type="hidden" name="skip" value={i} />
              ))}
              <input
                type="hidden"
                name="edits"
                value={JSON.stringify(
                  Object.entries(edits).map(([i, t]) => ({
                    i: Number(i),
                    ...t,
                  })),
                )}
              />
              <input type="hidden" name="extra" value={JSON.stringify(extra)} />
              <Button size="small">
                {addGoalsLabel(can, !!proposal.prepares)}
              </Button>
            </ActionForm>
          )}
          <ActionForm
            action={dismissProposalAction}
            label="Dismiss these goals"
            onSuccess={() => setStatus('dismissed')}
          >
            <Ids messageId={messageId} cardId={proposal.id} />
            <Button variant="secondary" size="small">
              Dismiss
            </Button>
          </ActionForm>
        </div>
      )}
    </div>
  );
}

/** A line Rumi suggests for "Rumi knows" (WI-041); nothing is kept unless the owner keeps it. */
export function SuggestionCard({
  messageId,
  suggestion,
}: {
  messageId: string;
  suggestion: Suggestion;
}) {
  const [status, setStatus] = useState(suggestion.status);
  return (
    <div className={CARD} role="group" aria-label={`${AGENT_NAME} knows`}>
      <p className={CARD_HEAD}>
        <span className={EYEBROW}>Keep in mind?</span>
      </p>
      <p className="m-0 font-semibold">“{suggestion.text}”</p>
      <p className={CARD_REASON}>{suggestion.reason}</p>
      {status === 'shown' ? (
        <div className={CARD_ACTIONS}>
          {(['yes', 'no'] as const).map((keep) => (
            <ActionForm
              key={keep}
              action={answerSuggestionAction}
              label={keep === 'yes' ? 'Keep this line' : 'Dismiss this line'}
              onSuccess={() => setStatus(keep === 'yes' ? 'kept' : 'dismissed')}
            >
              <Ids messageId={messageId} cardId={suggestion.id} />
              <input type="hidden" name="keep" value={keep} />
              <Button
                variant={keep === 'yes' ? 'primary' : 'secondary'}
                size="small"
              >
                {keep === 'yes' ? `Keep in ${AGENT_NAME} knows` : 'Dismiss'}
              </Button>
            </ActionForm>
          ))}
        </div>
      ) : (
        <p className={CARD_DONE}>
          {status === 'kept' ? (
            <>
              Kept.{' '}
              <Link
                href="/settings#rumi-memory"
                prefetch={false}
                {...linkProps()}
              >
                {AGENT_NAME} knows
              </Link>
            </>
          ) : (
            'Dismissed.'
          )}
        </p>
      )}
    </div>
  );
}

/**
 * A card for a bigger change (WI-103): what will change, then one press to apply it, with
 * Undo where the change has one. A review card is a draft the owner edits before Save.
 */
export function RequestCard({
  messageId,
  card,
}: {
  messageId: string;
  card: CardView;
}) {
  const [status, setStatus] = useState(card.status);
  // WI-162: the receipt's Undo, from the stored answer after a reload or from the press.
  const [undo, setUndo] = useState<ActionState['undo'] | null>(
    card.canUndo
      ? { kind: 'undo-request', payload: { messageId, requestId: card.id } }
      : null,
  );
  const [undone, setUndone] = useState(false);
  // A held change (WI-162, 7.3) speaks with the change's own words.
  const words: {
    eyebrow: string;
    apply: string;
    done: string;
    final?: string;
  } =
    card.kind === 'ask_first'
      ? WRITE_CARD_WORDS[(card.args as { tool: WriteTool }).tool]
      : card.kind === 'offer_start'
        ? WRITE_CARD_WORDS.start_goal
        : REQUEST_WORDS[card.kind];
  const review =
    card.kind === 'write_review'
      ? (card.args as {
          notes: string;
          blocker?: string;
          carryForward?: string;
          rating?: number;
        })
      : null;
  return (
    <div className={CARD} role="group" aria-label={`${words.eyebrow} card`}>
      <p className={CARD_HEAD}>
        <span className={EYEBROW}>{words.eyebrow}</span>
      </p>
      <ul className={ui(PLAIN_LIST, 'list-none pl-0')}>
        {card.summary.map((line, i) => (
          <li key={i} className={i ? CARD_REASON : 'font-semibold'}>
            {line}
          </li>
        ))}
      </ul>
      {(status === 'applied' || undone) && (
        <Receipt
          key={status}
          label={words.done.replace(/\.$/, '')}
          detail={receiptDetail(card, words.apply)}
          undone={status !== 'applied'}
          undo={
            undo ? () => undoAction(undo.kind, undo.payload, undo.seal) : null
          }
          final={words.final}
          onUndone={() => {
            // The card is open again, to apply against the records as they are now.
            setUndone(true);
            setUndo(null);
            setStatus('shown');
          }}
        />
      )}
      {status === 'applied' ? null : status === 'dismissed' ? (
        <p className={CARD_DONE}>Dismissed.</p>
      ) : (
        <div className={CARD_ACTIONS}>
          <ActionForm
            action={applyRequestAction}
            label={words.apply}
            onSettled={(r) => {
              if (r.ok) setUndo(r.undo ?? null);
            }}
            onSuccess={() => {
              setUndone(false);
              setStatus('applied');
            }}
            className={review ? 'grid w-full gap-2' : undefined}
          >
            <Ids messageId={messageId} cardId={card.id} />
            {review && (
              <>
                <label className={REVIEW_LABEL}>
                  What happened
                  <textarea
                    className="w-full"
                    name="notes"
                    rows={3}
                    maxLength={2000}
                    required
                    defaultValue={review.notes}
                  />
                </label>
                <label className={REVIEW_LABEL}>
                  What got in the way
                  <input
                    className="w-full"
                    name="blocker"
                    maxLength={500}
                    defaultValue={review.blocker ?? ''}
                  />
                </label>
                <label className={REVIEW_LABEL}>
                  Carry to tomorrow
                  <input
                    className="w-full"
                    name="carryForward"
                    maxLength={500}
                    defaultValue={review.carryForward ?? ''}
                  />
                </label>
                <label className={REVIEW_LABEL}>
                  How did it go (1–5)
                  <select
                    className="w-full"
                    name="rating"
                    defaultValue={review.rating ? String(review.rating) : ''}
                  >
                    <option value="">No rating</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {card.kind === 'log_attempt' ? (
              // WI-162 (audit E): Practice's own answers; the owner's press is the attempt.
              <div className="flex flex-wrap gap-2">
                {HOW_IT_WENT.map(([value, label]) => (
                  <Button
                    key={value}
                    name="result"
                    value={value}
                    variant="secondary"
                    size="small"
                    className="phone:min-h-11"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            ) : (
              <Button
                size="small"
                className={review ? 'justify-self-start' : undefined}
              >
                {words.apply}
              </Button>
            )}
          </ActionForm>
          <ActionForm
            action={dismissRequestAction}
            label={`Dismiss this ${words.eyebrow.toLowerCase()} card`}
            onSuccess={() => setStatus('dismissed')}
          >
            <Ids messageId={messageId} cardId={card.id} />
            <Button variant="secondary" size="small">
              Dismiss
            </Button>
          </ActionForm>
        </div>
      )}
    </div>
  );
}

/**
 * The changes Rumi made in an answer (WI-102): what was done, with an Undo that stays as long
 * as the answer does; an undone change reads "Undone".
 */
export function ActionRows({
  messageId,
  actions,
}: {
  messageId: string;
  actions: WriteAction[];
}) {
  return (
    <ul
      className={ui(PLAIN_LIST, 'list-none pl-0')}
      aria-label={`Changes ${AGENT_NAME} made`}
    >
      {actions.map((a) => (
        <ActionRow key={a.id} messageId={messageId} action={a} />
      ))}
    </ul>
  );
}
function ActionRow({
  messageId,
  action,
}: {
  messageId: string;
  action: WriteAction;
}) {
  return (
    <Receipt
      as="li"
      label={action.label}
      detail={
        action.tool === 'add_note' ? (
          <q className={QUOTED}>{action.detail}</q>
        ) : (
          action.detail
        )
      }
      link={WRITE_LINKS[action.tool]}
      undone={action.status === 'undone'}
      undo={() => undoWriteAction(messageId, action.id)}
      until={action.until}
    />
  );
}

/**
 * The lines Rumi kept after an answer (WI-100): "Noted in Rumi knows: …" with Undo, which
 * removes the line; the Settings panel shows them all.
 */
export function KeptRows({ kept }: { kept: Kept[] }) {
  return (
    <ul
      className={ui(PLAIN_LIST, 'list-none pl-0')}
      aria-label={`Noted in ${AGENT_NAME} knows`}
    >
      {kept.map((k) => (
        <Receipt
          key={k.id}
          as="li"
          label={`${AGENT_NAME} knows`}
          detail={<q className={QUOTED}>{k.text}</q>}
          link={{ href: '/settings#rumi-memory', label: 'Settings' }}
          undo={() => undoAction('remove-memory', { id: k.id })}
        />
      ))}
    </ul>
  );
}
