'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { itemOpAction } from '@/features/roadmap/actions';
import { MARKS as MARK_ROW, POINTS, QUESTION } from './classes';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  DRILL_CARD,
  DRILL_KEY,
  EYEBROW,
  MUTED,
  PLAIN_LIST,
} from '@/components/ui/classes';

type Mark = 'had' | 'partly' | 'missed';
const MARKS: [Mark, string][] = [
  ['had', 'Had it'],
  ['partly', 'Partly'],
  ['missed', 'Missed'],
];
type Card = {
  id: string;
  roadmapItemId: string;
  question: string;
  change: string | null;
  points: string[];
};
type Item = { id: string; title: string; href: string; roadmap: string };

/**
 * The revision deck (WI-032): one kept card at a time. Space shows the points, 1–3 marks it
 * and moves on. When every card of an item is marked, that item's Mark revised is offered;
 * nothing is marked on its own and the marks are not saved.
 */
export function RevisionDeck({
  items,
  cards,
}: {
  items: Item[];
  cards: Card[];
}) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const done = at >= cards.length;
  const card = cards[at];
  const item = card ? items.find((i) => i.id === card.roadmapItemId) : null;

  const mark = (m: Mark) => {
    if (!card) return;
    setMarks((s) => ({ ...s, [card.id]: m }));
    setOpen(false);
    setAt(at + 1);
  };
  useEffect(() => {
    heading.current?.focus();
  }, [at]);
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea')) return;
      if (e.key === ' ' && !open) {
        e.preventDefault();
        setOpen(true);
      } else if (['1', '2', '3'].includes(e.key) && open) {
        mark(MARKS[Number(e.key) - 1][0]);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Items whose every card has a mark: their own Mark revised is offered.
  const finished = items.filter((i) =>
    cards.filter((c) => c.roadmapItemId === i.id).every((c) => marks[c.id]),
  );

  if (done) {
    const count = (m: Mark) =>
      Object.values(marks).filter((v) => v === m).length;
    return (
      <section className={DRILL_CARD} aria-labelledby="deck-done">
        <h2 id="deck-done" ref={heading} tabIndex={-1}>
          That’s today’s revision.
        </h2>
        <p>
          Had it {count('had')} · Partly {count('partly')} · Missed{' '}
          {count('missed')}
        </p>
        <p className={MUTED}>These marks are not saved.</p>
        <ul className={PLAIN_LIST}>
          {finished.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 border-t border-t-divider py-2"
            >
              <span>
                <Link {...linkProps()} href={i.href} prefetch={false}>
                  {i.title}
                </Link>
                <span className={MUTED}> · {i.roadmap}</span>
              </span>
              <ActionForm
                action={itemOpAction}
                label={`Mark ${i.title} revised`}
                broadcast="deck"
                className="m-0"
              >
                <input type="hidden" name="id" value={i.id} />
                <Button size="small" name="op" value="revised">
                  <Check size={14} aria-hidden="true" /> Mark revised
                </Button>
              </ActionForm>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setMarks({});
            setAt(0);
          }}
        >
          Go through again
        </Button>
      </section>
    );
  }

  return (
    <section className={DRILL_CARD} aria-labelledby="deck-question">
      <p className={EYEBROW}>
        Card {at + 1} of {cards.length}
        {item ? ` · ${item.title}` : ''}
      </p>
      <h2 id="deck-question" ref={heading} tabIndex={-1} className={QUESTION}>
        {card.question}
      </h2>
      {card.change && <p className={MUTED}>{card.change}</p>}
      {!open ? (
        <Button type="button" onClick={() => setOpen(true)}>
          Show the points
        </Button>
      ) : (
        <>
          <ul className={POINTS}>
            {card.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className={MARK_ROW} role="group" aria-label="How did you do?">
            {MARKS.map(([m, label], i) => (
              <button
                key={m}
                type="button"
                {...buttonProps({ variant: 'secondary', size: 'small' })}
                onClick={() => mark(m)}
              >
                <span className={DRILL_KEY} aria-hidden="true">
                  {i + 1}
                </span>{' '}
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
