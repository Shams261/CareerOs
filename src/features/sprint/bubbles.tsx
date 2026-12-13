import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import type { Bubble, BubbleTone } from './domain';

/**
 * Each fact its own soft colour (the owner's ask of 2026-12-12): a `--bubble-*` hue from the
 * tokens, mixed into the surface for the fill, so it is gentle in both themes. How well a fact
 * went is its size, its ring and a glow, never its colour.
 */
const TONE: Record<
  BubbleTone,
  { size: string; ring: string; mix: string; glow: string }
> = {
  gold: {
    size: 'size-[116px] phone:size-[94px]',
    ring: 'p-[5px]',
    mix: '40%',
    glow: '[box-shadow:0_0_0_6px_color-mix(in_srgb,var(--hue)_18%,transparent),var(--shadow-md)]',
  },
  strong: {
    size: 'size-[104px] phone:size-[86px]',
    ring: 'p-1',
    mix: '32%',
    glow: '[box-shadow:var(--shadow-md)]',
  },
  good: {
    size: 'size-[94px] phone:size-[80px]',
    ring: 'p-[3px]',
    mix: '26%',
    glow: '[box-shadow:var(--shadow-sm)]',
  },
  soft: {
    size: 'size-[86px] phone:size-[74px]',
    ring: 'p-[2px]',
    mix: '20%',
    glow: '[box-shadow:var(--shadow-sm)]',
  },
};

/**
 * A sprint's facts as bubbles (WI-169; shared since WI-171 by a kept sprint's page and Progress's
 * "This sprint so far"): coloured by the fact, larger when it went best, set in a zigzag,
 * floating at its own pace with a turning ring. Under reduced motion they stand still.
 */
export function SprintBubbles({
  bubbles,
  className,
}: {
  bubbles: Bubble[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'm-0 flex flex-wrap items-start justify-center gap-x-5 gap-y-2 pb-2 phone:gap-x-2',
        className,
      )}
    >
      {bubbles.map((f, i) => {
        const t = TONE[f.tone];

        return (
          <div
            key={f.label}
            className={cn(
              'flex w-32 flex-col-reverse items-center gap-2 text-center even:mt-7 phone:w-[30%] phone:even:mt-5',
              'motion-safe:animate-[bubble-float_var(--float)_ease-in-out_infinite]',
            )}
            style={
              {
                '--float': `${4.2 + (i % 3) * 0.9}s`,
                animationDelay: `${-i * 0.7}s`,
              } as CSSProperties
            }
          >
            <dt className="text-row-2 leading-snug text-ink-2 phone:text-[12.5px]">
              {f.label}
            </dt>
            <dd
              className={cn(
                'relative m-0 grid place-items-center rounded-full',
                t.size,
                t.ring,
                t.glow,
              )}
              style={
                {
                  '--hue': `var(--bubble-${f.key})`,
                } as CSSProperties
              }
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-[conic-gradient(var(--hue),color-mix(in_srgb,var(--hue)_25%,transparent)_40%,var(--hue)_70%,color-mix(in_srgb,var(--hue)_25%,transparent)_90%,var(--hue))] motion-safe:animate-[silsila-spin_9s_linear_infinite]"
              />
              <span
                className={cn(
                  // A long value ("84 h 45 min") wraps at its space inside the circle, never over the ring.
                  'relative grid size-full place-items-center rounded-full px-2 text-center leading-tight font-semibold text-ink tabular-nums',
                  f.value.length <= 7 && 'whitespace-nowrap',
                  f.value.length > 7
                    ? 'text-row phone:text-[13px]'
                    : f.value.length > 4
                      ? 'text-card-title phone:text-[15px]'
                      : 'text-card-title',
                )}
                style={{
                  background: `color-mix(in srgb, var(--hue) ${t.mix}, var(--surface))`,
                }}
              >
                {f.value}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
