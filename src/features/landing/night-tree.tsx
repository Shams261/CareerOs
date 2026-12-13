/*
 * The tree the hero's seed became (WI-175, the owner's footer choice A of 2026-12-13): full and
 * in fruit on the meadow of the night valley, with fireflies. Drawn in the footer's picture
 * (its viewBox is 0 30 1200 470); the fireflies drift and glow only when motion is welcome.
 */

const CANOPY: [number, number, number][] = [
  [-118, -150, 56],
  [118, -156, 58],
  [-56, -208, 66],
  [60, -214, 68],
  [0, -264, 62],
  [0, -150, 80],
];
const FRUIT: [number, number][] = [
  [-124, -138],
  [-72, -210],
  [-8, -272],
  [62, -232],
  [124, -170],
  [30, -150],
  [-40, -118],
  [92, -120],
  [-104, -190],
  [20, -206],
];
const FLIES: [number, number, number][] = [
  [760, 300, 0],
  [860, 250, 1.3],
  [1170, 240, 0.6],
  [930, 170, 2.1],
  [1110, 310, 1.7],
  [700, 360, 0.9],
  [1180, 190, 2.6],
];

export function NightTree() {
  return (
    <g>
      <defs>
        <radialGradient id="nt-canopy" cx="70%" cy="22%" r="85%">
          <stop offset="0" stopColor="#4aa57c" />
          <stop offset=".55" stopColor="#236f58" />
          <stop offset="1" stopColor="#0f3f3a" />
        </radialGradient>
        <radialGradient id="nt-fruit" cx="35%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffd2a8" />
          <stop offset=".35" stopColor="#f0663e" />
          <stop offset="1" stopColor="#9c1f22" />
        </radialGradient>
        <radialGradient id="nt-glow">
          <stop offset="0" stopColor="#fbe98a" />
          <stop offset="1" stopColor="#fbe98a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="1000" cy="452" rx="150" ry="22" fill="var(--x-grass)" />
      <g transform="translate(1000 448) scale(.78)">
        <path
          d="M0 0 C-5 -40 5 -82 0 -132"
          stroke="#5a3a24"
          strokeWidth="24"
          fill="none"
        />
        <path
          d="M0 -70 Q-30 -100 -64 -122"
          stroke="#5a3a24"
          strokeWidth="10"
          fill="none"
        />
        <path
          d="M0 -88 Q36 -110 72 -136"
          stroke="#5a3a24"
          strokeWidth="10"
          fill="none"
        />
        {CANOPY.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            fill="url(#nt-canopy)"
            stroke="#0c3631"
            strokeWidth="2"
          />
        ))}
        {FRUIT.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="11"
            fill="url(#nt-fruit)"
            stroke="#6e1518"
            strokeWidth="1.5"
          />
        ))}
      </g>
      {FLIES.map(([x, y, delay], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g
            className="motion-safe:animate-[landing-firefly_4.5s_ease-in-out_infinite_alternate]"
            style={{ animationDelay: `-${delay}s` }}
          >
            <circle r="13" fill="url(#nt-glow)" opacity=".8" />
            <circle r="2.4" fill="#fff7c0" />
          </g>
        </g>
      ))}
    </g>
  );
}
