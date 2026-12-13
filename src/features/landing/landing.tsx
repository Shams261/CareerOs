import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Check, Undo2 } from 'lucide-react';
import { BrandLogo } from '@/components/brand';
import { CARD_TITLE, EYEBROW } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { expressStyle } from '@/features/week/express-palette';
import {
  ExpressBack,
  ExpressDefs,
  ExpressFront,
  ExpressStation,
  ExpressTrain,
} from '@/features/week/express-scene';
import { SprintBubbles } from '@/features/sprint/bubbles';
import type { Bubble } from '@/features/sprint/domain';

/*
 * The landing page (WI-172, the owner's plan of 2026-12-12): what Silsila is, for anyone who
 * opens usesilsila.me signed out, in the Garden Planner's order (an illustrated band, the big
 * title, numbered steps on pale panels with white cards inside, a sticky bar at the foot) and
 * Silsila's own art: the Weekly Express's valley by day. Every example is made up; nothing is
 * read from a database. Sign-in stays the owner's alone: the bar says so.
 */

/** A pale panel holding a white card, the Garden Planner's step. */
const PANEL =
  'flex flex-col gap-4 rounded-xl border-2 border-outline bg-surface-2 p-5 [box-shadow:var(--shadow-poster-sm)] phone:p-4';
const INNER =
  'rounded-lg border border-border bg-surface p-4 text-row-2 text-ink [box-shadow:var(--shadow-sm)]';
const STEP_NUMBER =
  'grid size-9 shrink-0 place-items-center rounded-full border-2 border-outline bg-gold font-ui text-[17px] font-bold text-[var(--poster-shade)]';
const SECTION = 'mx-auto w-full max-w-[1080px] px-6 phone:px-4';

/** A made-up kept sprint, drawn as a real one is. */
const SAMPLE_BUBBLES: Bubble[] = [
  { key: 'goals', label: 'Goals done', value: '26 of 36', tone: 'strong' },
  { key: 'days', label: 'Days counted', value: '21 of 30', tone: 'strong' },
  { key: 'streak', label: 'Best streak', value: '12 days', tone: 'gold' },
  { key: 'time', label: 'Time recorded', value: '38 h', tone: 'gold' },
];

function Step({
  n,
  title,
  text,
  children,
}: {
  n: number;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <li className={PANEL}>
      <div className="flex items-start gap-3">
        <span className={STEP_NUMBER} aria-hidden="true">
          {n}
        </span>
        <div>
          <h3 className={cn('m-0', CARD_TITLE)}>
            <span className="sr-only">Step {n}: </span>
            {title}
          </h3>
          <p className="m-0 mt-1 text-row-2 text-ink-2">{text}</p>
        </div>
      </div>
      <figure className={cn('m-0', INNER)}>
        <figcaption className="sr-only">An example</figcaption>
        {children}
      </figure>
    </li>
  );
}

function Feature({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className={PANEL}>
      <div>
        <h3 className={cn('m-0', CARD_TITLE)}>{title}</h3>
        <p className="m-0 mt-1 text-row-2 text-ink-2">{text}</p>
      </div>
      {children && (
        <figure className={cn('m-0', INNER)}>
          <figcaption className="sr-only">An example</figcaption>
          {children}
        </figure>
      )}
    </div>
  );
}

/** The valley by day: the train at Saturday, four of six goals lit at the station. */
function Valley() {
  return (
    <div
      aria-hidden="true"
      style={expressStyle('day')}
      className="relative overflow-hidden border-b-2 border-outline bg-[var(--x-sky)]"
    >
      <svg
        viewBox="0 0 1200 500"
        // A phone keeps the right of the valley: the train and the GOALS station.
        preserveAspectRatio="xMaxYMax slice"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="block h-[clamp(300px,40vw,520px)] w-full phone:h-[240px]"
      >
        <ExpressDefs />
        <ExpressBack />
        <g transform="translate(1090 353)">
          <ExpressStation done={4} total={6} />
        </g>
        <g transform="translate(783 353)">
          <ExpressTrain />
        </g>
        <ExpressFront />
      </svg>
    </div>
  );
}

