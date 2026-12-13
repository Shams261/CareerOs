import type { PathDay } from './path-domain';

/**
 * The Weekly Express (WI-170, the owner's choice of 2026-12-13): the week as a train on a
 * viaduct, a station a day, the goals station at the line's end with a window per goal. Its
 * pure rules live here; the picture is `express-scene.tsx`, the moving parts `express-view.tsx`.
 */

/** The sky by the owner's own clock. */
export type TimeOfDay = 'day' | 'sunset' | 'night';

/**
 * Night from 20:00 to 06:00, the low sun from 06:00 to 08:00 and from 17:00 to 20:00, day
 * between (the owner's local hour, 0 to 23).
 */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 20 || hour < 6) return 'night';
  if (hour < 8 || hour >= 17) return 'sunset';
  return 'day';
}

/** The hour (0 to 23) on the owner's clock at `now`. */
export function hourIn(zone: string, now: Date) {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: zone,
  }).format(now);
  return Number(hour) % 24;
}

/**
 * What a phone shows of the 1200×500 picture: its right 800 (the line's last stretch and the
 * goals station), cut by CSS (`preserveAspectRatio="xMaxYMin slice"` in a box of 800∶500), so
 * the server's HTML already has the phone's height and nothing moves when the page wakes up.
 */
const PHONE_VIEW = { x: 400, y: 0, w: 800, h: 500 };

/**
 * Where day `i`'s station stands in the picture's 1200-wide box. On a phone the seven stations
 * share the stretch it shows.
 */
export const stationX = (i: number, compact: boolean) =>
  compact ? PHONE_VIEW.x + ((i + 0.5) * PHONE_VIEW.w) / 7 : 88 + 139 * i;

/** Where the engine's front stops for day `i`: at its station, never off the picture. */
export function trainX(i: number, compact: boolean) {
  const x = stationX(i, compact);
  return compact ? Math.max(PHONE_VIEW.x + 103, x - 35) : Math.max(109, x);
}

/** Where the train waits before it pulls in (off the picture's left edge). */
export const trainStart = (compact: boolean) =>
  compact ? PHONE_VIEW.x - 90 : -90;

/** A plate's height on the viaduct: its middle at 402.5 of the 500 shown, wide or phone. */
export const STOP_TOP = (402.5 / 500) * 100;
/**
 * A desktop shows the picture down to 470 (WI-174): the viaduct's arches are cut a little so
 * the week's list starts higher on a laptop's first screen. A phone keeps all 500.
 */
export const DESKTOP_H = 470;
export const STOP_TOP_DESKTOP = (402.5 / DESKTOP_H) * 100;

/** A station's plate across the picture, in % of its width. */
export const stopLeft = (i: number, compact: boolean) =>
  compact ? ((i + 0.5) * 100) / 7 : stationX(i, false) / 12;

/** The goals station's windows, one per goal, centred on its door (seven at most fit). */
export function windowXs(n: number) {
  const count = Math.min(Math.max(n, 0), 7);
  const step = count > 6 ? 21 : 24;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step);
}

/** How a station's plate looks: gold with a tick once counted, pale gold kept, dashed ahead. */
export type StopLook = 'counted' | 'kept' | 'open' | 'ahead';

export function stopLook(state: PathDay['state']): StopLook {
  if (state === 'counted') return 'counted';
  if (state === 'bridged') return 'kept';
  if (state === 'ahead') return 'ahead';
  return 'open';
}

/** How long the train takes from `from` to `to`: a short hop is quick, the whole line slower. */
export const travelMs = (from: number, to: number) =>
  Math.min(3200, 540 + Math.abs(to - from) * 2.35);

/** Where Home's cable car hangs at `x`: the cable sags towards the middle (WI-170). */
export const cableY = (x: number) => 191.5 - 0.00012765 * (x - 600) ** 2;

/** The train's ease: slow away, slow in. */
export const ease = (p: number) => p * p * (3 - 2 * p);

const MONTH = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** A week's dates as one label, read from the DATE labels: "7 – 13 Dec 2026". */
export function weekDates(first: string, last: string) {
  const part = (d: string) => ({
    day: Number(d.slice(8, 10)),
    month: MONTH[Number(d.slice(5, 7)) - 1],
    year: d.slice(0, 4),
  });
  const a = part(first);
  const b = part(last);
  if (a.year !== b.year)
    return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month)
    return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  return `${a.day} – ${b.day} ${b.month} ${b.year}`;
}
