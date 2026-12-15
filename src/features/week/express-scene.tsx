import type { ReactNode } from 'react';
import { cableY, windowXs } from './express-domain';

/**
 * The Weekly Express's picture (WI-170), drawn on the server in one 1200×500 box: the sky and
 * the mountains, the lake, the viaduct, the goals station, the train and the flowers in front.
 * Every colour is a `--x-*` property of the card (`express-palette.ts`), so the hour changes the
 * picture without drawing it again. The scattered details come from a fixed seed: the same
 * picture on every visit. Nothing here moves by script; `express-view.tsx` moves the train and
 * the station.
 */

const RAIL = '#103544';
/** A fixed sequence, so the forest, the stars and the flowers stand still between visits. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const r1 = (n: number) => Math.round(n * 10) / 10;
const many = <T,>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => f(i));
function use(id: string, x: number, y: number, s: number, color?: string) {
  return (
    <use
      key={`${id}${x}${y}`}
      href={`#xp-${id}`}
      transform={`translate(${r1(x)} ${r1(y)}) scale(${r1(s * 100) / 100})`}
      color={color}
    />
  );
}
const v = (name: string) => `var(--x-${name})`;
const NIGHT = { opacity: v('night') };
const DAY = { opacity: v('day') };

export function ExpressDefs() {
  return (
    <defs>
      <linearGradient id="xp-sky" x2="0" y2="1">
        <stop stopColor={v('sky')} />
        <stop offset="1" stopColor={v('horizon')} />
      </linearGradient>
      <linearGradient id="xp-brass" x2="0" y2="1">
        <stop stopColor="#ffea79" />
        <stop offset=".6" stopColor="#ffbf38" />
        <stop offset="1" stopColor="#d88020" />
      </linearGradient>
      <linearGradient id="xp-engine" x2="0" y2="1">
        <stop stopColor="#38bbaf" />
        <stop offset=".55" stopColor="#0e8e85" />
        <stop offset="1" stopColor="#036064" />
      </linearGradient>
      <linearGradient id="xp-red" x2="0" y2="1">
        <stop stopColor="#ff7752" />
        <stop offset="1" stopColor="#c23225" />
      </linearGradient>
      <linearGradient id="xp-beam">
        <stop stopColor="#fff6a0" stopOpacity=".84" />
        <stop offset="1" stopColor="#fff6a0" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="xp-halo">
        <stop stopColor="#fffeb5" />
        <stop offset="1" stopColor="#ffe373" stopOpacity="0" />
      </radialGradient>
      <pattern
        id="xp-track"
        width="26"
        height="16"
        patternUnits="userSpaceOnUse"
      >
        <rect
          x="1"
          width="16"
          height="16"
          fill="#844839"
          stroke={RAIL}
          strokeWidth="2"
        />
      </pattern>
      <pattern
        id="xp-stone"
        width="88"
        height="36"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 0H88M0 18H88M20 0V18M65 18V36"
          fill="none"
          stroke={v('shade')}
          strokeWidth="1.7"
        />
      </pattern>
      <g id="xp-pine">
        <path d="M-3 0L0-56 4 0" fill={v('fir')} />
        <path
          d="M0-101L-18-64 -10-66 -25-39 -15-42 -31-13 -6-17 0-13 30-15 15-42 25-40 11-66 18-63Z"
          fill="currentColor"
        />
        <path
          d="M0-101L1-59 -6-53 3-56 0-32 -10-26 0-28 0-13 30-15 15-42 25-40 11-66 18-63Z"
          fill={v('fir')}
          opacity=".48"
        />
      </g>
      <g id="xp-cloud" fill={v('cloud')}>
        <path d="M-75 0Q-81-7-66-9H-51Q-48-29-26-22C-15-62 42-51 42-21Q61-25 66-8H81Q94 0 79 0Z" />
        <path d="M-40 8h-25m145 0h24" stroke={v('cloud')} strokeWidth="5" />
      </g>
      <g id="xp-peak">
        <path
          d="M-164 143L-101 85 -81 74 -45 35 -33 32 -6 3Q0-3 6 3L47 43 62 50 94 83 107 89 165 143Z"
          fill={v('rock')}
        />
        <path
          d="M0 1L47 43 62 50 94 83 107 89 165 143 23 143 38 118 11 93 18 81 -8 62Z"
          fill={v('ridge')}
        />
        <path
          d="M-81 74L-45 35 -33 32 -6 3Q0-3 6 3L47 43 62 50 86 75 46 57 53 73 20 52 10 64 -8 46 -44 78 -33 49Z"
          fill={v('snow')}
        />
        <path
          d="M0 1L47 43 62 50 86 75 46 57 53 73 20 52 10 64 -8 46 7 51 -3 29 14 40Z"
          fill={v('ice')}
        />
        <path
          d="M-33 49L-61 94 -39 87 -85 128 -50 96 -74 105Z"
          fill={v('ice')}
          opacity=".52"
        />
      </g>
      <g id="xp-cottage" stroke={v('fir')} strokeWidth="2">
        <path d="M-22 0V-28L0-46 22-28V0Z" fill={v('wall')} />
        <path d="M-28-26L0-51 28-26 24-21 0-41 -24-21Z" fill={v('roof')} />
        <path d="M-6 0V-18H5V0" fill={v('dark')} />
        <circle cy="-28" r="4" fill="#ffda61" />
      </g>
      <g id="xp-bloom">
        <path
          d="M0 0Q-2-11 2-21M0-7Q-8-16-10-13Q-9-5 0-7"
          fill={v('leaf')}
          stroke={v('pine')}
          strokeWidth="1.8"
        />
        <path
          d="M2-24C-6-31-7-22-3-21C-12-17-3-12 0-17C2-9 8-14 6-18C15-17 12-25 7-23C9-30 1-31 2-24"
          fill="currentColor"
        />
        <circle cx="2" cy="-21" r="3" fill="#ffac27" />
      </g>
    </defs>
  );
}

/**
 * The sky, the mountains, the village, the lake and the viaduct: everything behind the train.
 * Home's cable line (WI-170) has a meadow in front instead of the viaduct.
 */
