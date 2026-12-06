'use client';
import { useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Briefcase,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Route,
} from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  readAllNotificationsAction,
  readNotificationAction,
} from '@/server/actions';
import { clearToDoAction } from './actions';
import { todoKey } from './bell';
import { attentionPage, type AttentionItem } from './domain';
import { buttonProps } from '@/components/ui/button-class';
import {
  ATTENTION_CHEVRON,
  ATTENTION_CONTEXT,
  ATTENTION_ICON,
  ATTENTION_LABEL,
  ATTENTION_LINK,
  ATTENTION_MAIN,
  ATTENTION_ROW,
  ATTENTION_TITLE,
  MUTED,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

const icons = {
  'interview-prep': Briefcase,
  job: Briefcase,
  practice: Code2,
  roadmap: Route,
  notification: Bell,
  weekly: ClipboardCheck,
} as const;

/** One attention row: a neutral icon tile, the category label, title, due context, one way on. */
function AttentionRow({
  item,
  rest = false,
}: {
  item: AttentionItem;
  /** In the bell: "Clear" takes the row off the bell. */
  rest?: boolean;
}) {
  const Icon = icons[item.source];
  const body = (
    <>
      <span className={ATTENTION_ICON} aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className={ATTENTION_MAIN}>
        <span className={ATTENTION_LABEL}>{item.label}</span>
        <span className={ATTENTION_TITLE} data-ui="attention-title">
          {item.title}
        </span>
        <span className={ATTENTION_CONTEXT}>{item.context}</span>
      </span>
    </>
  );
  return (
    <li className={ATTENTION_ROW} data-source={item.source}>
      {item.href ? (
        <Link className={ATTENTION_LINK} href={item.href} prefetch={false}>
          {body}
          <ChevronRight
            size={18}
            aria-hidden="true"
            className={ATTENTION_CHEVRON}
          />
        </Link>
      ) : (
        <span className={ATTENTION_LINK}>{body}</span>
      )}
      {rest && (
        <ActionForm
          action={clearToDoAction}
          broadcast="attention"
          className="pb-2 pl-[66px] [&_fieldset]:m-0 [&_fieldset]:border-0 [&_fieldset]:p-0"
        >
          <input type="hidden" name="key" value={todoKey(item)} />
          <Button variant="link" aria-label={`Clear: ${item.title}`}>
            Clear
          </Button>
        </ActionForm>
      )}
    </li>
  );
}

const HEAD =
  'm-0 text-[0.72rem] font-bold tracking-[0.1em] text-meta uppercase';

/**
 * The bell's two lists (2026-12-04). Notifications first: unread ones are dark with a dot and
 * a press marks one read; "Mark all read" clears them together. Then To do, each row with
 * "Clear", and "Clear all".
 */
export function BellLists({
  notes,
  unread,
  todos,
}: {
  notes: {
    id: string;
    title: string;
    body: string;
    when: string;
    unread: boolean;
  }[];
  unread: number;
  todos: AttentionItem[];
}) {
  return (
    <>
      <section aria-labelledby="bell-notes" className="mb-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 id="bell-notes" className={HEAD}>
            New{unread ? ` · ${unread}` : ''}
          </h3>
          {unread > 0 && (
            <ActionForm
              action={readAllNotificationsAction}
              broadcast="attention"
            >
              <Button variant="link" aria-label="Clear all notifications">
                Clear all
              </Button>
            </ActionForm>
          )}
        </div>
        {notes.length ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {notes.map((n) => (
              <li
                key={n.id}
                className="border-t border-divider first:border-t-0"
              >
                {n.unread ? (
                  <ActionForm action={readNotificationAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <button className="grid w-full cursor-pointer grid-cols-[0.6rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-0 bg-transparent px-0 py-2.5 text-left hover:bg-surface-2">
                      <span
                        aria-hidden="true"
                        className="size-2 self-center rounded-full bg-primary"
                      />
                      <span className="font-semibold text-ink [overflow-wrap:anywhere]">
                        <span className="sr-only">Mark read: </span>
                        {n.title}
                      </span>
                      <span className="text-[0.8rem] whitespace-nowrap text-meta">
                        {n.when}
                      </span>
                      {n.body && (
                        <span className="col-start-2 col-end-4 line-clamp-3 text-[0.88rem] text-ink-2 [overflow-wrap:anywhere]">
                          {n.body}
                        </span>
                      )}
                    </button>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[0.92rem] text-meta">Nothing new.</p>
        )}
      </section>
      <section aria-labelledby="bell-todo">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 id="bell-todo" className={HEAD}>
            To do{todos.length ? ` · ${todos.length}` : ''}
          </h3>
          {todos.length > 1 && (
            <ActionForm action={clearToDoAction} broadcast="attention">
              {todos.map((t) => (
                <input key={t.id} type="hidden" name="key" value={todoKey(t)} />
              ))}
              <Button variant="link" aria-label="Clear all to-dos">
                Clear all
              </Button>
            </ActionForm>
          )}
        </div>
        {todos.length ? (
          <ul className={ui(PLAIN_LIST, 'look:m-0')}>
            {todos.map((item) => (
              <AttentionRow key={item.id} item={item} rest />
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[0.92rem] text-meta">Nothing waits for you.</p>
        )}
      </section>
    </>
  );
}

/** The full queue, twenty rows at a time, in the attention panel. */
export function AttentionPages({ items }: { items: AttentionItem[] }) {
  const [page, setPage] = useState(1);
  const view = attentionPage(items, page);
  return (
    <>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        {view.items.map((item) => (
          <AttentionRow key={item.id} item={item} />
        ))}
      </ul>
      {view.pages > 1 && (
        <nav
          className="mt-3 flex items-center justify-between gap-3"
          aria-label="Attention pages"
        >
          <button
            type="button"
            {...buttonProps({ variant: 'secondary', size: 'small' })}
            disabled={view.page === 1}
            onClick={() => setPage(view.page - 1)}
          >
            Previous
          </button>
          <span className={MUTED}>
            Page {view.page} of {view.pages}
          </span>
          <button
            type="button"
            {...buttonProps({ variant: 'secondary', size: 'small' })}
            disabled={view.page === view.pages}
            onClick={() => setPage(view.page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  );
}
