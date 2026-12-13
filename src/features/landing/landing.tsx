import type { CSSProperties, ReactNode } from 'react';
import { Check, Undo2 } from 'lucide-react';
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
import { ExpressView, type ExpressStop } from '@/features/week/express-view';
import { SprintBubbles } from '@/features/sprint/bubbles';
import type { Bubble } from '@/features/sprint/domain';
import Link from 'next/link';

/*
 * The landing page (WI-172; redrawn in WI-173 on the owner's word of 2026-12-13: "as a designer,
 * check it as a user, make it amazing"). What Silsila is, for anyone who opens usesilsila.me
 * signed out:
 * - the name in dotted letters between two posies (after the Garden Planner's header);
 * - the promise, centred;
 * - the product itself as the hero: the Weekly Express, live and whole, with a made-up week
 *   (press a day and the train runs there), as the best pages lead with a working demo;
 * - three steps, then what keeps you going as a bento of tiles, sprints, privacy;
 * - one way in: Sign in at the top right, quiet (the owner's choice of 2026-12-13).
 * Every example is made up; nothing is read from a database. Sign-in stays the owner's alone.
 */

const SECTION = 'mx-auto w-full max-w-[1080px] px-6 phone:px-4';
/** A pale panel holding a white card. */
const PANEL =
  'flex flex-col gap-4 rounded-xl border-2 border-outline bg-surface-2 p-5 [box-shadow:var(--shadow-poster-sm)] phone:p-4';
const INNER =
  'rounded-lg border border-border bg-surface p-4 text-row-2 text-ink [box-shadow:var(--shadow-sm)]';
const STEP_NUMBER =
  'grid size-9 shrink-0 place-items-center rounded-full border-2 border-outline bg-gold font-ui text-[17px] font-bold text-[var(--poster-shade)]';
/** A section's big heading, the display face, centred. */
const SECTION_TITLE =
  'm-0 mt-2 text-center font-display text-[clamp(30px,4vw,44px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance';

/** A made-up kept sprint, drawn as a real one is. */
const SAMPLE_BUBBLES: Bubble[] = [
  { key: 'goals', label: 'Goals done', value: '26 of 36', tone: 'strong' },
  { key: 'days', label: 'Days counted', value: '21 of 30', tone: 'strong' },
  { key: 'streak', label: 'Best streak', value: '12 days', tone: 'gold' },
  { key: 'time', label: 'Time recorded', value: '38 h', tone: 'gold' },
];

/** The maker's own pages, shown in the footer (the owner's links of 2026-12-13). */
const MAKER_LINKS = [
  ['GitHub', 'https://github.com/Shams261'],
  ['LinkedIn', 'https://www.linkedin.com/in/shamstabrez-ca/'],
  ['Portfolio', 'https://shams261-github-io.vercel.app/'],
] as const;

/** A made-up week for the hero: four days counted by Saturday, today. */
const DAYS = [
  ['Mon', 'Monday', 'counted'],
  ['Tue', 'Tuesday', 'counted'],
  ['Wed', 'Wednesday', 'open'],
  ['Thu', 'Thursday', 'counted'],
  ['Fri', 'Friday', 'open'],
  ['Sat', 'Saturday', 'counted'],
  ['Sun', 'Sunday', 'ahead'],
] as const;
const SAMPLE_WEEK: ExpressStop[] = DAYS.map(([short, long, look], i) => ({
  short,
  long,
  look,
  words: `${short}, ${i === 5 ? 'today, ' : ''}${
    look === 'counted'
      ? 'counted'
      : look === 'ahead'
        ? 'ahead'
        : 'did not count'
  }`,
}));

/** An example card: its caption tells a screen reader it is one. */
function Example({ children }: { children: ReactNode }) {
  return (
    <figure className={cn('m-0', INNER)}>
      <figcaption className="sr-only">An example</figcaption>
      {children}
    </figure>
  );
}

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
      <Example>{children}</Example>
    </li>
  );
}

/** A tile of the bento: a title, a line, and an example when it has one. */
function Tile({
  title,
  text,
  className,
  children,
}: {
  title: string;
  text: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn(PANEL, 'justify-between', className)}>
      <div>
        <h3 className="m-0 text-card-title font-semibold tracking-[-0.01em]">
          {title}
        </h3>
        <p className="m-0 mt-1 text-row-2 text-ink-2">{text}</p>
      </div>
      {children && <Example>{children}</Example>}
    </div>
  );
}