export function Landing() {
  return (
    <div data-ui="landing" className="w-full bg-canvas pb-28 text-ink">
      <header className="relative">
        <Valley />
        <div className="absolute inset-x-0 top-0">
          <div
            className={cn(
              SECTION,
              'flex items-center justify-between pt-5 phone:pt-3',
            )}
          >
            <span className="rounded-pill bg-surface/90 px-3 py-1.5 [box-shadow:var(--shadow-sm)]">
              <BrandLogo />
            </span>
            <Link
              href="/login"
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border-2 border-outline bg-surface px-4 font-semibold text-ink [box-shadow:var(--shadow-poster-sm)] hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--poster-shade)]"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <section
        className={cn(SECTION, '-mt-16 phone:-mt-8')}
        aria-labelledby="landing-title"
      >
        <div className="relative rounded-xl border-2 border-outline bg-surface px-8 py-7 [box-shadow:var(--shadow-poster)] phone:px-5 phone:py-5">
          <h1
            id="landing-title"
            className="m-0 font-display text-[clamp(40px,6vw,68px)] leading-[1.02] font-bold tracking-[-0.025em] text-balance"
          >
            <span className="text-primary">Plan once.</span>{' '}
            <span className="text-route-deep">Show up daily.</span>
          </h1>
          <p className="m-0 mt-3 max-w-[60ch] text-body text-ink-2">
            Silsila turns the routines you set once into a plan for each day,
            records what you actually did, and keeps one honest streak. A
            Target, this week&rsquo;s goals and today&rsquo;s goals; Practice
            and Jobs are there when you switch them on.
          </p>
        </div>
      </section>

      <section
        className={cn(SECTION, 'mt-14 phone:mt-10')}
        aria-labelledby="how-h"
      >
        <h2 id="how-h" className={cn('m-0 mb-4', EYEBROW)}>
          How it works
        </h2>
        <ol className="m-0 grid list-none grid-cols-3 gap-5 p-0 phone:grid-cols-1">
          <Step
            n={1}
            title="Set a Target"
            text="The one thing these weeks are for, with a date if it has one."
          >
            <p className={cn('m-0', EYEBROW)}>Target</p>
            <p className="m-0 mt-1 font-display text-[22px] leading-tight">
              Land a backend engineer role
            </p>
            <p className="m-0 mt-1 text-meta">8 weeks left</p>
          </Step>
          <Step
            n={2}
            title="Choose this week’s goals"
            text="Seven at most: a problem, a roadmap item or your own words."
          >
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {[
                ['Solve five array problems', true],
                ['System design: caching', false],
                ['Mock interview with Rumi', false],
              ].map(([title, done]) => (
                <li key={String(title)} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border-2',
                      done
                        ? 'border-route-deep bg-route-deep text-on-brand'
                        : 'border-border',
                    )}
                  >
                    {done && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className={done ? 'text-ink-2 line-through' : ''}>
                    {title}
                    {done && <span className="sr-only"> (done)</span>}
                  </span>
                </li>
              ))}
            </ul>
            <p className="m-0 mt-3 text-meta">1 of 3 goals done this week</p>
          </Step>
          <Step
            n={3}
            title="Show up daily, one tap"
            text="Start a goal, and Done when it is. The day trail moves on."
          >
            <p className={cn('m-0', EYEBROW)}>The Daily Express</p>
            <p className="m-0 mt-1 font-semibold">
              Next stop: 16:00 · Two Pointers
            </p>
            <p className="m-0 mt-3 flex gap-2" aria-hidden="true">
              <span className="rounded-md bg-primary px-3 py-1.5 font-semibold text-on-brand">
                Start
              </span>
              <span className="rounded-md border border-border px-3 py-1.5 font-semibold">
                Done
              </span>
            </p>
          </Step>
        </ol>
      </section>

      <section
        className={cn(SECTION, 'mt-14 phone:mt-10')}
        aria-labelledby="keep-h"
      >
        <h2 id="keep-h" className={cn('m-0 mb-4', EYEBROW)}>
          What keeps you going
        </h2>
        <div className="grid grid-cols-2 gap-5 phone:grid-cols-1">
          <Feature
            title="One streak, one plain rule"
            text="A day counts with 25 minutes recorded, or one goal, problem or lesson done, on all seven days. When a day does not count, a saved point can bridge it the next day, once that day counts."
          >
            <p className="m-0 flex items-center gap-1.5" aria-hidden="true">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span
                  key={i}
                  className={cn(
                    'grid size-8 place-items-center rounded-full border-2 text-[12px] font-bold',
                    i < 5
                      ? 'border-route-deep bg-route-deep text-on-brand'
                      : 'border-border text-meta',
                  )}
                >
                  {d}
                </span>
              ))}
            </p>
            <p className="m-0 mt-2 text-meta">Day 5 · today counts</p>
          </Feature>
          <Feature
            title="Rumi does the work, and you can undo it"
            text="Ask in your own words, in English or Hinglish. Every change Rumi makes leaves a receipt with Undo."
          >
            <p className="m-0 ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-primary-soft px-3 py-2">
              Move my mock interview to Friday
            </p>
            <p className="m-0 mt-2 flex w-fit items-center gap-2 rounded-lg border border-border px-3 py-2">
              Moved to Friday
              <span className="inline-flex items-center gap-1 font-semibold text-primary">
                <Undo2 size={14} aria-hidden="true" /> Undo
              </span>
            </p>
          </Feature>
          <Feature
            title="Practice, when you want it"
            text="DSA by pattern in three phases, lessons beside the problems, and a revision ladder at +3, +7 and +14 days that you mark yourself."
          />
          <Feature
            title="Jobs, when you are searching"
            text="Applications and their rounds in two lists, your move and waiting on them, with the next step on Home the day it is due."
          />
        </div>
      </section>

      <section
        className={cn(SECTION, 'mt-14 phone:mt-10')}
        aria-labelledby="sprint-h"
      >
        <div className={PANEL}>
          <div>
            <h2 id="sprint-h" className={cn('m-0', CARD_TITLE)}>
              Start fresh, and keep the stretch as a sprint
            </h2>
            <p className="m-0 mt-1 max-w-[70ch] text-row-2 text-ink-2">
              Set a length of 7, 14 or 30 days, or none. When you start fresh,
              keep the stretch as a sprint, with its report and its data. The
              Target, the goals, job applications and everything recorded start
              again; your routines and settings stay, and your roadmaps keep
              their items, back at zero.
            </p>
          </div>
          <div className={INNER}>
            <SprintBubbles bubbles={SAMPLE_BUBBLES} />
          </div>
        </div>
      </section>

      <section
        className={cn(SECTION, 'mt-14 phone:mt-10')}
        aria-labelledby="privacy-h"
      >
        <div className="rounded-xl border-2 border-outline bg-surface p-6 [box-shadow:var(--shadow-poster-sm)] phone:p-5">
          <h2 id="privacy-h" className={cn('m-0', CARD_TITLE)}>
            Your data stays yours
          </h2>
          <p className="m-0 mt-1 max-w-[70ch] text-row-2 text-ink-2">
            Export everything as one file whenever you like, or start fresh.
            Google Calendar sync writes only to a calendar of its own and never
            touches your others.
          </p>
          <Link
            href="/privacy"
            prefetch={false}
            className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline underline-offset-4"
          >
            Read the privacy notice <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer
        className={cn(
          SECTION,
          'mt-14 flex flex-wrap items-center justify-between gap-3 text-row-2 text-meta',
        )}
      >
        <span>usesilsila.me · Keep the chain going.</span>
        <Link
          href="/privacy"
          prefetch={false}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Privacy
        </Link>
      </footer>

      {/* The Garden Planner's sticky bar: the one way in, and who it is for. */}
      <aside
        aria-label="Private beta"
        className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-outline bg-surface/95 backdrop-blur-sm"
      >
        <div
          className={cn(
            SECTION,
            'flex items-center justify-between gap-3 py-3',
          )}
        >
          <p className="m-0 text-row-2 text-ink-2">
            <b className="text-ink">Private beta</b> · not open to new accounts
            yet
          </p>
          <Link
            href="/login"
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill bg-primary px-5 font-semibold whitespace-nowrap text-on-brand hover:-translate-y-0.5"
          >
            Sign in <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
