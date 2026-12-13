'use client';
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { expressStyle } from '@/features/week/express-palette';
import { timeOfDay, type TimeOfDay } from '@/features/week/express-domain';
import {
  GROW_BASE,
  GROW_DOTS,
  GROW_LEAN,
  GROW_LETTERS,
  GROW_SIZE,
  GROW_VIEW,
  GROW_VINES,
  type GrowVine,
} from './grow-geometry';

/*
 * The landing hero (WI-175, the owner's choice of 2026-12-13 among six ideas: "1 + 3"). A seed
 * falls and is watered; a vine grows from it one day at a time; a watering can follows its tip,
 * and each watering raises one letter of "Silsila", in the header's dotted ink, from the vine;
 * leaves open along it; the i's dots are buds that become fruit; a flower opens at the tip. The
 * sky follows the visitor's own clock, as the Weekly Express's does. It plays once, about twelve
 * seconds, then rests on the finished picture; afterwards a letter pressed is watered again and
 * sways. With reduced motion, or no script, the finished picture is all there is.
 *
 * The server draws the finished picture from measured numbers (`grow-geometry.ts`); while it
 * waits to play, `data-grow="wait"` hides what will grow (globals.css), and the script animates
 * each part from there.
 */

const SPOUT = { dx: -104, dy: -236 }; // the can's place for pouring at x, by its spout
const EASE = 'cubic-bezier(.3,.7,.3,1)';
const LEAF = 'M0 0 C9 -14 26 -16 36 -9 C26 5 10 7 0 0Z';
const NS = 'http://www.w3.org/2000/svg';
const LEAN = `translate(0 ${GROW_BASE}) skewX(${GROW_LEAN}) translate(0 ${-GROW_BASE})`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const go = (n: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) =>
  n
    .animate(frames, { duration: 600, easing: EASE, fill: 'forwards', ...opts })
    .finished.catch(() => undefined);
const canAt = (x: number, turn = 0) =>
  `translate(${x + SPOUT.dx}px, ${GROW_BASE + SPOUT.dy}px) rotate(${turn}deg)`;

/** The sky's own pieces: a sun by day and at sunset, the moon and stars at night, clouds. */
function Sky() {
  const stars = [
    [70, 40],
    [190, 92],
    [300, 30],
    [420, 70],
    [560, 24],
    [690, 64],
    [820, 36],
    [930, 96],
    [1110, 150],
    [1160, 40],
    [250, 150],
    [1010, 200],
  ];
  return (
    <g aria-hidden="true">
      <g
        style={{ opacity: 'var(--x-night)' }}
        className="transition-opacity duration-700"
      >
        {stars.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 ? 1.4 : 2} fill="#fff9d1" />
        ))}
        <circle cx="1050" cy="92" r="70" fill="#fff6cf" opacity=".14" />
        <circle cx="1050" cy="92" r="30" fill="#fff6cf" />
        <path d="M1034 66a31 31 0 0 0 16 58 32 32 0 0 1-16-58" fill="#f0dfb8" />
      </g>
      <g
        style={{
          opacity: 'var(--x-day)',
          transform: 'translateY(var(--x-sun-drop))',
        }}
        className="transition-[opacity,transform] duration-700"
      >
        <circle
          cx="1050"
          cy="92"
          r="64"
          fill="var(--x-sunedge)"
          opacity=".35"
        />
        <circle cx="1050" cy="92" r="38" fill="var(--x-sunedge)" />
        <circle cx="1050" cy="92" r="31" fill="var(--x-sun)" />
      </g>
      <g fill="var(--x-cloud)" style={{ opacity: 'var(--x-cloud-o)' }}>
        <path d="M120 96h120a22 22 0 0 0-30-26 30 30 0 0 0-56 4 20 20 0 0 0-34 22z" />
        <path d="M820 70h96a18 18 0 0 0-24-21 24 24 0 0 0-45 3 16 16 0 0 0-27 18z" />
        <path d="M560 120h70a13 13 0 0 0-18-15 18 18 0 0 0-33 2 12 12 0 0 0-19 13z" />
      </g>
    </g>
  );
}

