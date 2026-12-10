'use client';
/**
 * The receipt (WI-162, audit B): one row under every change Rumi made and every card the
 * owner applied. It says what changed in the screen's words, links to where it shows, and
 * keeps its Undo for as long as the answer exists: it is drawn from the answer's stored state,
 * so it is there at once, after any wait and after a reload. While an Undo runs it says
 * "Undoing…"; after it, the row is struck through and says "Undone". A change that cannot be
 * undone says so instead.
 */
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { linkProps } from '@/components/ui/button-class';
import { FORM_MESSAGE, MUTED, UNDO_LINK, ui } from '@/components/ui/classes';
import { UNDONE, UNDOING } from '@/features/agent/constants';

export type ReceiptUndo = () => Promise<{ ok: boolean; message: string }>;

export function Receipt({
  label,
  detail,
  link,
  undo,
  final,
  undone = false,
  onUndone,
  until,
  as: Tag = 'div',
}: {
  /** What changed, such as "Note added" or "Moved". */
  label: string;
  /** The day, time and title, as the screens show them. */
  detail?: ReactNode;
  /** Where the change shows ("Open Goal"). */
  link?: { href: string; label: string };
  /** Runs the stored undo; without it the row has no Undo. */
  undo?: ReceiptUndo | null;
  /** Said instead of Undo when the change cannot be undone. */
  final?: string;
  /** Already undone (from the stored answer). */
  undone?: boolean;
  onUndone?: () => void;
  /**
   * WI-162 (D18): the undo is "Cancel" and offered only until this instant (a Start's minute);
   * after it the row keeps only its link (Focus stops a session).
   */
  until?: string;
  as?: 'div' | 'li';
}) {
  const router = useRouter();
  const [gone, setGone] = useState(undone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!until) return;
    const left = Date.parse(until) - Date.now();
    if (left <= 0) {
      const t = setTimeout(() => setExpired(true), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setExpired(true), left);
    return () => clearTimeout(t);
  }, [until]);
  const canUndo = undo && !expired;
  return (
    <Tag
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-l-[3px] border-border border-l-primary bg-surface px-3 py-1.5 text-[14px] data-[status=undone]:border-l-border"
      data-ui="receipt"
      data-status={gone ? 'undone' : 'done'}
    >
      <span
        className={cn(
          'min-w-0 [overflow-wrap:anywhere]',
          gone && 'text-meta line-through',
        )}
      >
        <span className="font-semibold">{label}</span>
        {detail ? <> · {detail}</> : null}
      </span>
      {gone ? (
        <span className={MUTED}>{UNDONE}</span>
      ) : (
        <>
          {link && (
            <Link
              href={link.href}
              prefetch={false}
              {...linkProps('inline-flex min-h-6 items-center phone:min-h-11')}
            >
              {link.label}
            </Link>
          )}
          {canUndo ? (
            <button
              type="button"
              className={ui(
                UNDO_LINK,
                'inline-flex min-h-6 items-center phone:min-h-11',
              )}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={async () => {
                setBusy(true);
                setError('');
                const r = await undo().catch(() => ({
                  ok: false,
                  message: 'Not undone: no connection. Try again.',
                }));
                setBusy(false);
                if (!r.ok) return setError(r.message);
                setGone(true);
                onUndone?.();
                router.refresh();
              }}
            >
              {busy ? UNDOING : until ? 'Cancel' : 'Undo'}
            </button>
          ) : final ? (
            <span className={MUTED}>{final}</span>
          ) : null}
        </>
      )}
      {error && (
        <span role="alert" className={FORM_MESSAGE} data-ui="form-message">
          {error}
        </span>
      )}
    </Tag>
  );
}