export function ExpressBack({
  viaduct = true,
  sky = 'url(#xp-sky)',
}: {
  viaduct?: boolean;
  /**
   * The sky's fill. A second picture on the same page in other colours (the landing's night
   * footer) passes its own gradient: a gradient's stops take their colours where it is defined.
   */
  sky?: string;
}) {
  const rand = seeded(1934);
  const stars = many(70, (i) => (
    <circle
      key={i}
      className="motion-safe:animate-[express-twinkle_3s_infinite]"
      cx={Math.round(rand() * 1200)}
      cy={Math.round(rand() * 210)}
      r={r1(0.5 + rand() * 1.5)}
      style={{ animationDelay: `-${r1(rand() * 4)}s` }}
      fill="#fff9d1"
    />
  ));
  const forest = many(125, (i) => {
    const x = i * 10;
    const y = 247 + 23 * Math.sin((x - 220) / 115) - 15 * Math.cos(x / 172);
    return use('pine', x, y + 12, 0.09 + rand() * 0.31, v('hill2'));
  });
  const village = many(38, (i) =>
    use(
      'pine',
      i < 20 ? i * 16 : 815 + (i - 20) * 21,
      (i < 20 ? 250 : 258) + rand() * 15,
      0.17 + rand() * 0.28,
      v('pine'),
    ),
  );
  const ripples = many(60, (i) => (
    <path
      key={i}
      className="motion-safe:animate-[express-twinkle_3s_infinite]"
      style={{ animationDelay: `-${r1(rand() * 3)}s` }}
      d={`M${Math.round(rand() * 1200)} ${Math.round(290 + rand() * 210)}h${Math.round(5 + rand() * 47)}`}
      stroke={v('light')}
      opacity=".8"
      strokeWidth={r1(1 + rand() * 2)}
    />
  ));
  return (
    <g>
      <rect width="1200" height="290" fill={sky} />
      <g style={NIGHT}>
        {stars}
        <g transform="translate(700 76)">
          <path
            d="M0 0l80-36"
            className="motion-safe:animate-[express-shoot_12s_1s_infinite_both]"
            stroke="url(#xp-beam)"
            strokeWidth="3"
          />
        </g>
      </g>
      <g transform="translate(835 93)">
        <g style={DAY}>
          <g
            style={{ transform: `translateY(${v('sun-drop')})` }}
            className="transition-transform duration-700"
          >
            <circle r="105" fill="url(#xp-halo)" opacity=".65" />
            <g
              className="motion-safe:animate-[express-turn_52s_linear_infinite] [transform-box:fill-box] [transform-origin:center]"
              stroke={v('sunedge')}
              strokeWidth="5"
            >
              {many(16, (i) => (
                <path key={i} d="M0-55V-65" transform={`rotate(${22.5 * i})`} />
              ))}
            </g>
            <circle r="45" fill={v('sunedge')} />
            <circle r="37" fill={v('sun')} />
          </g>
        </g>
        <g style={NIGHT}>
          <circle r="95" fill="url(#xp-halo)" opacity=".27" />
          <circle r="36" fill="#fff6cf" />
          <path fill="#f0dfb8" d="M-5-35a36 36 0 0 0 19 68A37 37 0 0 1-5-35" />
          <circle cx="15" cy="-8" r="7" fill="#efe1bd" />
          <circle cx="4" cy="9" r="4" fill="#efe1bd" />
        </g>
      </g>
      <g style={{ opacity: v('cloud-o') }}>
        {(
          [
            [0, 131, 0.75],
            [485, 59, 0.64],
            [97, 167, 0.52],
            [717, 137, 0.62],
            [982, 96, 0.94],
            [1153, 131, 0.63],
            [322, 135, 0.43],
          ] as const
        ).map(([x, y, s], i) => (
          <g
            key={i}
            className="motion-safe:animate-[express-drift_21s_ease-in-out_infinite_alternate]"
            style={{ animationDelay: `-${i * 4}s` }}
          >
            {use('cloud', x, y, s)}
          </g>
        ))}
      </g>
      <g transform="translate(649 87)" style={DAY}>
        <g
          className="motion-safe:animate-[express-float_5s_ease-in-out_infinite_alternate]"
          stroke="#793f36"
          strokeWidth="1.8"
        >
          <path d="M-8 21L-4 32H4L8 21" fill="none" />
          <path d="M-6 31H6L5 39H-5Z" fill="#b15a35" />
          <path d="M-8 22C-72-46 72-46 8 22Z" fill="url(#xp-red)" />
          <path d="M-6 21C-41-40 41-40 6 21Z" fill="#fff2bb" stroke="none" />
          <path d="M-2 21C-16-39 16-39 2 21Z" fill="#e94e33" stroke="none" />
          <path d="M-9 21H9" strokeWidth="4" />
        </g>
      </g>
      <g
        className="motion-safe:animate-[express-cross_33s_-7s_linear_infinite]"
        stroke={v('sub')}
        strokeWidth="2.7"
        fill="none"
      >
        <path d="M0 49q8-2 13 6q4-9 12-10M35 36q6-2 10 4q3-7 9-7M46 61q6-1 10 5q4-8 10-8" />
      </g>
      <path
        d="M0 204L60 159 145 220 218 163 282 235 451 162 498 190 574 141 690 235 833 153 907 211 1030 144 1106 195 1200 136V308H0"
        fill={v('far')}
      />
      {(
        [
          [85, 150, 0.8],
          [419, 151, 0.9],
          [289, 131, 1.1],
          [869, 157, 0.78],
          [955, 113, 1.13],
          [748, 145, 0.96],
          [1150, 171, 0.74],
        ] as const
      ).map(([x, y, s]) => use('peak', x, y, s))}
      <path
        d="M0 173Q140 173 335 256Q542 305 768 216Q911 158 1082 223L1200 162V350H0"
        fill={v('hill')}
      />
      <path
        d="M0 219Q118 175 329 264Q449 295 598 252C823 173 948 297 1200 194V350H0"
        fill={v('hill2')}
      />
      {forest}
      <path
        d="M0 242Q149 210 375 282L633 292Q840 230 1200 204V383H0"
        fill={v('lawn')}
      />
      {(
        [
          [125, 250, 0.69],
          [195, 249, 0.53],
          [235, 258, 0.39],
          [815, 268, 0.47],
          [877, 253, 0.64],
          [919, 250, 0.46],
          [1154, 264, 0.78],
        ] as const
      ).map(([x, y, s]) => use('cottage', x, y, s))}
      {village}
      <path
        d="M0 274Q135 236 358 286Q223 295 464 309L268 332H0M595 306Q870 236 1200 245V322Z"
        fill={v('grass')}
      />
      <path
        d="M331 284Q587 289 683 280L582 295 1200 319V500H0V328L417 303Z"
        fill={v('lake')}
      />
      {ripples}
      {(
        [
          [0, 355, 1.64],
          [98, 352, 1.3],
          [143, 358, 0.87],
          [46, 362, 1.89],
          [189, 358, 0.66],
          [262, 354, 0.52],
          [228, 355, 0.92],
          [931, 360, 1],
          [967, 360, 1.56],
          [1190, 355, 1.82],
          [1162, 356, 1.42],
          [875, 359, 0.72],
          [285, 358, 0.38],
        ] as const
      ).map(([x, y, s], i) =>
        use('pine', x, y, s, i % 2 ? v('pine') : v('leaf')),
      )}
      {viaduct ? <Viaduct /> : <Meadow />}
    </g>
  );
}