/** A vine with its leaves and the flower at its tip, finished; the script grows it. */
function Vine({ v }: { v: GrowVine }) {
  return (
    <>
      <path
        data-g="vine"
        d={v.d}
        fill="none"
        stroke="#339970"
        strokeWidth="7"
        strokeDasharray={v.length}
        style={{ '--len': v.length } as CSSProperties}
      />
      {v.leaves.map((l) => (
        <g
          key={l.at}
          transform={`translate(${l.x} ${l.y}) rotate(${l.rotate})`}
        >
          <path
            data-g="leaf"
            d={LEAF}
            fill="#5DBB63"
            stroke="#116761"
            strokeWidth="2"
            className="[transform-box:fill-box] [transform-origin:0%_50%]"
          />
        </g>
      ))}
      <g transform={`translate(${v.tip.x + 8} ${v.tip.y - 8})`}>
        <g
          data-g="flower"
          className="[transform-box:fill-box] [transform-origin:50%_50%]"
        >
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cy="-12"
              rx="8"
              ry="12"
              fill="#fffdf2"
              stroke="#e5d2a8"
              strokeWidth="1.5"
              transform={`rotate(${a})`}
            />
          ))}
          <circle r="7" fill="#F5B731" />
        </g>
      </g>
    </>
  );
}

/** The visitor's own hour (the server draws the day); read once, the page is short-lived. */
const noChange = () => () => {};
const visitorTime = (): TimeOfDay => timeOfDay(new Date().getHours());
const serverTime = (): TimeOfDay => 'day';

