import type { ReactNode } from 'react';

/** The ring: square, its circle turned to start at the top; a phone sizes it to the screen. */
const RING =
  'look:relative look:aspect-square look:max-w-full look:[&_svg]:h-full look:[&_svg]:w-full look:[&_svg]:[transform:rotate(-90deg)] look:phone:h-auto! look:phone:w-[min(270px,78vw)]!';
/** The time left, drawn teal; it moves a second at a time where motion is allowed. */
const ARC =
  'look:fill-none look:stroke-primary look:[stroke-linecap:round] look:[stroke-width:6] look:motion-safe:[transition:stroke-dashoffset_1s_linear]';
/** The clock in the ring's middle, large, with a line under it. */
const TEXT =
  'look:absolute look:inset-0 look:grid look:place-content-center look:gap-0.5 look:text-center look:[&_strong]:text-[46px] look:[&_strong]:leading-[1.1] look:[&_strong]:font-semibold look:[&_strong]:tracking-[-0.02em] look:[&_strong]:tabular-nums look:[&_span]:text-[15px] look:[&_span]:text-meta';

const pad = (n: number) => String(n).padStart(2, '0');
/** "4:05" or "1:02:05" from milliseconds, never negative. */
export const clock = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000)),
    h = Math.floor(total / 3600),
    m = Math.floor((total % 3600) / 60),
    s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

/** The ring: a track and an arc that fills as the session moves toward its target. */
export function Ring({
  fraction,
  size = 280,
  children,
}: {
  fraction: number | null;
  size?: number;
  children: ReactNode;
}) {
  const r = 46,
    c = 2 * Math.PI * r;
  return (
    <div className={RING} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle
          className="look:fill-none look:stroke-primary-soft look:[stroke-width:6]"
          cx="50"
          cy="50"
          r={r}
        />
        {fraction !== null && (
          <circle
            className={ARC}
            data-ui="ring-arc"
            cx="50"
            cy="50"
            r={r}
            strokeDasharray={c}
            // The arc is the time left: it drains toward the target, then closes full.
            strokeDashoffset={fraction >= 1 ? 0 : c * fraction}
          />
        )}
      </svg>
      <div className={TEXT} data-ui="ring-text">
        {children}
      </div>
    </div>
  );
}