/** Nine stone arches and the line on top: the train rides the top edge of the running rail. */
function Viaduct() {
  return (
    <g>
      <path d="M0 367H1200V437H0Z" fill={v('stone')} />
      {many(9, (i) => (
        <g key={i} transform={`translate(${i * 140 - 52} 0)`}>
          <path
            d="M0 426H140V505H124V499A54 54 0 0 0 16 499V505H0Z"
            fill={v('stone')}
          />
          <path
            d="M12 504V499A58 58 0 0 1 128 499V504"
            stroke={v('dark')}
            strokeWidth="15"
            fill="none"
          />
          <path
            d="M6 504V499A64 64 0 0 1 134 499V504"
            stroke={v('shade')}
            strokeWidth="10"
            fill="none"
            strokeDasharray="11 4"
          />
        </g>
      ))}
      <path d="M0 368H1200V435H0Z" fill="url(#xp-stone)" />
      <path d="M0 374H1200" stroke={v('dark')} strokeWidth="9" />
      <path d="M0 380H1200" stroke={v('shade')} strokeWidth="5" />
      <rect y="356" width="1200" height="14" fill="url(#xp-track)" />
      <path d="M0 356H1200M0 369H1200" stroke={RAIL} strokeWidth="6" />
      <path d="M0 354H1200" stroke="#b6ccd0" strokeWidth="2" />
    </g>
  );
}

