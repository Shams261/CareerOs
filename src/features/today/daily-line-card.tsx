'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSecondTick } from '@/lib/clock-tick';
import { RefreshCw } from 'lucide-react';
import { clockLabel, dailyQuote, greeting, type DayPart } from './daily-line';
import styles from './daily-line.module.css';
import { buttonProps } from '@/components/ui/button-class';
import { CHECK } from '@/components/ui/classes';

/**
 * The daily line is a per-browser choice (Settings → Appearance). Since WI-152 (the owner's
 * whiteboard: greeting, quotation and streak lead Today) it is on until it is turned off; it
 * was off by default from WI-150 to WI-151. The stored word is "on" or "off".
 */
const DAILY_LINE_KEY = 'silsila-daily-line';
const listeners = new Set<() => void>();
/**
 * The choice is mirrored into a cookie of the same name, so the server draws the page with it
 * and the line no longer shows for a moment and then goes (2026-12-05). The cookie holds only
 * "on" or "off".
 */
const mirror = (on: boolean) => {
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${DAILY_LINE_KEY}=${on ? 'on' : 'off'}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    // No cookie: the browser's own store still decides after loading.
  }
};
const read = () => {
  try {
    return localStorage.getItem(DAILY_LINE_KEY) !== 'off';
  } catch {
    return true;
  }
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', fn);
  };
};
/** `initial` is what the server read from the cookie; the first draw agrees with it. */
const useDailyLineEnabled = (initial = true) => {
  const enabled = useSyncExternalStore(subscribe, read, () => initial);
  // A browser that chose before the cookie existed tells the server once.
  useEffect(() => {
    if (enabled !== initial) mirror(enabled);
  }, [enabled, initial]);
  return enabled;
};

export function DailyLineToggle({
  label = 'On',
  className = CHECK,
  asSwitch = false,
}: {
  label?: string;
  className?: string;
  /** WI-165: only the switch, named by `label` for a screen reader (Settings' row). */
  asSwitch?: boolean;
}) {
  const enabled = useDailyLineEnabled();
  if (asSwitch)
    return (
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={enabled}
        onChange={(e) => {
          try {
            localStorage.setItem(
              DAILY_LINE_KEY,
              e.target.checked ? 'on' : 'off',
            );
          } catch {
            // Storage unavailable: the line simply stays on.
          }
          mirror(e.target.checked);
          for (const fn of listeners) fn();
        }}
      />
    );
  return (
    <label className={className} data-ui="check">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => {
          try {
            localStorage.setItem(
              DAILY_LINE_KEY,
              e.target.checked ? 'on' : 'off',
            );
          } catch {
            // Storage unavailable: the line simply stays on.
          }
          mirror(e.target.checked);
          for (const fn of listeners) fn();
        }}
      />
      {label}
    </label>
  );
}

/**
 * The band at the top of Today (WI-073, WI-075, ADR-028; centred since WI-098, like the
 * roadmap's goal card): the date, the live clock, the greeting large and the day's quotation
 * under it, on the part of the day's tint. "Another" shows the next quotation of the same
 * part; nothing is written. Switched off in Settings, the whole band goes.
 */
export function DailyLine({
  day,
  part,
  name,
  zone,
  dateLabel,
}: {
  day: string;
  part: DayPart;
  name: string | null;
  zone: string;
  /** "Thursday · 29 October", the band's eyebrow (WI-076). */
  dateLabel: string;
}) {
  const enabled = useDailyLineEnabled();
  const [offset, setOffset] = useState(0);
  const now = useSecondTick();
  const root = useRef<HTMLElement>(null);
  // While the band shows the date, the header's own date line steps aside (WI-076).
  useEffect(() => {
    const head = root.current?.closest<HTMLElement>('[data-band-host]');
    if (!head) return;
    if (enabled) head.setAttribute('data-band', 'on');
    else head.removeAttribute('data-band');
  }, [enabled]);
  const quote = dailyQuote(day, part, offset);
  return (
    <section
      ref={root}
      className={styles['daily-band']}
      data-part={part}
      hidden={!enabled}
      aria-label="Today's greeting"
    >
      <p className={styles['daily-eyebrow']}>{dateLabel}</p>
      <time className={styles['daily-clock']} suppressHydrationWarning>
        {clockLabel(now, zone)}
      </time>
      <p className={styles['daily-greeting']}>{greeting(part, name)}</p>
      <p className={styles['daily-quote']} key={quote.text}>
        <q>{quote.text}</q>
        <span className={styles['daily-by']}> — {quote.by}</span>
        <button
          type="button"
          {...buttonProps({ variant: 'link' }, styles['daily-another'])}
          onClick={() => setOffset((o) => o + 1)}
          aria-label="Another quotation"
        >
          <RefreshCw size={14} aria-hidden="true" />
        </button>
      </p>
    </section>
  );
}

/**
 * The day's quotation as one quiet line in Today's header card (WI-152): the same quotation
 * and the same per-browser switch as the band, without the band's room. "Another" shows the
 * next one of the same part of the day; nothing is written.
 */
export function QuoteLine({
  day,
  part,
  initial,
}: {
  day: string;
  part: DayPart;
  /** The switch as the server read it from the cookie. */
  initial: boolean;
}) {
  const enabled = useDailyLineEnabled(initial);
  const [offset, setOffset] = useState(0);
  const quote = dailyQuote(day, part, offset);
  return (
    <p
      className="m-0 text-[0.9rem] italic leading-snug text-ink-2"
      hidden={!enabled}
      key={quote.text}
    >
      <q>{quote.text}</q>
      <span className="not-italic text-meta"> {quote.by}</span>
      <button
        type="button"
        {...buttonProps(
          { variant: 'link' },
          'ml-1 inline-grid size-8 place-items-center align-middle',
        )}
        onClick={() => setOffset((o) => o + 1)}
        aria-label="Another quotation"
      >
        <RefreshCw size={13} aria-hidden="true" />
      </button>
    </p>
  );
}
