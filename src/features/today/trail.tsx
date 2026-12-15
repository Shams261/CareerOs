'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CableScene } from './cable-scene';
import { ExpressCableCar, ExpressFront } from '@/features/week/express-scene';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import {
  cableY,
  ease,
  hourIn,
  timeOfDay,
  type TimeOfDay,
} from '@/features/week/express-domain';
import { PLATE, expressStyle } from '@/features/week/express-palette';
import {
  STILL_WHEN_HIDDEN,
  useOffscreenPause,
  usePhone,
} from '@/features/week/express-motion';
import {
  CABLE_VIEW,
  cableCarX,
  cablePlate,
  cableStopX,
  stopWords,
  nextStopLine,
  trailLegs,
  trailLine,
  type Trail,
  type TrailStop,
} from './trail-domain';

/*
 * Home's day trail (WI-170, ADR-045), drawn since 2026-12-13 in the Weekly Express's world (the
 * owner's ask: Home in Goal's style): the day's goals are the stops of a cable line across the
 * valley, and the cable car with Rumi at its window rides one stop further for every goal done,
 * to the TODAY station once all are. The sky follows the owner's clock, as on Goal. A stop opens
 * a small card that leads to the goal's row on the day's list, where its Start, Done and Move
 * are (the list keeps the rules). The picture is decoration (aria-hidden); the stops are real
 * buttons. On a phone it stays a short strip under the greeting, so the goal and its Start are
 * on the first screen (WI-152).
 */

/** Sets where the car hangs: on the cable at `x`, swinging by `tilt` degrees. */
function hang(g: SVGGElement, x: number, tilt = 0) {
  g.setAttribute(
    'transform',
    `translate(${x.toFixed(1)} ${cableY(x).toFixed(1)}) rotate(${tilt.toFixed(2)})`,
  );
}