/** The goals station: one window a goal, lit gold once it is done; the flag on its roof. */
export function ExpressStation({
  done,
  total,
  label = 'GOALS',
}: {
  done: number;
  total: number;
  /** The sign over its door: GOALS on Goal, TODAY on Home. */
  label?: string;
}) {
  const xs = windowXs(total);
  // Seven windows at most; a week of more goals (no limit since WI-178) lights its share.
  const lit =
    total > xs.length
      ? Math.max(done > 0 ? 1 : 0, Math.round((done * xs.length) / total))
      : done;
  return (
    <g stroke={RAIL} strokeWidth="3">
      <rect x="-103" y="-8" width="206" height="10" rx="3" fill={v('shade')} />
      <path d="M-80-8V-112H80V-8" fill={v('wall')} />
      <path
        d="M-77-68H77M-77-55H77M-77-42H77M-77-29H77M-77-16H77"
        opacity=".25"
        stroke={v('dark')}
      />
      <path d="M-94-79L-79-119H79L94-79Z" fill={v('roof')} />
      <path
        d="M-78-114H78M-83-102H83M-88-90H88"
        stroke="#ff9065"
        opacity=".68"
      />
      <path d="M0-138V-202" strokeWidth="4" />
      <g transform="translate(0 -199)">
        <path
          className="motion-safe:animate-[express-flutter_1.1s_ease-in-out_infinite_alternate]"
          d="M0 0Q10-5 23 0T48 1L43 13 48 23Q35 28 21 22T0 22Z"
          fill="#ff5637"
          strokeWidth="2.5"
        />
      </g>
      <circle cy="-204" r="4" fill="#ffc746" strokeWidth="2" />
      <path d="M-33-80V-128L0-155 33-128V-80Z" fill="#fff0bf" />
      <path
        d="M-45-123L0-164 45-123 39-116 0-150 -39-116Z"
        fill="url(#xp-red)"
      />
      <circle cy="-116" r="19" fill="url(#xp-brass)" />
      <circle cy="-116" r="15" fill="#fff7df" strokeWidth="2" />
      <path d="M0-126V-116L8-112" fill="none" />
      <path d="M-96-82H96V-74H-96Z" fill="#ae3c2b" />
      <rect x="-53" y="-90" width="106" height="30" rx="6" fill="#113c48" />
      <text
        y="-69"
        fill="#fff1bf"
        textAnchor="middle"
        fontSize="18"
        letterSpacing="3"
        fontWeight="850"
        stroke="none"
      >
        {label}
      </text>
      {xs.map((x, i) => {
        const on = i < lit;
        return (
          <g key={i} transform={`translate(${x} -52)`}>
            <g
              className={
                on
                  ? 'motion-safe:animate-[express-pop_.5s_both] [transform-box:fill-box] [transform-origin:center]'
                  : undefined
              }
              style={
                on ? { animationDelay: `${r1(1.05 + i * 0.16)}s` } : undefined
              }
            >
              <path
                d="M-9 30V8A9 9 0 0 1 9 8V30Z"
                fill={on ? 'url(#xp-brass)' : v('glass')}
                strokeWidth="2.6"
              />
              <path d="M-9 13H9M0 13V30" strokeWidth="2" />
              {on && (
                <ellipse
                  cy="14"
                  rx="22"
                  ry="31"
                  fill="url(#xp-halo)"
                  stroke="none"
                  opacity=".6"
                  className="motion-safe:animate-[express-glow_2.2s_ease-in-out_infinite]"
                />
              )}
              <path d="M-10 31H10" strokeWidth="4" />
            </g>
          </g>
        );
      })}
      <path d="M-82-70V-10M82-70V-10" strokeWidth="7" />
    </g>
  );
}

