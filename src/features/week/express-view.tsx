'use client';

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ExpressBack,
  ExpressDefs,
  ExpressFront,
  ExpressStation,
  ExpressTrain,
} from './express-scene';
import {
  CalendarCheck,
  Check,
  Flag,
  Pause,
  Play,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ease,
  hourIn,
  stopLeft,
  STOP_TOP,
  STOP_TOP_DESKTOP,
  timeOfDay,
  trainStart,
  trainX,
  travelMs,
  type StopLook,
  type TimeOfDay,
} from './express-domain';
import { PLATE, expressStyle } from './express-palette';
import {
  STILL_WHEN_HIDDEN,
  useOffscreenPause,
  usePhone,
} from './express-motion';

export type ExpressStop = {
  /** "Mon" */
  short: string;
  /** "Monday" */
  long: string;
  /** What a screen reader hears: "Sat 12 Dec, counted". */
  words: string;
  look: StopLook;
};

type Travel = { from: number; to: number; elapsed: number; duration: number };

/**
 * The train's engine, outside React: it moves the train's group, turns each wheel by the distance
 * run and swings the coupling rod, frame by frame, without a render. It waits off the picture
 * (`data-waiting`, hidden while motion is allowed) until its first run.
 */
function runner(first: number) {
  let g: SVGGElement | null = null;
  let x = first;
  let distance = 0;
  let frame = 0;
  let last = 0;
  let held = false;
  let travel: Travel | null = null;
  function place(to: number) {
    if (!g) return;
    distance += to - x;
    x = to;
    g.setAttribute('transform', `translate(${to.toFixed(1)} 353)`);
    g.querySelectorAll<SVGGElement>('[data-wheel]').forEach((w) =>
      w.setAttribute(
        'transform',
        `rotate(${(((distance / Number(w.dataset.wheel)) * 180) / Math.PI).toFixed(1)})`,
      ),
    );
    g.querySelector('[data-rod]')?.setAttribute(
      'transform',
      `translate(${(7 * Math.cos(distance / 18)).toFixed(2)} ${(7 * Math.sin(distance / 18)).toFixed(2)})`,
    );
  }
  function tick(now: number) {
    const t = travel;
    if (held || !t) return;
    t.elapsed += Math.min(58, now - last);
    last = now;
    const p = Math.min(t.elapsed / t.duration, 1);
    place(t.from + (t.to - t.from) * ease(p));
    if (p < 1) frame = requestAnimationFrame(tick);
    else {
      travel = null;
      place(t.to);
    }
  }
  return {
    attach(el: SVGGElement | null) {
      g = el;
    },
    /** Runs the train to `to`, from the picture's edge when `from` is given. */
    go(to: number, from = x) {
      cancelAnimationFrame(frame);
      g?.removeAttribute('data-waiting');
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Paused, the train is set at its station, never left waiting off the picture.
      if (still || held || Math.abs(from - to) < 1) {
        travel = null;
        place(to);
        return;
      }
      place(from);
      travel = { from, to, elapsed: 0, duration: travelMs(from, to) };
      last = performance.now();
      if (!held) frame = requestAnimationFrame(tick);
    },
    hold(on: boolean) {
      held = on;
      cancelAnimationFrame(frame);
      if (!on && travel) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
    },
  };
}

/**
 * The Weekly Express's moving parts (WI-170): the train that pulls in at today (or the day
 * pressed), turning its wheels by the distance it runs; the stations as buttons; the sky that
 * follows the owner's clock, checked every minute; Replay and Pause. The picture itself comes
 * from the server (`express-scene.tsx`). With reduced motion nothing moves: the train stands at
 * its station and the picture is still.
 */
