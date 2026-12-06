'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, X } from 'lucide-react';
import { askRumi } from '@/features/agent/events';
import { openPanelAfterNavigation } from '@/features/command/bar';
import { AGENT_NAME } from '@/features/agent/constants';
import { answerNoticedAction } from './actions';
import type { NoticedCard } from './domain';
import { buttonProps } from '@/components/ui/button-class';
import {
  ATTENTION_CONTEXT,
  ATTENTION_ICON,
  ATTENTION_LABEL,
  ATTENTION_LINK,
  ATTENTION_MAIN,
  ATTENTION_ROW,
  ATTENTION_TITLE,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/**
 * "Rumi noticed" rows at the top of Needs attention (WI-043): a fact, one way on and Dismiss.
 * Either answer hides the row for a few days and is counted; nothing else changes.
 */
export function NoticedRows({ cards }: { cards: NoticedCard[] }) {
  const router = useRouter();
  const [gone, setGone] = useState<string[]>([]);
  const [, start] = useTransition();
  const shown = cards.filter((c) => !gone.includes(c.key));
  if (!shown.length) return null;
  const answer = (
    c: NoticedCard,
    acted: boolean,
    action: NoticedCard['action'] | null = c.action,
  ) => {
    setGone((g) => [...g, c.key]);
    start(async () => {
      await answerNoticedAction({ key: c.key, kind: c.kind, acted });
    });
    if (!acted || !action) return;
    if ('ask' in action) {
      askRumi(action.ask, (href) => router.push(href));
      return;
    }
    router.push(action.href);
    if (action.panel) openPanelAfterNavigation(action.href, action.panel);
  };
  return (
    <ul
      className={ui(PLAIN_LIST, 'look:m-0 look:mb-2')}
      aria-label={`${AGENT_NAME} noticed`}
    >
      {shown.map((c) => (
        <li
          key={c.key}
          className={ui(ATTENTION_ROW, 'look:grid')}
          data-source="rumi"
        >
          <span className={ATTENTION_LINK}>
            <span className={ATTENTION_ICON} aria-hidden="true">
              <MessageCircle size={22} />
            </span>
            <span className={ATTENTION_MAIN}>
              <span className={ATTENTION_LABEL}>{AGENT_NAME} noticed</span>
              <span className={ATTENTION_TITLE} data-ui="attention-title">
                {c.title}
              </span>
              <span className={ATTENTION_CONTEXT}>{c.context}</span>
            </span>
          </span>
          <span className="look:flex look:flex-wrap look:items-center look:gap-x-2 look:gap-y-1 look:pt-0 look:pr-3 look:pb-3 look:pl-16">
            <button
              type="button"
              {...buttonProps({ variant: 'secondary', size: 'small' })}
              onClick={() => answer(c, true)}
            >
              {c.action.label}
            </button>
            {c.alt && (
              <button
                type="button"
                {...buttonProps({ variant: 'secondary', size: 'small' })}
                onClick={() => answer(c, true, c.alt)}
              >
                {c.alt.label}
              </button>
            )}
            {/* The pattern coach (WI-106): Keep going rests the card three days. */}
            {c.keepGoing ? (
              <button
                type="button"
                {...buttonProps(
                  { variant: 'link' },
                  'look:inline-flex look:min-h-8 look:items-center look:gap-1 look:pointer-coarse:min-h-8',
                )}
                aria-label={`Keep going: ${c.title}`}
                onClick={() => answer(c, true, null)}
              >
                Keep going
              </button>
            ) : (
              <button
                type="button"
                {...buttonProps(
                  { variant: 'link' },
                  'look:inline-flex look:min-h-8 look:items-center look:gap-1 look:pointer-coarse:min-h-8',
                )}
                aria-label={`Dismiss: ${c.title}`}
                onClick={() => answer(c, false)}
              >
                <X size={14} aria-hidden="true" />
                Dismiss
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