/** A wheel the view turns by the distance run (`data-wheel` is its radius). */
function Wheel({ x, r }: { x: number; r: number }) {
  return (
    <g transform={`translate(${x} ${-r})`}>
      <g data-wheel={r}>
        <circle r={r - 1} fill={RAIL} strokeWidth="2" />
        <circle
          r={r1(r * 0.71)}
          fill="#dd4a2d"
          stroke="#ffba52"
          strokeWidth="2"
        />
        {many(4, (i) => (
          <path
            key={i}
            d={`M0 ${r1(-r * 0.6)}V${r1(r * 0.6)}`}
            stroke={RAIL}
            strokeWidth="2.8"
            transform={`rotate(${i * 45})`}
          />
        ))}
        <circle r={r1(r * 0.29)} fill="#ffcb54" strokeWidth="2" />
      </g>
    </g>
  );
}

/**
 * The train: Rumi at the engine's window and two coaches behind. Its origin is the engine's
 * front on the rail; the view sets where that is.
 */
export function ExpressTrain() {
  return (
    <g stroke={RAIL} strokeWidth="3.5">
      {many(2, (i) => (
        <g key={i} transform={`translate(${-264 - i * 156} 0)`}>
          <path d="M114-19H163" strokeWidth="8" />
          <rect
            x="5"
            y="-78"
            width="142"
            height="60"
            rx="5"
            fill={i ? 'url(#xp-engine)' : 'url(#xp-red)'}
          />
          <rect
            x="6"
            y="-72"
            width="140"
            height="38"
            fill="#ffdfa1"
            strokeWidth="2.5"
          />
          <rect x="1" y="-83" width="150" height="13" rx="6" fill="#164857" />
          <path d="M10-79H142" strokeWidth="2" stroke="#47807e" />
          {many(5, (j) => (
            <g key={j} transform={`translate(${14 + 26 * j} -65)`}>
              <rect
                width="20"
                height="26"
                rx="4"
                fill={v('glass')}
                strokeWidth="2.7"
              />
              <rect
                width="20"
                height="26"
                rx="4"
                fill="url(#xp-brass)"
                style={NIGHT}
              />
              <path
                d="M4 13L12 5M10 16L16 10"
                strokeWidth="3"
                stroke="#fff"
                opacity=".62"
              />
            </g>
          ))}
          <path d="M12-27H139" stroke="#ffcf60" strokeWidth="3" />
          <rect y="-20" width="151" height="7" rx="3" fill="#14394b" />
          {[22, 46, 106, 130].map((x) => (
            <Wheel key={x} x={x} r={11} />
          ))}
        </g>
      ))}
      <g>
        <path d="M-105-24H55L73-4H41M-97-18H43" fill="url(#xp-red)" />
        <path d="M52-18L61-6M45-16L50-6" strokeWidth="2" />
        <path d="M-98-24V-91H-30V-24" fill="url(#xp-engine)" />
        <rect x="-88" y="-83" width="46" height="44" rx="8" fill="#ffdd95" />
        <image
          x="-86"
          y="-81"
          width="43"
          height="45"
          href="/mascot/head-open-sm.webp"
        />
        <path
          d="M-105-89Q-118-102-99-103H-30Q-12-102-22-89Z"
          fill="url(#xp-red)"
        />
        <path d="M-95-98H-33" stroke="#ffa880" strokeWidth="2" />
        <rect
          x="-20"
          y="-76"
          rx="10"
          width="24"
          height="24"
          fill="url(#xp-brass)"
        />
        <path d="M18-58L14-91H43L38-58" fill="#134154" />
        <rect
          x="10"
          y="-99"
          width="37"
          height="12"
          rx="4"
          fill="url(#xp-red)"
        />
        <path d="M17-79H40" stroke="#ffcd4b" strokeWidth="5" />
        <rect
          x="-31"
          y="-61"
          width="85"
          height="40"
          rx="10"
          fill="url(#xp-engine)"
        />
        <path d="M-23-54H44" stroke="#85d7c5" strokeWidth="3" />
        <path d="M-12-60V-26M28-60V-26" stroke="#ffce50" strokeWidth="6" />
        <rect x="43" y="-62" height="40" width="13" fill="#133f50" rx="6" />
        <rect
          x="-105"
          y="-31"
          width="168"
          height="10"
          rx="4"
          fill="url(#xp-red)"
        />
        <path
          d="M60-47L206-90V-7L60-36"
          fill="url(#xp-beam)"
          stroke="none"
          style={NIGHT}
        />
        <circle cx="58" cy="-44" r="10" fill="#ffbd32" />
        <circle cx="59" cy="-44" r="5" stroke="none" fill="#ffffcf" />
        <circle
          className="motion-safe:animate-[express-glow_2.2s_ease-in-out_infinite]"
          cx="61"
          cy="-44"
          r="24"
          stroke="none"
          fill="url(#xp-halo)"
        />
        <g transform="translate(29 -109)" stroke="none" fill="#fffef4">
          {many(6, (i) => (
            <g
              key={i}
              className="motion-safe:animate-[express-smoke_3.9s_ease-out_infinite] motion-reduce:hidden"
              style={{ animationDelay: `-${r1(0.65 * i)}s` }}
            >
              <circle r="11" />
              <circle r="8" cx="8" cy="3" />
              <circle r="9" cx="-9" cy="1" />
            </g>
          ))}
        </g>
      </g>
      <Wheel x={-66} r={18} />
      <Wheel x={-13} r={18} />
      <Wheel x={30} r={12} />
      <g data-rod="">
        <rect
          x="-72"
          y="-21"
          width="65"
          height="9"
          rx="4.5"
          fill="#ecb655"
          strokeWidth="2.8"
        />
        <circle cx="-66" cy="-16.5" r="1.5" />
        <circle cx="-13" cy="-16.5" r="1.5" />
      </g>
    </g>
  );
}