export function ExpressView({
  stops,
  at,
  today,
  counted,
  done,
  total,
  dates,
  zone,
  time: firstTime,
  goalsHref,
}: {
  stops: ExpressStop[];
  /** The station the train stands at first: today, or the week's last kept day. */
  at: number;
  /** Today's index in the week, or -1 when the week shown is not this one. */
  today: number;
  counted: number;
  done: number;
  total: number;
  /** "7 – 13 Dec 2026" */
  dates: string;
  /** The owner's zone, for the sky's clock; null keeps `time` (the landing page's example). */
  zone: string | null;
  time: TimeOfDay;
  goalsHref: string;
}) {
  const phone = usePhone();
  const [time, setTime] = useState(firstTime);
  const [selected, setSelected] = useState(at);
  const [paused, setPaused] = useState(false);
  const [replays, setReplays] = useState(0);
  const [said, setSaid] = useState('');
  const [train0] = useState(() => runner(trainX(at, false)));
  const chosen = useRef(at);
  const vehicle = useRef<SVGGElement>(null);
  const plates = useRef<(HTMLButtonElement | null)[]>([]);
  const card = useRef<HTMLElement>(null);
  useOffscreenPause(card);

  // The first run, and again whenever the picture changes between wide and phone; a pressed
  // station runs from wherever the train is.
  useEffect(() => {
    train0.attach(vehicle.current);
    train0.go(trainX(chosen.current, phone), trainStart(phone));
    return () => train0.stop();
  }, [phone, train0]);

  // The sky follows the owner's clock.
  useEffect(() => {
    if (!zone) return;
    const id = setInterval(
      () => setTime(timeOfDay(hourIn(zone, new Date()))),
      60_000,
    );
    return () => clearInterval(id);
  }, [zone]);

  function choose(i: number) {
    chosen.current = i;
    setSelected(i);
    setSaid(`${stops[i].words}, day ${i + 1} of 7`);
    train0.go(trainX(i, phone));
  }

  function onKey(e: KeyboardEvent, i: number) {
    const j = {
      ArrowLeft: (i + 6) % 7,
      ArrowRight: (i + 1) % 7,
      Home: 0,
      End: 6,
    }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    plates.current[j]?.focus();
    choose(j);
  }

  function togglePause() {
    train0.hold(!paused);
    setPaused(!paused);
  }

  function replay() {
    if (paused) togglePause();
    setReplays((n) => n + 1);
    train0.go(trainX(selected, phone), trainStart(phone));
  }

  const day = stops[selected];
  const allDone = total > 0 && done === total;
  return (
    <section
      ref={card}
      aria-labelledby="express-title"
      data-ui="express"
      data-time={time}
      data-paused={paused ? '' : undefined}
      style={expressStyle(time)}
      className={cn(
        'mb-4 overflow-hidden rounded-lg border-2 border-outline bg-surface [box-shadow:var(--shadow-poster-sm)]',
        STILL_WHEN_HIDDEN,
      )}
    >
      <div className="@container relative isolate bg-[var(--x-sky)] text-[var(--x-title)] transition-colors duration-700">
        <div className="absolute top-[6.8%] left-[3.65%] z-10 phone:static phone:px-4 phone:pt-3 phone:pr-24">
          <p className="m-0 flex items-center gap-2 text-label font-bold tracking-[.075em] text-[var(--x-sub)] uppercase">
            <CalendarCheck size={16} aria-hidden="true" />
            {dates}
          </p>
          <h2
            id="express-title"
            className="m-0 mt-1.5 font-display text-[clamp(26px,3.6cqw,46px)] leading-[1.06] font-bold tracking-[-.02em] phone:mt-0.5 phone:text-[24px]"
          >
            The Weekly Express
          </h2>
        </div>
        <div className="absolute top-[7%] right-[3%] z-10 flex gap-2 text-[var(--x-plate-ink)] phone:top-3 phone:right-3">
          <button
            type="button"
            onClick={replay}
            aria-label="Replay the journey"
            title="Replay the journey"
            className="inline-flex h-10 items-center gap-1.5 rounded-pill border-[1.7px] border-[var(--x-rail)] bg-[var(--x-paper)] px-4 text-row-2 font-bold [box-shadow:0_2px_var(--x-rail)] active:translate-y-0.5 phone:w-9 phone:justify-center phone:px-0"
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span className="phone:sr-only">Replay</span>
          </button>
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={paused}
            aria-label={paused ? 'Play the animation' : 'Pause the animation'}
            title={paused ? 'Play the animation' : 'Pause the animation'}
            className="inline-flex size-10 items-center justify-center rounded-pill border-[1.7px] border-[var(--x-rail)] bg-[var(--x-paper)] [box-shadow:0_2px_var(--x-rail)] active:translate-y-0.5 phone:size-9"
          >
            {paused ? (
              <Play size={16} aria-hidden="true" />
            ) : (
              <Pause size={16} aria-hidden="true" />
            )}
          </button>
        </div>
        <div className="relative">
          <svg
            viewBox="0 0 1200 500"
            // A phone sees the right 800 of the 1200 (PHONE_VIEW), by CSS, so the server's
            // HTML already has the phone's height. A desktop sees the top 470 of the 500
            // (DESKTOP_H, WI-174): the box is shorter and the picture keeps its top.
            preserveAspectRatio="xMaxYMin slice"
            aria-hidden="true"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="block aspect-[1200/470] h-auto w-full overflow-hidden phone:aspect-[800/500] [&_*]:transition-[fill,stop-color,opacity,transform] [&_*]:duration-700"
          >
            {/* The picture is drawn here, in the browser (WI-178): the server used to send all of
                it with every page view of Goal, some 100 KB, on a small server. */}
            <ExpressDefs />
            <ExpressBack />
            <g
              key={replays}
              transform="translate(1090 353)"
              // On a phone the station stands smaller on the hill (a CSS transform wins over
              // the attribute; its px are the picture's own units).
              className="phone:[transform:translate(1110px,268px)_scale(.82)]"
            >
              <ExpressStation done={done} total={total} />
            </g>
            <g
              ref={vehicle}
              data-waiting=""
              transform={`translate(${trainX(at, false)} 353)`}
              className="motion-safe:data-[waiting]:invisible"
            >
              <ExpressTrain />
            </g>
            <ExpressFront />
          </svg>
          {/* The stations are one choice: the arrows move it, one Tab stop for all seven. */}
          <div
            role="radiogroup"
            aria-label="The week’s stations"
            className="pointer-events-none absolute inset-0"
          >
            {stops.map((s, i) => (
              <Plate
                key={s.short}
                stop={s}
                ref={(el) => {
                  plates.current[i] = el;
                }}
                left={stopLeft(i, false)}
                leftPhone={stopLeft(i, true)}
                chosen={i === selected}
                today={i === today}
                onClick={() => choose(i)}
                onKeyDown={(e) => onKey(e, i)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-6 border-t-2 border-outline px-6 py-5 phone:grid-cols-[minmax(0,1fr)_auto] phone:gap-3 phone:px-4 phone:py-3">
        <div className="border-r-2 border-dashed border-divider pr-4 phone:border-0">
          <strong className="block text-statement leading-tight tracking-[-.03em] phone:text-section">
            {day.long}
          </strong>
          <span className="text-row-2 text-meta phone:hidden">
            Day {selected + 1} of 7{selected === today ? ' · today' : ''}
          </span>
          {/* On a phone the two meters are one line, so the week's list starts on the first
              screen (the owner's ask of 2026-12-13). */}
          <span className="hidden text-row-2 text-ink-2 tabular-nums phone:block">
            {counted}/7 days ·{' '}
            {total ? `${done}/${total} goals` : 'no goals yet'}
          </span>
        </div>
        <Meter
          icon={<CalendarCheck size={22} aria-hidden="true" />}
          label="Days counted"
          value={`${counted} / 7`}
          on={stops.map((s) => s.look === 'counted')}
          tone="route"
          className="phone:hidden"
        />
        <Meter
          icon={<Flag size={22} aria-hidden="true" />}
          label={allDone ? 'All goals done' : 'Goals done'}
          value={total ? `${done} / ${total}` : 'None yet'}
          on={Array.from({ length: total }, (_, i) => i < done)}
          tone="gold"
          className="phone:hidden"
        />
        <a
          href={goalsHref}
          className="inline-flex h-12 items-center gap-2 justify-self-end rounded-md border-2 border-outline bg-gold px-5 font-bold whitespace-nowrap text-[var(--x-plate-ink)] [box-shadow:2px_3px_0_var(--outline)] hover:-translate-y-0.5 active:translate-y-0.5 phone:h-10 phone:px-3 phone:text-row-2"
        >
          View goals
          <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
      <div role="status" className="sr-only">
        {said}
      </div>
    </section>
  );
}

function Plate({
  stop,
  ref,
  left,
  leftPhone,
  chosen,
  today,
  onClick,
  onKeyDown,
}: {
  stop: ExpressStop;
  ref: (el: HTMLButtonElement | null) => void;
  left: number;
  leftPhone: number;
  chosen: boolean;
  today: boolean;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  const [face, edge] = PLATE[chosen ? 'chosen' : stop.look];
  const style = {
    '--l': `${left}%`,
    '--lp': `${leftPhone}%`,
    '--top': `${STOP_TOP_DESKTOP}%`,
    '--top-phone': `${STOP_TOP}%`,
    '--face': face,
    '--edge': edge,
  } as CSSProperties;
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={chosen}
      tabIndex={chosen ? 0 : -1}
      title={stop.words}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={style}
      className={cn(
        'group pointer-events-auto absolute top-[var(--top)] left-[var(--l)] flex h-[9.84%] min-h-10 w-[8.7%] -translate-x-1/2 -translate-y-1/2 items-center justify-center text-[clamp(12px,1.45cqw,18px)] font-bold text-[var(--x-plate-ink)] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus phone:top-[var(--top-phone)] phone:left-[var(--lp)] phone:h-[9.25%] phone:min-h-8 phone:w-[12.6%] phone:text-[clamp(10px,3cqw,12.5px)]',
      )}
    >
      <span
        className={cn(
          'relative flex h-[89%] w-[95%] items-center justify-center gap-1 rounded-[10px] border-2 border-[var(--x-rail)] [background:var(--face)] [box-shadow:0_3px_var(--x-rail),inset_0_-3px_var(--edge)] transition-transform duration-200 group-hover:-translate-y-1 group-active:translate-y-px phone:rounded-lg phone:gap-px',
          stop.look === 'ahead' && !chosen && 'border-dashed',
          chosen &&
            '-translate-y-[3px] scale-[1.07] text-[var(--x-paper)] [box-shadow:0_3px_var(--x-rail),inset_0_-4px_var(--edge),inset_0_0_0_2px_var(--x-chosen-ring)]',
        )}
      >
        {stop.look === 'counted' && (
          <Check
            aria-hidden="true"
            strokeWidth={3.2}
            className={cn(
              'size-[1em] shrink-0 phone:size-[.8em]',
              chosen && 'text-[var(--x-chosen-tick)]',
            )}
          />
        )}
        {stop.short}
        {/* The name a screen reader hears starts with what the plate shows: "Sun 13 Dec, today". */}
        <span className="sr-only">{stop.words.slice(stop.short.length)}</span>
      </span>
      {today && (
        <span
          aria-hidden="true"
          className="absolute top-[calc(100%+5px)] rounded-[4px] bg-[var(--x-rail)] px-[7px] py-[2px] text-[10px] leading-none tracking-[.08em] text-[var(--x-tag-ink)] phone:top-[calc(100%+2px)] phone:px-1 phone:text-[10px]"
        >
          TODAY
        </span>
      )}
    </button>
  );
}

function Meter({
  icon,
  label,
  value,
  on,
  tone,
  className,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  on: boolean[];
  tone: 'route' | 'gold';
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <span
        className={cn(
          'grid size-12 shrink-0 place-items-center rounded-full phone:hidden',
          tone === 'route'
            ? 'bg-success-soft text-route-deep'
            : 'bg-gold-soft text-warning-text',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-row-2 font-semibold">
          {label}
          <b className="text-row tabular-nums">{value}</b>
        </div>
        {on.length > 0 && (
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {on.map((lit, i) => (
              <span
                key={i}
                className={cn(
                  'h-2 flex-1 rounded-[3px]',
                  lit
                    ? tone === 'route'
                      ? 'bg-route'
                      : 'bg-gold'
                    : 'bg-divider',
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