function Lettering() {
  const word = (props: { fill: string; opacity?: number }) => (
    <text
      x="248"
      y="112"
      textAnchor="middle"
      fontSize="124"
      fontWeight="600"
      transform="skewX(-10)"
      style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
      {...props}
    >
      Silsila
    </text>
  );
  return (
    <svg
      // Fitted to the leaned word, so the posies sit close to it.
      viewBox="52 0 372 150"
      role="img"
      aria-label="Silsila"
      className="mx-2 block h-auto w-[min(340px,44vw)] phone:mx-0 phone:w-[min(200px,50vw)]"
    >
      <defs>
        <pattern
          id="lt-dots"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1.55" fill="#ffffff" />
        </pattern>
        <linearGradient id="lt-ink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--route)" />
          <stop offset="1" stopColor="var(--primary)" />
        </linearGradient>
        <mask id="lt-mask">{word({ fill: 'url(#lt-dots)' })}</mask>
      </defs>
      {word({ fill: 'var(--route-deep)', opacity: 0.16 })}
      <rect
        x="52"
        width="372"
        height="150"
        fill="url(#lt-ink)"
        mask="url(#lt-mask)"
      />
    </svg>
  );
}

function Posy({ flip = false }: { flip?: boolean }) {
  // [x, y, scale, colour]: a loose bunch, tallest by the name (the svg's right edge).
  const blooms: [number, number, number, string][] = [
    [150, 92, 1.5, '#ff6843'],
    [132, 104, 1.35, '#ffad27'],
    [160, 116, 1.2, '#fffdee'],
    [112, 98, 1.25, '#fffdee'],
    [96, 112, 1.4, '#ff6843'],
    [140, 126, 1.05, '#ffe25e'],
    [78, 104, 1.1, '#ffad27'],
    [120, 128, 1.15, '#ff6843'],
    [60, 118, 1.2, '#fffdee'],
    [44, 108, 0.95, '#ffe25e'],
    [84, 128, 0.9, '#fffdee'],
    [30, 124, 0.85, '#ffad27'],
  ];
  return (
    <svg
      viewBox="0 0 170 130"
      aria-hidden="true"
      className={cn(
        'block h-[124px] w-auto shrink-0 phone:h-[min(62px,16vw)]',
        flip && '-scale-x-100',
      )}
    >
      <use
        href="#xp-pine"
        transform="translate(22 130) scale(1.05)"
        color="var(--x-pine)"
      />
      <use
        href="#xp-pine"
        transform="translate(58 130) scale(.7)"
        color="var(--x-leaf)"
      />
      <use
        href="#xp-pine"
        transform="translate(6 130) scale(.55)"
        color="var(--x-leaf)"
      />
      {blooms.map(([x, y, sc, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g
            className="motion-safe:animate-[express-breeze_2s_ease-in-out_infinite_alternate]"
            style={{ animationDelay: `-${i * 0.4}s` }}
          >
            <use href="#xp-bloom" transform={`scale(${sc})`} color={c} />
          </g>
        </g>
      ))}
    </svg>
  );
}

/** A section's eyebrow and big title, centred. */
function SectionHead({
  id,
  eyebrow,
  title,
}: {
  id: string;
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="mb-8 text-center phone:mb-6">
      <p className={cn('m-0', EYEBROW)}>{eyebrow}</p>
      <h2 id={id} className={SECTION_TITLE}>
        {title}
      </h2>
    </div>
  );
}

export function Landing() {
  return (
    <div data-ui="landing" className="w-full bg-canvas text-ink">
      {/* The name between two posies, quiet on the page (the Garden Planner's header). */}
      <header
        style={
          {
            '--x-pine': '#116761',
            '--x-leaf': '#339970',
            '--x-fir': '#064956',
          } as CSSProperties
        }
        className="relative flex items-end justify-center overflow-hidden px-6 pt-10 pb-2 max-[900px]:pt-16 phone:px-2"
      >
        <Posy />
        <Lettering />
        <Posy flip />
        {/* The one Sign in (WI-173, the owner's choice after my review of 2026-12-13): top right,
            where a returning owner looks for it, quiet, since the visitor cannot use it yet. */}
        <Link
          href="/login"
          prefetch={false}
          className="absolute top-4 right-6 inline-flex min-h-11 items-center rounded-pill border border-border bg-surface/80 px-4 text-row-2 font-semibold text-ink hover:border-outline phone:top-3 phone:right-3"
        >
          Sign in
        </Link>
      </header>

      <section
        className={cn(SECTION, 'mt-6 text-center phone:mt-4')}
        aria-labelledby="landing-title"
      >
        <h1
          id="landing-title"
          className="m-0 font-display text-[clamp(40px,6vw,72px)] leading-[1.02] font-bold tracking-[-0.025em] text-balance"
        >
          <span className="text-primary">Plan once.</span>{' '}
          <span className="text-route-deep">Show up daily.</span>
        </h1>
        {/* Who it is for, now: under the promise, so a visitor knows before scrolling. */}
        <p className="m-0 mt-4 inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface px-3 py-1 text-small text-ink-2">
          <b className="text-ink">Early access</b> · Opening to more people soon
        </p>
        <p className="mx-auto mt-4 mb-0 max-w-[58ch] text-body text-ink-2">
          Silsila turns the routines you set once into a plan for each day,
          records what you actually did, and keeps one honest streak. A Target,
          this week&rsquo;s goals and today&rsquo;s goals; Practice and Jobs are
          there when you switch them on.
        </p>
      </section>

      {/* The product itself, live (WI-173): the week as a train, a made-up one. */}
      <section
        className={cn(SECTION, 'mt-10 phone:mt-8')}
        aria-label="Try the week"
      >
        <p className="m-0 mb-3 text-center text-row-2 text-ink-2">
          Your week as a train. <b className="text-ink">Press a day</b> and it
          runs there.
        </p>
        <ExpressView
          stops={SAMPLE_WEEK}
          at={5}
          today={5}
          counted={4}
          done={4}
          total={6}
          dates="An example week"
          zone={null}
          time="day"
          goalsHref="#how-h"
          defs={<ExpressDefs />}
          back={<ExpressBack />}
          station={<ExpressStation done={4} total={6} />}
          train={<ExpressTrain />}
          front={<ExpressFront />}
        />
      </section>

      <section
        className={cn(SECTION, 'mt-20 phone:mt-14')}
        aria-labelledby="how-h"
      >
        <SectionHead
          id="how-h"
          eyebrow="How it works"
          title="Three steps, then just show up"
        />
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
            text="Start a goal, and Done when it is. The Daily Express moves on."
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
        className={cn(SECTION, 'mt-20 phone:mt-14')}
        aria-labelledby="keep-h"
      >
        <SectionHead
          id="keep-h"
          eyebrow="What keeps you going"
          title="Honest numbers, a helper who undoes"
        />
        {/* A bento: Rumi is the large tile; the rest share the grid. */}
        <div className="grid grid-cols-3 gap-5 phone:grid-cols-1">
          <Tile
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
          </Tile>
          <Tile
            className="col-span-2 phone:col-span-1"
            title="Rumi does the work, and you can undo it"
            text="Ask in your own words, in English or Hinglish. Rumi adds, moves and finishes goals with the same buttons you use, and every change leaves a receipt with Undo."
          >
            <div className="flex flex-col gap-2">
              <p className="m-0 ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-primary-soft px-3 py-2">
                Mock interview ko Friday par daal do
              </p>
              <p className="m-0 w-fit max-w-[85%] rounded-lg rounded-bl-sm border border-border px-3 py-2">
                Moved your mock interview to Friday.
              </p>
              <p className="m-0 flex w-fit items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-row-2">
                Moved to Friday
                <span className="inline-flex items-center gap-1 font-semibold text-primary">
                  <Undo2 size={14} aria-hidden="true" /> Undo
                </span>
              </p>
            </div>
          </Tile>
          <Tile
            title="Practice, when you want it"
            text="DSA by pattern in three phases, lessons beside the problems, and a revision ladder at +3, +7 and +14 days that you mark yourself."
          >
            <p className="m-0 font-semibold">Two Sum · revision</p>
            <ol className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
              {[
                ['+3 days', true],
                ['+7 days', false],
                ['+14 days', false],
              ].map(([step, done]) => (
                <li
                  key={String(step)}
                  className={cn(
                    'rounded-pill border px-2.5 py-1 text-[12.5px] font-semibold',
                    done
                      ? 'border-route-deep bg-success-soft text-success-text'
                      : 'border-border text-meta',
                  )}
                >
                  {done && (
                    <Check
                      size={12}
                      strokeWidth={3}
                      aria-hidden="true"
                      className="mr-1 inline"
                    />
                  )}
                  {step}
                  {done && <span className="sr-only"> (done)</span>}
                </li>
              ))}
            </ol>
          </Tile>
          <Tile
            title="Jobs, when you are searching"
            text="Applications and their rounds in two lists, your move and waiting on them, with the next step on Home the day it is due."
          >
            <p className={cn('m-0', EYEBROW)}>Your move</p>
            <p className="m-0 mt-1">Follow up · Acme Payments</p>
            <p className={cn('m-0 mt-3', EYEBROW)}>Waiting on them</p>
            <p className="m-0 mt-1 text-ink-2">Recruiter screen · Globex</p>
          </Tile>
          <Tile
            title="Your data stays yours"
            text="Export everything as one file whenever you like, or start fresh. Google Calendar sync writes only to a calendar of its own and never touches your others."
          >
            <Link
              href="/privacy"
              prefetch={false}
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
            >
              Read the privacy notice
            </Link>
          </Tile>
        </div>
      </section>

      <section
        className={cn(SECTION, 'mt-20 phone:mt-14')}
        aria-labelledby="sprint-h"
      >
        <SectionHead
          id="sprint-h"
          eyebrow="Sprints"
          title="Start fresh, and keep the stretch"
        />
        <div className={PANEL}>
          <p className="m-0 mx-auto max-w-[70ch] text-center text-row-2 text-ink-2">
            Set a length of 7, 14 or 30 days, or none. When you start fresh,
            keep the stretch as a sprint, with its report and its data. The
            Target, the goals, job applications and everything recorded start
            again; your routines and settings stay, and your roadmaps keep their
            items, back at zero.
          </p>
          <Example>
            <SprintBubbles bubbles={SAMPLE_BUBBLES} />
          </Example>
        </div>
      </section>

      {/* From day to night (WI-173, the owner's review: "the footer is not right"): the page
          opens on the valley by day and ends on it at night, the week done, the train at the
          GOALS station with every window lit, and the name and what it means in the sky. */}
      <footer
        style={expressStyle('night')}
        className="relative mt-20 border-t-2 border-outline bg-[var(--x-sky)] text-[var(--x-title)] phone:mt-14"
      >
        {/* The words sit in the night sky over the picture; on a phone, above it. */}
        <div
          className={cn(
            SECTION,
            // A soft night shadow keeps the words clear over the snowy peaks.
            'absolute inset-x-0 top-0 z-10 pt-9 min-[701px]:[text-shadow:0_1px_2px_var(--x-sky),0_0_18px_var(--x-sky),0_0_32px_var(--x-sky)] phone:static phone:pt-9',
          )}
        >
          <p className="m-0 font-display text-[clamp(36px,5vw,52px)] leading-none font-bold tracking-[-0.02em]">
            Silsila
          </p>
          {/* The name's meaning as a dictionary entry (the owner's choice of 2026-12-13). */}
          <p className="m-0 mt-3 text-row text-[var(--x-sub)]">
            <span className="italic">/sil·si·la/</span> · Noun
          </p>
          <p className="m-0 mt-1 text-row text-[var(--x-title)]">
            A chain; one link after another, unbroken.
          </p>
          <p className="m-0 mt-4 font-display text-[clamp(22px,2.6vw,28px)] text-[var(--x-title)]">
            Keep the chain going.
          </p>
        </div>
        <svg
          viewBox="0 30 1200 470"
          // Whole on a wide screen, the moon and the stars in; a phone keeps the right of it.
          preserveAspectRatio="xMaxYMax slice"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="block aspect-[1200/470] h-auto w-full phone:aspect-[760/470]"
        >
          <defs>
            <linearGradient id="ft-sky" x2="0" y2="1">
              <stop stopColor="var(--x-sky)" />
              <stop offset="1" stopColor="var(--x-horizon)" />
            </linearGradient>
          </defs>
          <ExpressBack sky="url(#ft-sky)" />
          <g transform="translate(1090 353)">
            <ExpressStation done={6} total={6} />
          </g>
          <g transform="translate(940 353)">
            <ExpressTrain />
          </g>
          <ExpressFront />
        </svg>
        <div className="border-t-2 border-outline bg-[var(--x-fir)]">
          <div
            className={cn(
              SECTION,
              'flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 text-row-2 text-[var(--x-sub)]',
            )}
          >
            <span>Plan once. Show up daily. · usesilsila.me</span>
            {/* The maker's credit and links (the owner's ask of 2026-12-13). */}
            <nav
              aria-label="Made by"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 phone:gap-x-3"
            >
              <span>
                Made with{' '}
                <span role="img" aria-label="love">
                  ❤️
                </span>
              </span>
              {MAKER_LINKS.map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-[var(--x-title)] underline underline-offset-4"
                >
                  {label}
                </a>
              ))}
              <Link
                href="/privacy"
                prefetch={false}
                className="inline-flex min-h-11 items-center text-[var(--x-title)] underline underline-offset-4"
              >
                Privacy
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
