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
      <span className="attention-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className="attention-main">
        <span className="attention-label">{item.label}</span>
        <span className="attention-title">{item.title}</span>
        <span className="attention-context">{item.context}</span>
      </span>
    </>
  );
  return (
    <li className="attention-row" data-source={item.source}>
      {item.href ? (
        <Link className="attention-link" href={item.href} prefetch={false}>
          {body}
          <ChevronRight
            size={18}
            aria-hidden="true"
            className="attention-chevron"
          />
        </Link>
      ) : (
        <span className="attention-link is-static">{body}</span>
      )}
      {rest && (
        <ActionForm
          action={clearToDoAction}
          broadcast="attention"
          className="attention-read"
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
  cleared,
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
  /** To-dos the owner cleared from the bell. */
  cleared: number;
}) {
  return (
    <>
      <section aria-labelledby="bell-notes" className="mb-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 id="bell-notes" className={HEAD}>
            Notifications{unread ? ` · ${unread} new` : ''}
          </h3>
          {unread > 0 && (
            <ActionForm
              action={readAllNotificationsAction}
              broadcast="attention"
            >
              <Button variant="link">Mark all read</Button>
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
                ) : (
                  <div className="grid grid-cols-[0.6rem_minmax(0,1fr)_auto] items-baseline gap-x-2 py-2.5">
                    <span />
                    <span className="text-meta [overflow-wrap:anywhere]">
                      {n.title}
                    </span>
                    <span className="text-[0.8rem] whitespace-nowrap text-meta">
                      {n.when}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[0.92rem] text-meta">
            Nothing in the last 7 days.
          </p>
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
              <Button variant="link">Clear all</Button>
            </ActionForm>
          )}
        </div>
        {todos.length ? (
          <ul className="plain-list attention-list">
            {todos.map((item) => (
              <AttentionRow key={item.id} item={item} rest />
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[0.92rem] text-meta">
            {cleared
              ? `Nothing left here. ${cleared} cleared; the work is still on its own page.`
              : 'Nothing waits for you.'}
          </p>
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
      <ul className="plain-list attention-list">
        {view.items.map((item) => (
          <AttentionRow key={item.id} item={item} />
        ))}
      </ul>
      {view.pages > 1 && (
        <nav className="attention-pager" aria-label="Attention pages">
          <button
            type="button"
            className="button secondary small"
            disabled={view.page === 1}
            onClick={() => setPage(view.page - 1)}
          >
            Previous
          </button>
          <span className="muted">
            Page {view.page} of {view.pages}
          </span>
          <button
            type="button"
            className="button secondary small"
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
