'use client';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/*
 * Every dot is a day (WI-175, the owner's choice for the streak tile, idea 6). The dotted name is
 * made of drops: they fall one after another, each becomes a dot, and the name fills from the
 * bottom up like a vessel while a count runs from Day 1 to Day 365; the first days fill slowest.
 * It plays once, when the tile comes into view; with reduced motion the name is full at once.
 * Drawn on a canvas in the app's display face; the count is the words a screen reader gets.
 */

const W = 360;
const H = 120;
const STEP = 4;
const R = 1.6;
const DAYS = 365;
const FILL_MS = 4200;
const TEAL = [31, 158, 151];
const INK = [11, 59, 82];
const WATER = [79, 179, 217];
const mix = (a: number[], b: number[], k: number) =>
  a.map((v, i) => Math.round(v + (b[i] - v) * k));

/** Slow at first, then steady: the first days are the hardest. */
const filled = (k: number) =>
  k < 0.15 ? (k / 0.15) ** 2 * 0.06 : 0.06 + ((k - 0.15) / 0.85) * 0.94;

export function DotDays() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [day, setDay] = useState(DAYS);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    let alive = true;
    let observer: IntersectionObserver | undefined;
    (async () => {
      const family = getComputedStyle(c).fontFamily;
      await document.fonts.load(`600 96px ${family}`);
      if (!alive) return;
      // The name's dots: grid points inside the leaned letters.
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const o = off.getContext('2d')!;
      o.font = `600 96px ${family}`;
      o.textAlign = 'center';
      o.setTransform(
        1,
        0,
        Math.tan((10 * Math.PI) / 180) * -1,
        1,
        0.176 * 88,
        0,
      );
      o.fillText('Silsila', W / 2, 88);
      const img = o.getImageData(0, 0, W, H).data;
      const dots: { x: number; y: number; k: number; t: number }[] = [];
      let top = H;
      let bottom = 0;
      for (let y = STEP / 2; y < H; y += STEP)
        for (let x = STEP / 2; x < W; x += STEP)
          if (img[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 140) {
            dots.push({ x, y, k: -y + Math.random() * 12, t: 0 });
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
      dots.sort((a, b) => a.k - b.k);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = W * dpr;
      c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const draw = (now: number, shown: number) => {
        ctx.clearRect(0, 0, W, H);
        for (let i = 0; i < shown; i++) {
          const d = dots[i];
          const age = Math.min(1, (now - d.t) / 380);
          const ink = mix(
            TEAL,
            INK,
            Math.min(1, Math.max(0, (bottom - d.y) / (bottom - top))),
          );
          const [r, g, b] = mix(WATER, ink, age);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.arc(
            d.x,
            d.y - (1 - age) * 4,
            R * (0.6 + 0.4 * Math.min(1, age * 2)),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        dots.forEach((d) => (d.t = -1e9));
        draw(0, dots.length);
        return;
      }
      draw(0, 0);
      setDay(1);
      const play = () => {
        const t0 = performance.now();
        let shown = 0;
        const tick = (now: number) => {
          if (!alive) return;
          const k = Math.min(1, (now - t0) / FILL_MS);
          const want = Math.floor(dots.length * filled(k));
          while (shown < want) dots[shown++].t = now;
          setDay(Math.max(1, Math.round(DAYS * filled(k))));
          draw(now, shown);
          if (k < 1) requestAnimationFrame(tick);
          else {
            setDay(DAYS);
            requestAnimationFrame((n) => draw(n + 1000, dots.length));
          }
        };
        requestAnimationFrame(tick);
      };
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            observer?.disconnect();
            play();
          }
        },
        { threshold: 0.6 },
      );
      observer.observe(c);
    })();
    return () => {
      alive = false;
      observer?.disconnect();
    };
  }, []);

  return (
    <div>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        aria-hidden="true"
        className="block h-auto w-full max-w-[360px] font-display"
      />
      <p className="sr-only">
        A year of days, each a dot of the name: every dot is a day you showed
        up.
      </p>
      <p aria-hidden="true" className="m-0 mt-1 text-meta tabular-nums">
        Day {day}
      </p>
      {/* Its own line, there from the start so nothing moves when it shows. */}
      <p
        aria-hidden="true"
        className={cn(
          'm-0 text-row-2 text-ink-2 transition-opacity duration-700',
          day === DAYS ? 'opacity-100' : 'opacity-0',
        )}
      >
        Every dot is a day you showed up.
      </p>
    </div>
  );
}