/** The flowered banks in both front corners. */
export function ExpressFront() {
  const rand = seeded(4021);
  const side = (s: number): ReactNode => (
    <g key={s} transform={`translate(${s * 1200} 0) scale(${s ? -1 : 1} 1)`}>
      <path
        d="M0 417Q37 395 54 440Q86 422 105 463Q146 434 184 481Q238 458 265 500H0"
        fill={v('pine')}
      />
      <path
        d="M0 451Q26 438 55 468Q97 439 130 486Q173 461 203 500H0"
        fill={v('leaf')}
      />
      {many(23, (i) => (
        <g
          key={i}
          transform={`translate(${i * 10} ${r1(449 + i * 2.6 + rand() * 31)})`}
        >
          <g
            className="motion-safe:animate-[express-breeze_2s_ease-in-out_infinite_alternate]"
            style={{ animationDelay: `-${r1(rand() * 3)}s` }}
          >
            {use(
              'bloom',
              0,
              0,
              0.56 + rand() * 0.7,
              ['#fffdee', '#ffad27', '#ff6843'][i % 3],
            )}
          </g>
        </g>
      ))}
    </g>
  );
  return <g>{[side(0), side(1)]}</g>;
}

/** Home's meadow (WI-170): the lawn, a stream and wild flowers where the viaduct stands on Goal. */
function Meadow() {
  const rand = seeded(2718);
  return (
    <g>
      <path
        d="M0 298Q160 288 539 358Q895 256 1200 289V500H0Z"
        fill={v('lawn')}
      />
      <path d="M0 359Q240 293 648 374T1200 325V500H0" fill={v('grass')} />
      <path
        d="M491 351Q834 367 596 412T734 510H439Q311 456 519 408T491 351"
        fill={v('lake')}
      />
      {many(60, (i) =>
        use(
          'bloom',
          rand() * 1200,
          356 + rand() * 144,
          0.18 + rand() * 0.4,
          i % 2 ? '#ffe25e' : '#ffffff',
        ),
      )}
    </g>
  );
}