export function GrowHero() {
  const svg = useRef<SVGSVGElement>(null);
  const time = useSyncExternalStore(noChange, visitorTime, serverTime);
  const busy = useRef(false);

  useEffect(() => {
    const root = svg.current;
    if (!root) return;
    // At rest, as the server drew it: set on the element, so React never redraws for it.
    const rest = () => {
      root.dataset.grow = 'done';
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return rest();
    let alive = true;
    // The vine the screen shows (WI-176): a phone has its own, shorter one.
    const which = matchMedia('(max-width: 700px)').matches ? 'phone' : 'wide';
    const V = GROW_VINES[which];
    const set = root.querySelector<SVGGElement>(`[data-set=${which}]`)!;
    const letters = [
      ...root.querySelectorAll<SVGTextElement>('[data-g=letter]'),
    ];
    const buds = [...root.querySelectorAll<SVGCircleElement>('[data-g=bud]')];
    const leaves = [...set.querySelectorAll<SVGPathElement>('[data-g=leaf]')];
    const vine = set.querySelector<SVGPathElement>('[data-g=vine]')!;
    const flower = set.querySelector<SVGGElement>('[data-g=flower]')!;
    const can = root.querySelector<SVGGElement>('[data-g=can]')!;
    const fx = root.querySelector<SVGGElement>('[data-g=fx]')!;
    const open = new Set<number>();
    let shown = 0;

    const drop = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      delay: number,
    ) => {
      const d = document.createElementNS(NS, 'ellipse');
      d.setAttribute('rx', '5');
      d.setAttribute('ry', '7');
      d.setAttribute('fill', '#4FB3D9');
      fx.appendChild(d);
      d.animate(
        [
          { transform: `translate(${x0}px, ${y0}px)` },
          { transform: `translate(${x1}px, ${y1}px)` },
        ],
        {
          duration: 360,
          delay,
          easing: 'cubic-bezier(.45,0,.9,.5)',
          fill: 'both',
        },
      ).finished.then(
        () => d.remove(),
        () => d.remove(),
      );
    };
    const pour = async (x: number, y: number) => {
      await go(can, [{ transform: canAt(x) }, { transform: canAt(x, 26) }], {
        duration: 140,
      });
      for (let k = 0; k < 3; k++)
        drop(x + 6 + k * 3, GROW_BASE - 190, x - 6 + k * 7, y - 6, k * 70);
      await sleep(320);
      void go(can, [{ transform: canAt(x, 26) }, { transform: canAt(x) }], {
        duration: 120,
      });
    };
    const vineTo = (to: number, ms: number) =>
      new Promise<void>((resolve) => {
        const from = shown;
        const t0 = performance.now();
        const tick = (now: number) => {
          if (!alive) return resolve();
          const k = Math.min(1, (now - t0) / ms);
          shown = from + (to - from) * (1 - (1 - k) ** 2);
          vine.style.strokeDashoffset = String(V.length - shown);
          V.leaves.forEach((leaf, i) => {
            if (!open.has(i) && shown >= leaf.at) {
              open.add(i);
              void go(
                leaves[i],
                [
                  { transform: 'scale(0)' },
                  { transform: 'scale(1.2)', offset: 0.7 },
                  { transform: 'scale(1)' },
                ],
                { duration: 460 },
              );
            }
          });
          if (k < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });

    (async () => {
      try {
        await document.fonts.ready;
        if (!alive) return;
        // A seed falls, the can comes, the first water.
        const seed = document.createElementNS(NS, 'ellipse');
        seed.setAttribute('cx', String(V.seed.x));
        seed.setAttribute('cy', String(V.seed.y));
        seed.setAttribute('rx', '7');
        seed.setAttribute('ry', '10');
        seed.setAttribute('fill', '#7A4A2E');
        fx.appendChild(seed);
        await go(
          seed,
          [{ transform: 'translateY(-340px)' }, { transform: 'translateY(0)' }],
          {
            duration: 620,
            easing: 'cubic-bezier(.5,0,.8,.4)',
          },
        );
        void go(
          can,
          [
            { opacity: 0, transform: canAt(V.seed.x + 160) },
            { opacity: 1, transform: canAt(V.seed.x + 6) },
          ],
          { duration: 520 },
        );
        await sleep(540);
        if (!alive) return;
        await pour(V.seed.x + 6, V.seed.y + 4);
        void go(seed, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).then(
          () => seed.remove(),
        );
        let x = V.seed.x + 6;
        // A day for each letter: the vine reaches it, the can waters it, it rises.
        for (const [i, l] of GROW_LETTERS.entries()) {
          if (!alive) return;
          void vineTo(V.at[i], 420);
          await go(
            can,
            [{ transform: canAt(x) }, { transform: canAt(l.mid) }],
            {
              duration: 420,
            },
          );
          x = l.mid;
          await pour(l.mid, V.foot[i]);
          void go(
            letters[i],
            [
              { transform: 'scaleY(0)' },
              { transform: 'scaleY(1.08)', offset: 0.7 },
              { transform: 'scaleY(1)' },
            ],
            { duration: 620 },
          ).then(() => {
            const b = GROW_DOTS.findIndex((d) => d.letter === i);
            if (b >= 0 && alive)
              void go(
                buds[b],
                [
                  { transform: 'scale(0)' },
                  { transform: 'scale(1.3)', offset: 0.6 },
                  { transform: 'scale(1)' },
                ],
                { duration: 420 },
              );
          });
          await sleep(160);
        }
        if (!alive) return;
        void go(
          can,
          [
            { opacity: 1, transform: canAt(x) },
            { opacity: 0, transform: canAt(x + 160, -8) },
          ],
          { duration: 500 },
        );
        await vineTo(V.length, 600);
        await go(
          flower,
          [
            { transform: 'scale(0) rotate(-60deg)' },
            { transform: 'scale(1.2)', offset: 0.7 },
            { transform: 'scale(1)' },
          ],
          { duration: 560 },
        );
        // The buds become fruit.
        for (const b of buds) {
          if (!alive) return;
          b.dataset.ripe = '';
          await go(
            b,
            [
              { transform: 'scale(1)' },
              { transform: 'scale(1.45)', offset: 0.5 },
              { transform: 'scale(1)' },
            ],
            { duration: 480 },
          );
        }
        if (!alive) return;
        // At rest: the picture as the server draws it, no animation left holding it.
        rest();
        root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
        vine.style.strokeDashoffset = '';
      } finally {
        // Whatever happened on the way, the picture is never left half grown or hidden.
        if (alive) {
          rest();
          root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
          vine.style.strokeDashoffset = '';
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /** A letter pressed once the picture rests: the can waters it and it sways. */
  const water = async (i: number) => {
    const root = svg.current;
    if (
      !root ||
      busy.current ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    busy.current = true;
    const l = GROW_LETTERS[i];
    const can = root.querySelector<SVGGElement>('[data-g=can]')!;
    const letter = root.querySelectorAll<SVGTextElement>('[data-g=letter]')[i];
    await go(
      can,
      [
        { opacity: 0, transform: canAt(l.mid + 60, -10) },
        { opacity: 1, transform: canAt(l.mid) },
      ],
      { duration: 380 },
    );
    await go(
      can,
      [{ transform: canAt(l.mid) }, { transform: canAt(l.mid, 26) }],
      { duration: 140 },
    );
    void go(
      letter,
      [
        { transform: 'rotate(0deg)' },
        { transform: 'rotate(-5deg)', offset: 0.25 },
        { transform: 'rotate(4deg)', offset: 0.55 },
        { transform: 'rotate(-2deg)', offset: 0.8 },
        { transform: 'rotate(0deg)' },
      ],
      { duration: 900, delay: 250, fill: 'none' },
    );
    await sleep(500);
    await go(
      can,
      [
        { opacity: 1, transform: canAt(l.mid, 26) },
        { opacity: 0, transform: canAt(l.mid + 60, -10) },
      ],
      { duration: 380 },
    );
    can.getAnimations().forEach((a) => a.cancel());
    busy.current = false;
  };

  return (
    <div
      style={expressStyle(time)}
      data-time={time}
      className="relative bg-[linear-gradient(var(--x-sky),var(--x-horizon)_82%,var(--background))] transition-[background] duration-700"
    >
      <svg
        ref={svg}
        viewBox={`0 0 ${GROW_VIEW.w} ${GROW_VIEW.h}`}
        // A phone sees the middle 660, its own vine whole and the word twice as large (WI-176).
        preserveAspectRatio="xMidYMid slice"
        data-grow="wait"
        aria-hidden="true"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mx-auto block aspect-[1200/400] h-auto w-full max-w-[1280px] phone:aspect-[660/400]"
      >
        <defs>
          <pattern
            id="gr-dots"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="3" cy="3" r="2.2" fill="#ffffff" />
          </pattern>
          <mask
            id="gr-mask"
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={GROW_VIEW.w}
            height={GROW_VIEW.h}
          >
            <rect
              width={GROW_VIEW.w}
              height={GROW_VIEW.h}
              fill="url(#gr-dots)"
            />
          </mask>
          <linearGradient
            id="gr-ink"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1={GROW_BASE}
            x2="0"
            y2={GROW_BASE - 170}
          >
            <stop offset="0" stopColor="var(--route)" />
            <stop offset="1" stopColor="var(--x-title)" />
          </linearGradient>
          <radialGradient id="gr-bud" cx="35%" cy="32%" r="70%">
            <stop offset="0" stopColor="#9be08f" />
            <stop offset=".6" stopColor="#339970" />
            <stop offset="1" stopColor="#116761" />
          </radialGradient>
          <radialGradient id="gr-fruit" cx="35%" cy="32%" r="70%">
            <stop offset="0" stopColor="#ffd2a8" />
            <stop offset=".3" stopColor="#f0663e" />
            <stop offset="1" stopColor="#c0282b" />
          </radialGradient>
        </defs>
        <Sky />
        {/* The vine, the leaves and the flower: a wide screen's and a phone's (WI-176). */}
        <g data-set="wide" className="phone:hidden">
          <Vine v={GROW_VINES.wide} />
        </g>
        <g data-set="phone" className="hidden phone:inline">
          <Vine v={GROW_VINES.phone} />
        </g>
        <g transform={LEAN}>
          <g mask="url(#gr-mask)" fill="url(#gr-ink)">
            {GROW_LETTERS.map((l, i) => (
              <text
                key={i}
                data-g="letter"
                x={l.x}
                y={GROW_BASE}
                fontSize={GROW_SIZE}
                fontWeight="600"
                className="[transform-box:fill-box] [transform-origin:50%_100%]"
                style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
              >
                {l.char}
              </text>
            ))}
          </g>
          {GROW_DOTS.map((d) => (
            <circle
              key={d.letter}
              data-g="bud"
              cx={d.cx}
              cy={d.cy}
              r={d.r * 1.25}
              fill="url(#gr-fruit)"
              stroke="#8f1d1d"
              strokeWidth="1.5"
              className="[transform-box:fill-box] [transform-origin:50%_50%]"
            />
          ))}
          {/* Once it rests, a letter pressed is watered again (pointer only: a small joy). */}
          {GROW_LETTERS.map((l, i) => (
            <rect
              key={i}
              x={l.x}
              y={GROW_BASE - 170}
              width={(GROW_LETTERS[i + 1]?.x ?? l.x + 92) - l.x}
              height="185"
              fill="transparent"
              data-g="hit"
              onClick={() => void water(i)}
            />
          ))}
        </g>
        <g data-g="fx" />
        <g
          data-g="can"
          style={{ opacity: 0 }}
          className="pointer-events-none [transform-box:fill-box] [transform-origin:50%_50%]"
        >
          <path
            d="M32 30c0-20 34-20 34 0"
            fill="none"
            stroke="#0B3B52"
            strokeWidth="5"
          />
          <path d="M74 42 L101 22" stroke="#0B3B52" strokeWidth="10" />
          <path d="M74 42 L101 22" stroke="#1F9E97" strokeWidth="5" />
          <ellipse
            cx="102"
            cy="20"
            rx="6"
            ry="8"
            transform="rotate(-35 102 20)"
            fill="#F5B731"
            stroke="#0B3B52"
            strokeWidth="2.5"
          />
          <path
            d="M22 30h58l-7 44H29z"
            fill="#1F9E97"
            stroke="#0B3B52"
            strokeWidth="4"
          />
          <path d="M32 44h38" stroke="#FFF6E3" strokeWidth="4" opacity=".55" />
        </g>
      </svg>
      {/* No script: the finished picture. */}
      <noscript>
        <style>
          {
            '[data-grow=wait] [data-g]{transform:none!important;stroke-dashoffset:0!important}'
          }
        </style>
      </noscript>
    </div>
  );
}
