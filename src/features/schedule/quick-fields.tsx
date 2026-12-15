'use client';
import { useRef, useState } from 'react';
import styles from './quick-fields.module.css';
import { buttonProps } from '@/components/ui/button-class';
import {
  FORM_GRID,
  TEMPLATE_CHIP,
  TEMPLATE_CHIPS,
} from '@/components/ui/classes';
import { TimeField } from '@/components/time-field';
import { categoryKey, categoryLabel } from '@/lib/categories';
import { TIME_PATTERN, clockOf, to24 } from '@/lib/time-input';
import { GENERAL_KINDS } from './kinds';

/** How many suggested kinds a goal offers as chips, before its own. */
const CHIPS = 8;
/** Lengths a block is planned in (WI-068): half an hour to an hour and a half. */
const BLOCK_LENGTHS = [30, 45, 60, 90] as const;

/** A 24-hour clock time, "09:30" (WI-158). */
const HHMM = new RegExp(`^${TIME_PATTERN}$`);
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
}: {
  defaultTitle?: string;
  defaultKind?: string;
  defaultStart: string;
  defaultEnd: string;
  defaultNote?: string;
  /** The kinds offered (WI-153): the owner's own first, then general ones. */
  kinds?: readonly string[];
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
          <TimeField
            required
            name="startLocal"
            value={start}
            onValue={(value) => {
              setStart(value);
              if (length && value) fit(value, length);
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
        <TimeField
          ref={endRef}
          required
          name="endLocal"
          value={end}
          onValue={(value) => {
            setEnd(value);
            setLength(null);
          }}
        />
      </label>
      {!editingEnd && (
        <p className={styles['quick-ends']}>
          Ends {clockOf(end)}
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
    // A start still being typed ("9", "14:3") moves nothing until it reads as a time.
    // The field shows "9:30 AM" since WI-178: read it as "HH:MM", write the end as it shows.
    const from = to24(start.current.value);
    if (!from) return;
    end.current.value = clockOf(toClock(toMinutes(from) + minutes));
    setLength(minutes);
  };
  return (
    <>
      <div className={FORM_GRID} data-ui="form-grid">
        <label>
          {startLabel}
          <TimeField
            ref={start}
            required
            name={startName}
            defaultValue={defaultStart}
            onValue={() => length && fit(length)}
          />
        </label>
        <label>
          {endLabel}
          <TimeField
            ref={end}
            required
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
