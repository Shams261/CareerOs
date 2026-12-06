'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { drillResult, type Card, type Pick } from './deck';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  DRILL_CARD,
  DRILL_KEY,
  EYEBROW,
  MUTED,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

const level = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' } as const;

// One of the four patterns to pick: a key, the name, and a mark once the card is answered.
const OPTION =
  'flex min-h-12 w-full items-center gap-3 rounded-md border bg-none px-3.5 py-2.5 text-left text-ink focus-visible:[outline:2px_solid_var(--focus)] focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-60 [&:hover:not(:disabled)]:border-border-strong';
// Before the pick every option is the same; after it the answer is green, the owner's own
// pick keeps a strong edge and the others fade.
const OPTION_STATE = {
  open: 'cursor-pointer border-border bg-surface-2',
  answer: 'cursor-pointer border-success bg-success-soft',
  picked: 'cursor-pointer border-border-strong bg-surface-2',
  dim: 'cursor-default border-border bg-surface-2 opacity-60',
};

/**
 * Which Pattern? (WI-030): one card at a time, four patterns to choose from, then the
 * answer and its signal. The picks stay in this page; nothing is saved or recorded as an
 * attempt. Keys 1–4 pick, Enter moves on.
 */
export function WhichPattern({ deck }: { deck: Card[] }) {
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<Pick[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const card = deck[index];
  const picked = picks[index]?.picked ?? null;
  const done = index >= deck.length;

  const choose = (option: string) => {
    if (picked || !card) return;
    setPicks((p) => [...p, { answer: card.answer, picked: option }]);
  };
  useEffect(() => {
    heading.current?.focus();
  }, [index]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || picked || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= card.options.length) {
        e.preventDefault();
        choose(card.options[n - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (done) {
    const result = drillResult(picks);
    // The problems picked wrong, each a link, so the next step is one click (WI-091).
    const missed = deck.filter(
      (c, i) => picks[i] && picks[i].picked !== c.answer,
    );
    return (
      <section className={DRILL_CARD} aria-labelledby="drill-result">
        <h2 id="drill-result" ref={heading} tabIndex={-1}>
          {result.line}
        </h2>
        {result.mixedUp.length ? (
          <>
            <p className={MUTED}>Mixed up</p>
            <ul className="m-0 pl-[18px]">
              {result.mixedUp.map((pair) => (
                <li key={pair}>{pair}</li>
              ))}
            </ul>
            <p className={MUTED}>The problems</p>
            <ul className="mx-0 mt-0 mb-4 grid gap-1 pl-[18px]">
              {missed.map((c) => (
                <li key={c.problemId}>
                  <Link
                    {...linkProps()}
                    href={`/dsa/${c.problemId}`}
                    prefetch={false}
                  >
                    {c.title}
                  </Link>{' '}
                  <span className={MUTED}>· {c.answer}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>No patterns mixed up this time.</p>
        )}
        <div className={ACTIONS} data-ui="actions">
          <Button
            type="button"
            onClick={() => {
              setPicks([]);
              setIndex(0);
            }}
          >
            Drill again
          </Button>
          <Link
            {...buttonProps({ variant: 'secondary' })}
            href="/dsa"
            prefetch={false}
          >
            Back to Practice
          </Link>
        </div>
      </section>
    );
  }

  const right = picked === card.answer;
  return (
    <section className={DRILL_CARD} aria-labelledby="drill-title">
      <p className={EYEBROW}>
        Card {index + 1} of {deck.length} · {level[card.difficulty]}
      </p>
      <h2 id="drill-title" ref={heading} tabIndex={-1}>
        {card.title}
      </h2>
      <fieldset className="m-0 grid gap-2 p-0 [border:0]">
        <legend className={ui(MUTED, 'mb-1.5 text-[14px]')}>
          Which pattern solves it?
        </legend>
        {card.options.map((option, i) => {
          const state = !picked
            ? 'open'
            : option === card.answer
              ? 'answer'
              : option === picked
                ? 'picked'
                : 'dim';
          return (
            <button
              key={option}
              type="button"
              className={`${OPTION} ${OPTION_STATE[state]}`}
              aria-pressed={picked ? option === picked : undefined}
              disabled={!!picked && option !== picked && option !== card.answer}
              onClick={() => choose(option)}
            >
              <span className={DRILL_KEY} aria-hidden="true">
                {i + 1}
              </span>
              <span className="flex-1">{option}</span>
              {picked && option === card.answer && (
                <Check size={16} aria-label="The pattern" />
              )}
              {picked && option === picked && !right && (
                <X size={16} aria-label="Your pick" />
              )}
            </button>
          );
        })}
      </fieldset>
      <div aria-live="polite">
        {picked && (
          <div className="grid gap-1.5 rounded-md bg-surface-2 px-3.5 py-3">
            <p>
              <b>{right ? 'Yes' : 'Not quite'}.</b> {card.answer}
              {card.signal ? `: ${card.signal}` : '.'}
            </p>
            <p className="drill-reveal-links">
              <Link
                {...linkProps()}
                href={`/dsa/${card.problemId}`}
                prefetch={false}
              >
                Open the problem
              </Link>
            </p>
          </div>
        )}
      </div>
      {picked && (
        <Button type="button" autoFocus onClick={() => setIndex(index + 1)}>
          {index + 1 < deck.length ? 'Next card' : 'See how it went'}
        </Button>
      )}
    </section>
  );
}