/** Home's cable: two wires across the valley on two towers. */
export function ExpressCable() {
  return (
    <g>
      <path
        d="M-10 144Q600 239 1210 144"
        stroke={RAIL}
        strokeWidth="5"
        fill="none"
      />
      <path
        d="M-10 133Q600 228 1210 133"
        stroke={RAIL}
        strokeWidth="2"
        fill="none"
      />
      {[170, 978].map((x) => (
        <g
          key={x}
          transform={`translate(${x} ${r1(cableY(x))})`}
          stroke={RAIL}
          strokeWidth="4"
          fill="#458582"
        >
          <path d="M-6 0L-15 182H15L6 0Z" />
          <path d="M-7 15L7 52 -8 94 11 135 -13 173" fill="none" />
          <rect x="-30" y="-5" width="60" height="11" rx="5" />
          <circle cx="19" cy="-6" r="6" />
          <circle cx="-19" cy="-6" r="6" />
        </g>
      ))}
    </g>
  );
}

/** The cable car with Rumi at its window; its origin is where it hangs from the cable. */
export function ExpressCableCar() {
  return (
    <g stroke={RAIL} strokeWidth="4">
      <path d="M-25-4H23M0 0V36" strokeWidth="9" />
      <circle cx="-19" cy="-6" r="7" fill="#efb543" />
      <circle cx="19" cy="-6" r="7" fill="#efb543" />
      <rect
        x="-66"
        y="33"
        width="132"
        height="93"
        rx="27"
        fill="url(#xp-red)"
      />
      <rect x="-57" y="43" width="114" height="51" rx="16" fill={v('glass')} />
      <path
        d="M-47 71L-35 57M36 76L47 63"
        stroke="#fff4cf"
        opacity=".7"
        strokeWidth="6"
      />
      <image
        x="-25"
        y="44"
        width="50"
        height="49"
        href="/mascot/head-open-sm.webp"
      />
      <path d="M-28 44V93M28 44V93" />
      <path d="M-54 106H54" stroke="#ffdc62" strokeWidth="6" />
      <rect x="-41" y="115" width="82" height="22" rx="9" fill="#114454" />
      <text
        y="131"
        fontSize="15"
        fontWeight="800"
        textAnchor="middle"
        stroke="none"
        fill="#fff0c2"
      >
        SILSILA
      </text>
    </g>
  );
}
