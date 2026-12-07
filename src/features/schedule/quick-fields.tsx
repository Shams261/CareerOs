'use client';
import { useRef, useState } from 'react';
import styles from './quick-fields.module.css';
import { buttonProps } from '@/components/ui/button-class';
import {
  FORM_GRID,
  TEMPLATE_CHIP,
  TEMPLATE_CHIPS,
} from '@/components/ui/classes';
import { categoryKey, categoryLabel } from '@/lib/categories';
import { GENERAL_KINDS } from './kinds';

/** How many suggested kinds a goal offers as chips, before its own. */
const CHIPS = 8;
/** Lengths a block is planned in (WI-068): half an hour to an hour and a half. */
const BLOCK_LENGTHS = [30, 45, 60, 90] as const;

/** A 24-hour clock time, "09:30" (WI-158). */
const HHMM_PATTERN = '([01][0-9]|2[0-3]):[0-5][0-9]';
const HHMM = new RegExp(`^${HHMM_PATTERN}$`);
const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toClock = (minutes: number) => {
  const m = Math.min(minutes, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const lengthLabel = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : minutes % 60
      ? `${minutes / 60} hours`
      : `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
/** A stored key (SYSTEM_DESIGN) reads as words; the owner's own words stay as written. */
const kindLabel = (value: string) =>
  value && value === categoryKey(value) ? categoryLabel(value) : value;

/**
 * A block in three lines (WI-071): what, which kind, and when for how long. A length chip
 * sets the end from the start; the end reads as "Ends 11:15" and opens as a field only on
 * "change". A note sits behind one link. Adding and editing a block use the same fields.
 */
export function QuickBlockFields({
  defaultTitle = '',
  defaultKind = 'Other',
  defaultStart,
  defaultEnd,
  defaultNote = '',
  kinds: offered = GENERAL_KINDS,
  clock24 = false,
}: {
  defaultTitle?: string;
  defaultKind?: string;
  defaultStart: string;
  defaultEnd: string;
  defaultNote?: string;
  /** The kinds offered (WI-153): the owner's own first, then general ones. */
  kinds?: readonly string[];
  /**
   * Times typed as 24-hour "HH:MM" (WI-158, UX-16): a browser's time picker follows its locale
   * and may show "09:00 AM", against the app's 24-hour clock.
   */
  clock24?: boolean;
}) {
  const [kind, setKind] = useState<string>(defaultKind);
  // The goal's own kind is always a chip, in place of the suggestion that is the same kind.
  const base = offered.slice(0, CHIPS);
  const same = (k: string) => categoryKey(k) === categoryKey(defaultKind);
  const kinds = base.some(same)
    ? base.map((k) => (same(k) ? defaultKind : k))
    : [...base, defaultKind];
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(defaultEnd);
  const initial = toMinutes(defaultEnd) - toMinutes(defaultStart);
  const [length, setLength] = useState<number | null>(
    (BLOCK_LENGTHS as readonly number[]).includes(initial) ? initial : null,
  );
  const [editingEnd, setEditingEnd] = useState(false);
  const [noting, setNoting] = useState(!!defaultNote);
  const endRef = useRef<HTMLInputElement>(null);
  const fit = (from: string, minutes: number) => {
    if (!HHMM.test(from)) return;
    setEnd(toClock(toMinutes(from) + minutes));
    setLength(minutes);
  };
  /** The time field: the browser's picker, or a 24-hour text field. */
  const clock = clock24
    ? {
        type: 'text',
        inputMode: 'numeric' as const,
        pattern: HHMM_PATTERN,
        placeholder: 'HH:MM',
        maxLength: 5,
        title: 'A 24-hour time, such as 09:30 or 18:00',
      }
    : { type: 'time' };
  return (
    <>
      <label>
        Title
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={defaultTitle}
          placeholder="What will you work on?"
          autoFocus
        />
      </label>
      <fieldset className={styles['quick-kinds']}>
        <legend>Kind</legend>
        <input type="hidden" name="category" value={kind} />
        <div className={TEMPLATE_CHIPS} data-ui="template-chips">
          {kinds.map((value) => (
            <button
              key={value}
              type="button"
              className={TEMPLATE_CHIP}
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
            >
              {kindLabel(value)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className={styles['quick-when']}>
        <label className="quick-start">
          Start time
          <input
            required
            {...clock}
            name="startLocal"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (length && e.target.value) fit(e.target.value, length);
            }}
          />
        </label>
        <fieldset
          className={`${styles['quick-kinds']} ${styles['quick-length']}`}
        >
          <legend>Length</legend>
          <div className={TEMPLATE_CHIPS} data-ui="template-chips">
            {BLOCK_LENGTHS.map((d) => (
              <button
                key={d}
                type="button"
                className={TEMPLATE_CHIP}
                aria-pressed={length === d}
                onClick={() => fit(start, d)}
              >
                {lengthLabel(d)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <label className="quick-end" hidden={!editingEnd}>
        End time
        <input
          ref={endRef}
          required
          {...clock}
          name="endLocal"
          value={end}
          onChange={(e) => {
            setEnd(e.target.value);
            setLength(null);
          }}
        />
      </label>
      {!editingEnd && (
        <p className={styles['quick-ends']}>
          Ends {end}
          {' · '}
          <button
            type="button"
            {...buttonProps({ variant: 'link' })}
            onClick={() => {
              setEditingEnd(true);
              setTimeout(() => endRef.current?.focus(), 0);
            }}
          >
            change
          </button>
        </p>
      )}
      {noting ? (
        <label>
          Note
          <input
            name="description"
            maxLength={1000}
            defaultValue={defaultNote}
            placeholder="What this goal is for"
            autoFocus={!defaultNote}
          />
        </label>
      ) : (
        <p className={styles['quick-note-line']}>
          <input type="hidden" name="description" value="" />
          <button
            type="button"
            {...buttonProps({ variant: 'link' }, styles['quick-note-toggle'])}
            onClick={() => setNoting(true)}
          >
            + Add a note
          </button>
        </p>
      )}
    </>
  );
}

/**
 * Two times and a row of length chips: a chip sets the end from the start, a new start keeps
 * the chosen length, and the end stays editable (WI-067). Log time uses it.
 */
export function LengthFields({
  startName,
  endName,
  startLabel,
  endLabel,
  defaultStart,
  defaultEnd,
  lengths,
}: {
  startName: string;
  endName: string;
  startLabel: string;
  endLabel: string;
  defaultStart: string;
  defaultEnd: string;
  lengths: readonly number[];
}) {
  const start = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLInputElement>(null);
  const initial = toMinutes(defaultEnd) - toMinutes(defaultStart);
  const [length, setLength] = useState<number | null>(
    lengths.includes(initial) ? initial : null,
  );
  const fit = (minutes: number) => {
    if (!start.current || !end.current) return;
    end.current.value = toClock(toMinutes(start.current.value) + minutes);
    setLength(minutes);
  };
  return (
    <>
      <div className={FORM_GRID} data-ui="form-grid">
        <label>
          {startLabel}
          <input
            ref={start}
            required
            type="time"
            name={startName}
            defaultValue={defaultStart}
            onChange={() => length && fit(length)}
          />
        </label>
        <label>
          {endLabel}
          <input
            ref={end}
            required
            type="time"
            name={endName}
            defaultValue={defaultEnd}
            onChange={() => setLength(null)}
          />
        </label>
      </div>
      <fieldset className={styles['quick-kinds']}>
        <legend>Length</legend>
        <div className={TEMPLATE_CHIPS} data-ui="template-chips">
          {lengths.map((d) => (
            <button
              key={d}
              type="button"
              className={TEMPLATE_CHIP}
              aria-pressed={length === d}
              onClick={() => fit(d)}
            >
              {lengthLabel(d)}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
