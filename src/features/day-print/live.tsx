'use client';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PanelButton } from '@/components/side-panel';
import { HEIGHT, WIDTH, type DayPrintModel } from './domain';
import { CARD_HEAD, CARD_HEADING } from './print';
import { buttonProps } from '@/components/ui/button-class';
import { CARD as BASE_CARD, MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

// The whole card is the target of the link in its corner (WI-080): the link's hover and focus
// show on the card, and the link itself keeps a 24px target.
const CARD = ui(
  BASE_CARD,
  'relative has-[button:hover]:border-border-strong has-[button:focus-visible]:[outline:2px_solid_var(--focus-ring)] has-[button:focus-visible]:outline-offset-2',
);
const CARD_LINK = buttonProps(
  { variant: 'link' },
  "mt-2.5 flex min-h-6 items-center justify-end gap-1 text-[13px] after:absolute after:inset-0 after:content-[''] focus-visible:[outline:none]",
);
// A ring this tab has not shown before draws itself in once, when motion is allowed.
const RING_NEW =
  'motion-safe:animate-[ring-draw_900ms_var(--motion-easing)_var(--delay)_both] motion-safe:[stroke-dashoffset:var(--c)]';

/**
 * Today's rings, live (WI-071): the Day Print's chain of rings while the day is still open,
 * one per recorded session, growing as the day goes. A ring the tab has not shown before
 * draws itself in once; reduced motion shows it at once. It is the record, never a score.
 */
export function LivePrint({
  model,
  day,
}: {
  model: DayPrintModel;
  day: string;
}) {
  // Until the first frame every ring is "seen", so the first paint matches the server's.
  const [seen, setSeen] = useState(model.rings.length);
  useEffect(() => {
    const key = `silsila-rings:${day}`;
    let last = model.rings.length;
    try {
      const kept = sessionStorage.getItem(key);
      if (kept !== null) last = Number(kept);
      sessionStorage.setItem(key, String(model.rings.length));
    } catch {
      /* no storage: the rings show at once */
    }
    const frame = requestAnimationFrame(() =>
      setSeen(Math.min(last, model.rings.length)),
    );
    return () => cancelAnimationFrame(frame);
  }, [model.rings.length, day]);
  const id = `live-print-${day}`;
  return (
    <section className={CARD} aria-labelledby={`${id}-heading`}>
      <div className={CARD_HEAD}>
        <h2 id={`${id}-heading`} className={`m-0 ${CARD_HEADING}`}>
          Today so far
        </h2>
        <span className={MUTED}>
          {model.rings.length} session{model.rings.length === 1 ? '' : 's'}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT - 60}`}
        role="img"
        aria-label={`${model.headline} ${model.detail}`}
        className="mx-0 mt-1 mb-0.5 block w-full"
      >
        {model.rings.map((r, i) => {
          const c = 2 * Math.PI * r.r;
          return (
            <circle
              key={i}
              cx={r.cx}
              cy={r.cy}
              r={r.r}
              fill="none"
              stroke={r.colour}
              strokeWidth={Math.max(5, r.r * 0.16)}
              className={i >= seen ? RING_NEW : undefined}
              style={
                i >= seen
                  ? ({
                      '--c': c,
                      '--delay': `${(i - seen) * 160}ms`,
                    } as React.CSSProperties)
                  : undefined
              }
              strokeDasharray={i >= seen ? c : undefined}
              transform={`rotate(-90 ${r.cx} ${r.cy})`}
            />
          );
        })}
      </svg>
      <p className="m-0 text-[14px] font-medium">{model.headline}</p>
      {/* The whole card opens Activity, the last fourteen days (WI-080). */}
      <PanelButton panel="activity" {...CARD_LINK}>
        Activity <ArrowRight size={14} aria-hidden="true" />
      </PanelButton>
    </section>
  );
}