export function DayTrail({
  trail,
  zone,
  time: firstTime,
  className,
}: {
  trail: Trail;
  zone: string;
  /** The sky when the page was drawn, by the owner's clock. */
  time: TimeOfDay;
  /** Above the day's card: wide on a desktop, a short strip on a phone (WI-152's first screen). */
  className?: string;
}) {
  const phone = usePhone();
  const [time, setTime] = useState(firstTime);
  const [open, setOpen] = useState<number | null>(null);
  // Stops reached since the last draw get a short pop (a goal just finished).
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const section = useRef<HTMLElement>(null);
  const carRef = useRef<SVGGElement>(null);
  const carAt = useRef<number | null>(null);
  const stopRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useOffscreenPause(section);

  useEffect(() => {
    const done = new Set(trail.stops.filter((s) => s.done).map((s) => s.key));
    if (seen.current) {
      const added = [...done].filter((k) => !seen.current!.has(k));
      if (added.length) setFresh(new Set(added));
    }
    seen.current = done;
  }, [trail.stops]);

  // The sky follows the owner's clock.
  useEffect(() => {
    const id = setInterval(
      () => setTime(timeOfDay(hourIn(zone, new Date()))),
      60_000,
    );
    return () => clearInterval(id);
  }, [zone]);

  // The car rides in on opening, and one stop further when a goal is done.
  const to = cableCarX(trail);
  // The car's first place, kept: a later `to` reaches it only through the ride below, so the
  // car is never drawn at its next stop for a frame before it rides there.
  const [firstTo] = useState(to);
  useEffect(() => {
    const g = carRef.current;
    if (!g) return;
    g.removeAttribute('data-waiting');
    const from = carAt.current ?? -90;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || Math.abs(from - to) < 1) {
      hang(g, to);
      carAt.current = to;
      return;
    }
    const start = performance.now();
    const duration = Math.min(3000, 600 + Math.abs(to - from) * 2.6);
    const way = Math.sign(to - from);
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const x = from + (to - from) * ease(p);
      hang(g, x, way * Math.cos(p * Math.PI) * Math.sin(p * Math.PI) * 9);
      carAt.current = x;
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);

  /** Close the card and give the focus back to its stop. */
  const close = () => {
    const at = open;
    setOpen(null);
    if (at !== null) stopRefs.current[at]?.focus();
  };
  // Escape closes the card only while the focus is in the trail (not the drawer's Escape).
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!section.current?.contains(document.activeElement)) return;
      setOpen(null);
      stopRefs.current[open]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const n = trail.stops.length;
  return (
    <section
      ref={section}
      aria-label="Today’s trail"
      data-time={time}
      style={expressStyle(time)}
      className={cn(
        'mb-5 overflow-hidden rounded-lg border-2 border-outline bg-surface [box-shadow:var(--shadow-poster-sm)]',
        STILL_WHEN_HIDDEN,
        className,
      )}
    >
      {/* The Daily Express (the owner's name, 2026-12-13): its name and the next stop, which
          changes as the goals are done; the count is for a screen reader only. On the sky since
          WI-174, as the Weekly Express has it, so the day's first goal is on the first screen
          of a 13-inch laptop. */}
      <div
        className="@container relative bg-[var(--x-sky)]"
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(null);
        }}
      >
        <div className="pointer-events-none absolute top-[5.5%] left-[2.6%] z-10 max-w-[56%] text-[var(--x-title)] phone:static phone:max-w-none phone:border-b-2 phone:border-outline phone:bg-surface phone:px-4 phone:py-2 phone:text-ink">
          <h2 className="m-0 font-display text-[clamp(24px,2.9cqw,32px)] leading-tight font-bold tracking-[-.01em] phone:text-[22px]">
            The Daily Express
          </h2>
          <p className="m-0 truncate text-row-2 font-semibold text-[var(--x-sub)] phone:font-normal phone:text-ink-2">
            {nextStopLine(trail)}
          </p>
          {trail.total > 0 && <p className="sr-only">{trailLine(trail)}</p>}
        </div>
        <svg
          aria-hidden="true"
          viewBox={`${CABLE_VIEW.x} ${CABLE_VIEW.y} ${CABLE_VIEW.w} ${CABLE_VIEW.h}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none block w-full [&_*]:transition-[fill,stop-color,opacity,transform] [&_*]:duration-700"
        >
          {/* Drawn here, in the browser (WI-178), not sent from the server with every view. */}
          <CableScene done={trailLegs(trail)} total={trail.stops.length} />
          {/* Each stop's place on the cable, dropped to its plate on the meadow. */}
          {trail.stops.map((s, i) => {
            const x = cableStopX(i, n);
            return (
              <path
                key={s.key}
                d={`M${x.toFixed(1)} ${(cableY(x) + 6).toFixed(1)}V388`}
                stroke="var(--x-rail)"
                strokeWidth="2.5"
                strokeDasharray="3 9"
                opacity=".45"
              />
            );
          })}
          <g
            ref={carRef}
            data-waiting=""
            transform={`translate(${firstTo} ${cableY(firstTo).toFixed(1)})`}
            className="motion-safe:data-[waiting]:invisible"
          >
            <ExpressCableCar />
          </g>
          <ExpressFront />
        </svg>
        {trail.stops.map((s, i) => (
          <StopButton
            key={s.key}
            stop={s}
            n={i + 1}
            count={n}
            {...cablePlate(i, n)}
            selected={open === i}
            fresh={fresh.has(s.key)}
            onToggle={() => setOpen(open === i ? null : i)}
            ref={(el) => {
              stopRefs.current[i] = el;
            }}
          />
        ))}
        {!phone && open !== null && trail.stops[open] && (
          <StopCard
            stop={trail.stops[open]}
            n={open + 1}
            x={cablePlate(open, n).left}
            y={cablePlate(open, n).top}
            wide
            onClose={close}
          />
        )}
      </div>
      {/* On a phone the card opens under the strip, not over it. */}
      {phone && open !== null && trail.stops[open] && (
        <StopCard
          stop={trail.stops[open]}
          n={open + 1}
          x={0}
          y={0}
          wide={false}
          onClose={close}
        />
      )}
    </section>
  );
}

/**
 * A stop's plate on the meadow, in Goal's look: gold with a tick once done. It shows the goal's
 * time ("Any time" for one without). Its name is its visible words, then the title and whether
 * it is done.
 */
function StopButton({
  stop,
  n,
  count,
  left,
  top,
  selected,
  fresh,
  onToggle,
  ref,
}: {
  ref: (el: HTMLButtonElement | null) => void;
  stop: TrailStop;
  n: number;
  count: number;
  left: number;
  top: number;
  selected: boolean;
  fresh: boolean;
  onToggle: () => void;
}) {
  const [face, edge] =
    PLATE[selected ? 'chosen' : stop.done ? 'counted' : 'open'];
  // A plate is as wide as its share of the valley allows, never wider than Goal's.
  const share = (600 / Math.max(count, 1) / 1200) * 100 * 0.86;
  // On a phone a plate takes more of its share, so "14:00" fits; past three stops only the tick.
  const tight = count > 3;
  const style = {
    left: `${left}%`,
    top: `${top}%`,
    '--w': `${Math.min(9.5, share)}%`,
    '--pw': `${Math.min(15, share)}%`,
    '--face': face,
    '--edge': edge,
  } as CSSProperties;
  return (
    <button
      type="button"
      ref={ref}
      aria-expanded={selected}
      aria-controls={selected ? 'trail-stop-card' : undefined}
      onClick={onToggle}
      style={style}
      className="group absolute z-[2] flex h-10 w-[var(--w)] min-w-8 -translate-x-1/2 phone:w-[var(--pw)] phone:min-w-0 -translate-y-1/2 items-center justify-center p-0 font-bold text-[var(--x-plate-ink)] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus phone:h-7"
    >
      <span
        className={cn(
          'flex h-[34px] w-full items-center justify-center gap-1 rounded-[10px] border-2 border-[var(--x-rail)] px-1 text-[clamp(11px,1.35cqw,15px)] whitespace-nowrap tabular-nums [background:var(--face)] [box-shadow:0_3px_var(--x-rail),inset_0_-3px_var(--edge)] transition-transform duration-200 group-hover:-translate-y-1 phone:h-6 phone:rounded-md phone:border-[1.5px] phone:text-[11px] phone:[box-shadow:0_2px_var(--x-rail),inset_0_-2px_var(--edge)]',
          selected &&
            '-translate-y-[3px] scale-[1.07] text-[var(--x-paper)] [box-shadow:0_3px_var(--x-rail),inset_0_-4px_var(--edge),inset_0_0_0_2px_var(--x-chosen-ring)]',
          fresh &&
            'motion-safe:animate-[silsila-pop_500ms_var(--motion-easing)]',
        )}
      >
        {stop.done && (
          <Check
            aria-hidden="true"
            strokeWidth={3.2}
            className={cn(
              'size-[1em] shrink-0',
              selected && 'text-[var(--x-chosen-tick)]',
            )}
          />
        )}
        {/* The time alone, never a number beside it (2026-12-13: "1 · 14:00" read as two
            times). A phone with many stops shows only the tick. */}
        <span className={cn((!stop.at || tight) && 'phone:sr-only')}>
          {stop.at ?? 'Any time'}
        </span>
        {!stop.at && !tight && (
          <span aria-hidden="true" className="hidden phone:inline">
            •
          </span>
        )}
        <span className="sr-only">
          , {stop.title}, {stopWords(stop, n)}
        </span>
      </span>
    </button>
  );
}

function StopCard({
  stop,
  n,
  x,
  y,
  wide,
  onClose,
}: {
  stop: TrailStop;
  n: number;
  x: number;
  y: number;
  wide: boolean;
  onClose: () => void;
}) {
  const main = useRef<HTMLButtonElement>(null);
  // The card takes the focus when it opens, on its one action.
  useEffect(() => main.current?.focus(), []);
  const go = () => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches;
    const show = () => {
      // A row hidden on the list is reached another way: the goal that is on now is the top
      // of the day's card; a done one folded under Earlier opens the fold first.
      let row = document.getElementById(stop.anchor);
      if (row?.closest('[hidden]')) {
        const fold = row.closest('[data-part="fold"]');
        const toggle = fold?.querySelector<HTMLButtonElement>(
          'button[aria-expanded="false"]',
        );
        if (toggle) {
          toggle.click();
          return void window.setTimeout(show, 60);
        }
        row = document.getElementById('day-top');
      }
      if (!row || row.closest('[hidden]')) return;
      row.scrollIntoView({
        block: 'center',
        behavior: smooth ? 'smooth' : 'auto',
      });
      row.setAttribute('data-trail-found', '');
      window.setTimeout(() => row.removeAttribute('data-trail-found'), 1800);
      // The row itself takes the focus, never its Done button, so a stray Enter changes nothing.
      if (!row.hasAttribute('tabindex')) row.setAttribute('tabindex', '-1');
      row.focus({ preventScroll: true });
    };
    onClose();
    show();
  };
  // On a phone the card is a sheet at the foot of the trail; wide, it stands beside the stop.
  const place = wide
    ? {
        left: `clamp(12px, calc(${x}% - 140px), calc(100% - 292px))`,
        // Above a stop in the lower half, below one in the upper half: it always fits the box.
        top: y > 50 ? undefined : `calc(${y}% + 34px)`,
        bottom: y > 50 ? `calc(${100 - y}% + 34px)` : undefined,
      }
    : undefined;
  return (
    <div
      id="trail-stop-card"
      role="dialog"
      aria-label={`Stop ${n}: ${stop.title}`}
      className={cn(
        'z-[3] rounded-lg border-2 border-outline bg-surface p-3 motion-safe:animate-[rise-in_200ms_var(--motion-easing)_both]',
        wide
          ? 'absolute w-[280px] [box-shadow:var(--shadow-poster)]'
          : 'm-3 mt-0 border-t-0 rounded-t-none',
      )}
      style={place}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="m-0 text-row font-semibold text-ink [overflow-wrap:anywhere]">
            {stop.title}
          </p>
          <p className="m-0 text-row-2 text-ink-2">
            {stop.at ?? 'Any time today'} ·{' '}
            {stop.done ? (
              <span className="font-semibold text-success">Done</span>
            ) : (
              'Not done yet'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          {...buttonProps(
            { variant: 'link' },
            'grid size-9 place-items-center',
          )}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <button
        ref={main}
        type="button"
        onClick={go}
        {...buttonProps({ size: 'small' }, 'mt-2 w-full')}
      >
        {stop.done ? 'See it in my day' : 'Go to it in my day'}
      </button>
    </div>
  );
}
