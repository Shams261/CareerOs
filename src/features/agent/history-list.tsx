'use client';
/**
 * History on /rumi (WI-162, audit F): the owner's conversations, Today, This week and Earlier,
 * a search field over their titles, and each row's ⋯ with Rename and Delete (Delete keeps its
 * question, and warns when changes in it can still be undone: WI-162, audit J).
 */
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { MoreMenu } from '@/components/more-menu';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { MENU_ITEM, MENU_ITEM_DANGER, MUTED } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { deleteConversationAction, renameConversationAction } from './actions';
import { HISTORY_GROUPS, matchesSearch, type HistoryRow } from './history';

function Row({ row, current }: { row: HistoryRow; current: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<'' | 'rename' | 'delete'>('');
  const here = row.id === current;
  if (mode === 'rename')
    return (
      <li className="px-1 py-1.5">
        <ActionForm
          action={renameConversationAction}
          label={`Rename ${row.title}`}
          className="grid gap-2"
          onSuccess={() => {
            setMode('');
            router.refresh();
          }}
        >
          <input type="hidden" name="id" value={row.id} />
          <label className="grid gap-1 text-[13px] text-ink-2">
            New name
            <input
              name="title"
              defaultValue={row.title}
              maxLength={60}
              required
              autoFocus
            />
          </label>
          <span className="flex flex-wrap items-center gap-3">
            <Button size="small">Save</Button>
            <button
              type="button"
              {...linkProps('inline-flex min-h-6 items-center phone:min-h-11')}
              onClick={() => setMode('')}
            >
              Cancel
            </button>
          </span>
        </ActionForm>
      </li>
    );
  if (mode === 'delete')
    return (
      <li className="px-1 py-1.5">
        <ActionForm
          action={deleteConversationAction}
          label={`Delete ${row.title}`}
          className="grid gap-2 text-[14px]"
          onSuccess={() => {
            setMode('');
            if (here) router.replace('/rumi');
            else router.refresh();
          }}
        >
          <input type="hidden" name="id" value={row.id} />
          <span>Delete “{row.title}”?</span>
          <span className="flex flex-wrap items-center gap-3">
            <Button variant="destructive" size="small">
              Delete
            </Button>
            <button
              type="button"
              {...linkProps('inline-flex min-h-6 items-center phone:min-h-11')}
              onClick={() => setMode('')}
            >
              Keep
            </button>
          </span>
        </ActionForm>
      </li>
    );
  return (
    <li className="flex items-center gap-1">
      <Link
        href={`/rumi?c=${row.id}`}
        prefetch={false}
        aria-current={here ? 'page' : undefined}
        className="grid min-w-0 flex-1 gap-0.5 rounded-md px-2.5 py-2 text-ink no-underline hover:bg-surface-2 aria-[current=page]:bg-primary-soft phone:min-h-11"
      >
        <span className="text-[14px] font-semibold [overflow-wrap:anywhere]">
          {row.title}
        </span>
        {/* Meta text on the teal tint needs the secondary ink for contrast. */}
        <span className={cn('text-[12px]', here ? 'text-ink-2' : 'text-meta')}>
          {row.when}
        </span>
      </Link>
      <MoreMenu label={`More for ${row.title}`} className="phone:size-11">
        <button
          type="button"
          className={MENU_ITEM}
          data-ui="menu-item"
          onClick={() => setMode('rename')}
        >
          Rename
        </button>
        <button
          type="button"
          className={MENU_ITEM_DANGER}
          data-ui="menu-item"
          onClick={() => setMode('delete')}
        >
          Delete
        </button>
      </MoreMenu>
    </li>
  );
}

export function HistoryList({
  rows,
  current,
}: {
  rows: HistoryRow[];
  current: string | null;
}) {
  const [query, setQuery] = useState('');
  const shown = rows.filter((r) => matchesSearch(r.title, query));
  return (
    <div className="grid min-h-0 content-start gap-3">
      {rows.length > 0 && (
        <label className="grid gap-1">
          <span className="sr-only">Search conversations</span>
          <input
            type="search"
            placeholder="Search conversations"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {rows.length === 0 && <p className={MUTED}>No conversations yet.</p>}
      {rows.length > 0 && shown.length === 0 && (
        <p className={MUTED} role="status">
          No conversation has those words.
        </p>
      )}
      {HISTORY_GROUPS.map((g) => {
        const list = shown.filter((r) => r.group === g);
        if (!list.length) return null;
        return (
          <section key={g} aria-label={g} className="grid gap-0.5">
            <h3 className="m-0 px-2.5 text-[12px] font-semibold tracking-[0.04em] text-meta uppercase">
              {g}
            </h3>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {list.map((r) => (
                <Row key={r.id} row={r} current={current} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** "New conversation", as a link to a fresh /rumi. */
export function NewConversation({ className }: { className?: string }) {
  return (
    <Link
      href="/rumi"
      prefetch={false}
      {...buttonProps({ variant: 'secondary', size: 'small' }, className)}
    >
      New conversation
    </Link>
  );
}
