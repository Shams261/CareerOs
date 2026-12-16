'use client';
import { DoneAt } from './adjust-time';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PAGE_TITLE_LONG } from '@/components/bar-title';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  executionAction,
  stopUnlinkedAction,
} from '@/features/schedule/actions';
import { audioRunning, playChime, unlockAudio } from '@/lib/sound';
import { useSecondTick } from '@/lib/clock-tick';
import { playAmbient, stopAmbient } from '@/lib/ambient';
import { useWakeLock, useWakeLockSupported } from '@/lib/wake-lock';
import {
  focusLabel,
  focusWindow,
  INTENTION_MAX,
  intentionOf,
  LEARNED_MAX,
  minutesLeft,
  pausedLeft,
  ringFraction,
  SOUND_NAMES,
  SOUNDS,
  targetMinutes,
  type Sound,
} from './focus-domain';
import { clock, Ring } from './ring';
import { closeFocusPip, openFocusPip, pipSupported, usePipOpen } from './pip';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { CHECK, EYEBROW, ui } from '@/components/ui/classes';

/** The session's card: the ring and its controls centred, white, the app's card radius (UX-10). */
const CARD =
  'look:grid look:justify-items-center look:gap-4 look:rounded-lg look:border look:border-border look:bg-surface look:px-[30px] look:py-7 look:text-center look:[box-shadow:var(--shadow-sm)] look:[&>*]:max-w-full look:phone:rounded-lg look:phone:px-4 look:phone:py-[22px]';
/** Begin's and Finish's fields, left-aligned in the card. */
const FORM =
  'look:grid look:w-full look:max-w-[460px] look:gap-3.5 look:text-left';
const FIELD =
  'look:grid look:gap-1.5 look:text-[14px] look:font-semibold look:text-ink-2 look:[&_input]:font-normal';
/** A small line under the ring; Esc means nothing on a touch screen. */
const HINT =
  'look:m-0 look:text-[13px] look:text-meta look:pointer-coarse:hidden';
/** No sound or a sound, as one pill; the chosen one teal. */
const SOUND =
  'look:m-0 look:inline-flex look:flex-wrap look:justify-center look:justify-self-center look:rounded-[999px] look:border look:border-border look:bg-surface look:p-[3px] look:[&_label]:relative look:[&_label]:inline-flex look:[&_label]:min-h-11 look:[&_label]:cursor-pointer look:[&_label]:items-center look:[&_label]:rounded-[999px] look:[&_label]:px-4 look:[&_label]:py-0 look:[&_label]:text-[14px] look:[&_label]:font-semibold look:[&_label]:text-meta look:[&_label[data-on]]:bg-primary look:[&_label[data-on]]:text-on-brand look:[&_input]:absolute look:[&_input]:inset-0 look:[&_input]:size-full look:[&_input]:cursor-pointer look:[&_input]:opacity-0 look:[&_label:has(input:focus-visible)]:[outline:2px_solid_var(--primary)] look:[&_label:has(input:focus-visible)]:[outline-offset:2px]';

/** The card's buttons side by side in the middle, tall and wide; on a phone they share the row. */
const FOCUS_ACTIONS =
  'look:flex look:justify-center look:gap-2.5 look:[&_[data-ui~=button]]:min-h-12 look:[&_[data-ui~=button]]:min-w-[132px] look:phone:[&_[data-ui~=button]]:min-w-0 look:phone:[&_[data-ui~=button]]:flex-1';

export type FocusBlock = {
  id: string;
  title: string;
  category: string;
  plannedStart: string;
  plannedEnd: string;
  /** "09:00–10:00" in the owner's zone. */
  window: string;
  /** Sessions start only on the block's own day. */
  canStart: boolean;
  /** A short target in minutes ("Start 20 min" from a study nudge), else the planned end. */
  minutes?: number | null;
  /** Time recorded on the block before this session, in ms (WI-068). */
  doneBefore?: number;
  /** An interview's goal: it ends when it ends, so Done is never held (WI-182). */
  interview?: boolean;
};
export type FocusSession = {
  id: string;
  startedAt: string;
  notes: string | null;
  /** "since 09:02" in the owner's zone. */
  since: string;
};

/**
 * A one-second clock that only ticks while the page is visible. It starts at the server's
 * render time so the first client render matches the server HTML, then follows the clock.
 */
function useNow(renderedAt: string) {
  // On the shared whole second (WI-073), so the ring and the pop-out never read apart.
  return useSecondTick(renderedAt);
}

/**
 * A Focus preference kept in a cookie with no personal content, read on the client only (the
 * server renders the fallback): the chime (WI-027) and the ambient sound (WI-035).
 */
function cookieChoice<T extends string>(
  name: string,
  values: readonly T[],
  fallback: T,
) {
  const listeners = new Set<() => void>();
  const read = (): T => {
    if (typeof document === 'undefined') return fallback;
    const value = document.cookie
      .split('; ')
      .find((c) => c.startsWith(`${name}=`))
      ?.slice(name.length + 1);
    return values.includes(value as T) ? (value as T) : fallback;
  };
  return {
    set(value: T) {
      document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
      for (const fn of listeners) fn();
    },
    useValue() {
      return useSyncExternalStore(
        (fn) => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        read,
        () => fallback,
      );
    },
  };
}
const chimeChoice = cookieChoice('silsila-focus-chime', ['on', 'off'], 'off');
const soundChoice = cookieChoice<'off' | Sound>(
  'silsila-focus-sound',
  ['off', ...SOUNDS],
  'off',
);

/** The sounds that played in this session, kept for the tab so a reload does not lose them. */
function playedSounds(sessionId: string) {
  const key = `silsila-sounds:${sessionId}`;
  const read = () => {
    try {
      return sessionStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  };
  return {
    read,
    add(sound: Sound) {
      const list = new Set(read().split(' ').filter(Boolean)).add(sound);
      try {
        sessionStorage.setItem(key, [...list].join(' '));
      } catch {
        // Private mode: the sound still plays; it just is not written to the notes.
      }
    },
  };
}

/**
 * Plays the chosen ambient sound while `active`. When audio is still locked (a reload), it
 * waits for the owner's next tap or key instead of starting a context without a gesture.
 */
function useAmbient(sound: 'off' | Sound, active: boolean, sessionId: string) {
  useEffect(() => {
    if (sound === 'off' || !active) return;
    const played = playedSounds(sessionId);
    const go = () => {
      unlockAudio();
      playAmbient(sound);
      played.add(sound);
    };
    if (audioRunning()) {
      go();
      return stopAmbient;
    }
    const once = () => {
      document.removeEventListener('pointerdown', once);
      document.removeEventListener('keydown', once);
      go();
    };
    document.addEventListener('pointerdown', once);
    document.addEventListener('keydown', once);
    return () => {
      document.removeEventListener('pointerdown', once);
      document.removeEventListener('keydown', once);
      stopAmbient();
    };
  }, [sound, active, sessionId]);
}

/** Off / Rain / Brown noise, saved on choice like the theme switch. */
function SoundSwitch({
  value,
  onChoose,
}: {
  value: 'off' | Sound;
  onChoose: (value: 'off' | Sound) => void;
}) {
  return (
    <fieldset className={SOUND}>
      <legend className="sr-only">Sound</legend>
      {(['off', ...SOUNDS] as const).map((option) => (
        <label key={option} data-on={value === option || undefined}>
          <input
            type="radio"
            name="focus-sound"
            value={option}
            checked={value === option}
            onChange={() => onChoose(option)}
          />
          {option === 'off' ? 'No sound' : SOUND_NAMES[option]}
        </label>
      ))}
    </fieldset>
  );
}

const noop = () => () => undefined;

/**
 * The Focus session (WI-027): an intention before Begin, then a ring that drains toward the
 * block's planned end, an optional pop-out window and screen wake lock where the browser has
 * them, a chime the owner can switch on, and "What did you learn?" before Complete. Only the
 * existing start, stop and complete actions write.
 */
export function FocusView({
  title,
  block,
  session,
  renderedAt,
  after = '/today',
  target = null,
}: {
  title: string;
  block: FocusBlock | null;
  session: FocusSession | null;
  /** The server's clock when the page rendered (ISO). */
  renderedAt: string;
  /** Where Complete goes (WI-149): the problem or lesson the block was for, else Home. */
  after?: string;
  /**
   * What the goal is for (WI-155, PM-4): its own page ("Open the problem") and, for a
   * problem, where it is solved ("Open on LeetCode"), so the work is one press from the timer.
   */
  target?: {
    page: { href: string; label: string };
    out: { href: string; label: string } | null;
  } | null;
}) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.key !== 'Escape' ||
        document.documentElement.hasAttribute('data-panel-open') ||
        (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      )
        return;
      router.push('/today');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [router]);
  return (
    <div
      className="look:mx-auto look:max-w-[var(--reading-max)]"
      onPointerDown={unlockAudio}
    >
      <Link {...linkProps()} href="/today" prefetch={false}>
        <ArrowLeft size={14} aria-hidden="true" /> Home
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>
        Focus
        {block?.minutes
          ? ` · ${block.minutes} min`
          : block?.window
            ? ` · ${block.window}`
            : ''}
      </p>
      <h1 className={ui(PAGE_TITLE_LONG, 'mt-0.5 mb-[18px]', target && 'mb-2')}>
        {title}
      </h1>
      {target && (
        <p className="mt-0 mb-[18px] flex flex-wrap items-center gap-x-4 gap-y-1">
          {target.out && (
            <a
              {...linkProps(
                'inline-flex min-h-10 items-center gap-1 text-[14px]',
              )}
              href={target.out.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {target.out.label}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          <Link
            {...linkProps('inline-flex min-h-10 items-center text-[14px]')}
            href={target.page.href}
            prefetch={false}
          >
            {target.page.label}
          </Link>
        </p>
      )}
      {session ? (
        <Running
          block={block}
          session={session}
          title={title}
          renderedAt={renderedAt}
          after={after}
        />
      ) : block ? (
        <Begin block={block} after={after} renderedAt={renderedAt} />
      ) : null}
    </div>
  );
}

/** What the Done-at line needs from a Focus block: its end as the window says it, its length. */
const doneAtProps = (block: FocusBlock) => {
  const minutes = Math.max(
    1,
    Math.round(
      (+new Date(block.plannedEnd) - +new Date(block.plannedStart)) / 60_000,
    ),
  );
  return {
    blockId: block.id,
    title: block.title,
    broadcast: false,
    // A shorter session's ring ends before the goal's time does: say which one opens Done.
    line:
      block.minutes && block.minutes < minutes
        ? `Done opens when the goal’s whole ${minutes} min are worked. Stopping sooner? Adjust its time.`
        : 'Done opens when this goal’s timer ends.',
    minutes,
  };
};

function Begin({
  block,
  after,
  renderedAt,
}: {
  block: FocusBlock;
  after: string;
  renderedAt: string;
}) {
  const router = useRouter();
  const pressed = useRef('');
  // Done once the goal's time is over (WI-182); till then, when it opens and Adjust time.
  // Started, it is done once its whole length is worked; never started, once its time is over.
  const length = +new Date(block.plannedEnd) - +new Date(block.plannedStart);
  const over = useNow(renderedAt) >= +new Date(block.plannedEnd);
  const open =
    block.interview ||
    ((block.doneBefore ?? 0) > 0 ? block.doneBefore! >= length : over);
  if (!block.canStart)
    return (
      <section className={CARD} data-ui="focus-card">
        <p>
          Focus starts a session, and sessions start on the goal&apos;s own day
          while it is still planned.
        </p>
        <Link
          {...buttonProps({ variant: 'secondary' })}
          href="/today"
          prefetch={false}
        >
          Back to Home
        </Link>
      </section>
    );
  // A paused block (WI-068) resumes where it stopped: the time left, then Resume.
  const done = block.doneBefore ?? 0;
  if (done > 0) {
    const left = pausedLeft(
      new Date(block.plannedStart),
      new Date(block.plannedEnd),
      done,
    );
    const total = +new Date(block.plannedEnd) - +new Date(block.plannedStart);
    return (
      <section
        className={CARD}
        data-ui="focus-card"
        aria-label="Paused focus session"
      >
        <Ring fraction={total > 0 ? 1 - left / total : null}>
          <strong>{clock(left)}</strong>
          <span>Paused · left of {Math.round(total / 60_000)} min</span>
        </Ring>
        <p className="look:m-0 look:text-ink-2">
          {Math.max(1, Math.round(done / 60_000))} min so far · Resume when you
          are ready.
        </p>
        {/* Resume, or Done as it stands (WI-154): the same two as the running card, and Done
            goes where a finished session goes, to "How did it go?" for a problem. */}
        <ActionForm
          action={executionAction}
          label={`Resume ${block.title}`}
          className={FORM}
          broadcast="blocks"
          onPending={(form) => {
            pressed.current = String(form.get('action') ?? '');
          }}
          onSettled={(result) => {
            if (result.ok && pressed.current === 'complete') router.push(after);
          }}
        >
          <input type="hidden" name="id" value={block.id} />
          <div className={`${FOCUS_ACTIONS} flex-row-reverse`}>
            <Button name="action" value="start">
              Resume<span className="sr-only">: {block.title}</span>
            </Button>
            {open && (
              <Button variant="secondary" name="action" value="complete">
                Done<span className="sr-only">: {block.title}</span>
              </Button>
            )}
          </div>
        </ActionForm>
        {!open && <DoneAt {...doneAtProps(block)} />}
      </section>
    );
  }
  return (
    <section
      className={CARD}
      data-ui="focus-card"
      aria-label="Begin a focus session"
    >
      <ActionForm
        action={executionAction}
        label={`Begin ${block.title}`}
        className={FORM}
      >
        <input type="hidden" name="id" value={block.id} />
        <label className={FIELD}>
          <span>Intention (optional)</span>
          <input
            name="intention"
            maxLength={INTENTION_MAX}
            autoComplete="off"
            placeholder="What would make this session worth it?"
            autoFocus
          />
        </label>
        <div className={FOCUS_ACTIONS}>
          <Button name="action" value="start">
            Begin<span className="sr-only">: {block.title}</span>
          </Button>
        </div>
      </ActionForm>
    </section>
  );
}

function Running({
  block,
  session,
  title,
  renderedAt,
  after,
}: {
  block: FocusBlock | null;
  session: FocusSession;
  title: string;
  renderedAt: string;
  after: string;
}) {
  const router = useRouter();
  const now = useNow(renderedAt);
  // A resumed session continues where the pause left it (WI-068): the ring's window starts
  // before this session by the time already recorded on the block.
  const ring = block?.minutes
    ? {
        start: new Date(session.startedAt),
        target: new Date(+new Date(session.startedAt) + block.minutes * 60_000),
      }
    : block
      ? focusWindow({
          startedAt: new Date(session.startedAt),
          plannedStart: new Date(block.plannedStart),
          plannedEnd: new Date(block.plannedEnd),
          doneBefore: block.doneBefore,
        })
      : null;
  const started = ring?.start ?? new Date(session.startedAt);
  const target = ring?.target ?? null;
  const at = new Date(now);
  const fraction = target ? ringFraction(started, target, at) : null;
  const left = target ? minutesLeft(target, at) : null;
  const total = target ? targetMinutes(started, target) : null;
  const done = target ? +at >= +target : false;
  // Done is offered once the goal's own time is over, as the server takes it (WI-182).
  // (its whole length worked, this session counted: the timer's end).
  const doneOpen =
    block && !block.interview
      ? (block.doneBefore ?? 0) + (+at - +new Date(session.startedAt)) >=
        +new Date(block.plannedEnd) - +new Date(block.plannedStart)
      : true;
  const intention = intentionOf(session.notes);
  const chime = chimeChoice.useValue() === 'on';
  const sound = soundChoice.useValue();
  // The sound fades out when the time is up, unless the owner picks one again after that.
  const [soundAfterTime, setSoundAfterTime] = useState(false);
  useAmbient(sound, !done || soundAfterTime, session.id);
  const wakeSupported = useWakeLockSupported();
  const [awake, setAwake] = useState(true);
  useWakeLock(awake && wakeSupported);
  const canPip = useSyncExternalStore(noop, pipSupported, () => false);
  // The pop-out belongs to the shell (WI-066), so it outlives this page.
  const pipKey = block?.id ?? session.id;
  const pip = usePipOpen(pipKey);
  const [pipFailed, setPipFailed] = useState(false);
  const [showLearned, setShowLearned] = useState(false);
  const learnedOpen = showLearned || done;
  // The chime plays once, when the target passes while Focus is open (not on a later reload).
  const wasDone = useRef(done);
  useEffect(() => {
    if (done && !wasDone.current && chime) {
      const key = `silsila-chimed:${session.id}`;
      let chimed = false;
      try {
        chimed = sessionStorage.getItem(key) === '1';
        sessionStorage.setItem(key, '1');
      } catch {
        // Private mode: the ref above still keeps it to one chime in this view.
      }
      if (!chimed) playChime();
    }
    wasDone.current = done;
  }, [done, chime, session.id]);
  // The ring as words for assistive technology, in five-minute steps so it changes (and is
  // announced) at most every five minutes.
  const announced =
    left !== null && total !== null
      ? focusLabel(left === 0 ? 0 : Math.ceil(left / 5) * 5, total)
      : `${Math.floor((now - +started) / 300_000) * 5} minutes so far`;
  const popOut = async () => {
    const ok = await openFocusPip({
      key: pipKey,
      title,
      startedAt: started.toISOString(),
      target: target ? target.toISOString() : null,
      since: `since ${session.since}`,
    });
    setPipFailed(!ok);
  };
  const submitted = useRef<string | null>(null);
  // Complete fills the ring and shows a check for a moment before Today (WI-071).
  const [finishing, setFinishing] = useState(false);
  const ringBody = (
    <>
      {done && total !== null ? (
        <>
          <strong>{total} min</strong>
          <span>Time is up</span>
        </>
      ) : target ? (
        <>
          <strong suppressHydrationWarning>{clock(+target - now)}</strong>
          <span>left of {total} min</span>
        </>
      ) : (
        <>
          <strong suppressHydrationWarning>{clock(now - +started)}</strong>
          <span>since {session.since}</span>
        </>
      )}
    </>
  );
  return (
    <section className={CARD} data-ui="focus-card" aria-label="Focus session">
      {intention && (
        <p className="look:m-0 look:grid look:gap-0.5 look:text-[18px] look:text-ink look:[overflow-wrap:anywhere]">
          <span className={EYEBROW}>Intention</span>
          {intention}
        </p>
      )}
      <Ring fraction={done || finishing ? 1 : fraction}>
        {finishing ? (
          <>
            <strong
              className="look:text-primary look:motion-safe:animate-[silsila-pop_600ms_var(--motion-easing)_both]"
              aria-hidden="true"
            >
              ✓
            </strong>
            <span>Done</span>
          </>
        ) : (
          ringBody
        )}
      </Ring>
      <p className="sr-only" aria-live="polite" suppressHydrationWarning>
        {announced}
      </p>
      {pipFailed && (
        <p className={HINT} role="status">
          This browser could not open the pop-out window. Focus keeps running
          here.
        </p>
      )}
      <SoundSwitch
        value={sound}
        onChoose={(value) => {
          unlockAudio();
          if (done) setSoundAfterTime(true);
          soundChoice.set(value);
        }}
      />
      <div className="look:flex look:flex-wrap look:items-center look:justify-center look:gap-x-[18px] look:gap-y-2.5 look:text-[14px]">
        {canPip && (
          <Button
            type="button"
            variant="secondary"
            size="small"
            onClick={() => (pip ? closeFocusPip() : void popOut())}
          >
            {pip ? 'Close pop-out' : 'Pop out'}
          </Button>
        )}
        {wakeSupported && (
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              checked={awake}
              onChange={(e) => setAwake(e.target.checked)}
            />
            Keep screen on
          </label>
        )}
        <label className={CHECK} data-ui="check">
          <input
            type="checkbox"
            checked={chime}
            onChange={(e) => {
              unlockAudio();
              chimeChoice.set(e.target.checked ? 'on' : 'off');
            }}
          />
          Chime at the end
        </label>
      </div>
      {block ? (
        <>
          <ActionForm
            action={executionAction}
            label={`Finish ${block.title}`}
            className={FORM}
            broadcast="blocks"
            onPending={(form) => {
              submitted.current = String(form.get('action') ?? '');
              form.set('sound', playedSounds(session.id).read());
              if (submitted.current === 'complete') setFinishing(true);
            }}
            onSettled={(result) => {
              if (!result.ok || !submitted.current) {
                setFinishing(false);
                return;
              }
              // Pause stays here with the ring held (WI-069); Complete goes to Today after
              // the ring has filled (WI-071).
              if (submitted.current === 'stop')
                router.replace(`/focus?block=${block.id}`);
              else
                setTimeout(
                  () => router.push(after),
                  matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 0
                    : 700,
                );
            }}
          >
            <input type="hidden" name="id" value={block.id} />
            {learnedOpen ? (
              <label className={FIELD}>
                <span>What did you learn? (optional)</span>
                <input
                  name="learned"
                  maxLength={LEARNED_MAX}
                  autoComplete="off"
                  autoFocus={done}
                />
              </label>
            ) : (
              <button
                type="button"
                {...buttonProps(
                  { variant: 'link' },
                  'look:justify-self-center',
                )}
                onClick={() => setShowLearned(true)}
              >
                Add what you learned
              </button>
            )}
            {/* Complete comes first so Enter in the learned line completes; CSS shows it last.
              It is there once the goal's time is over (WI-182, the owner's rule of
              2026-12-16): a session just started does not finish a goal. */}
            <div className={`${FOCUS_ACTIONS} flex-row-reverse`}>
              {doneOpen && (
                <Button name="action" value="complete">
                  Done<span className="sr-only">: {block.title}</span>
                </Button>
              )}
              <Button variant="secondary" name="action" value="stop">
                Pause<span className="sr-only">: {block.title}</span>
              </Button>
            </div>
          </ActionForm>
          {!doneOpen && <DoneAt {...doneAtProps(block)} />}
        </>
      ) : (
        <ActionForm
          action={stopUnlinkedAction}
          label="Stop the running session"
          className={FORM}
          onSettled={(result) => {
            if (result.ok) router.push('/today');
          }}
        >
          <input type="hidden" name="id" value={session.id} />
          <div className={FOCUS_ACTIONS}>
            <Button>Stop session</Button>
          </div>
        </ActionForm>
      )}
      <p className={HINT}>Esc returns to Home · the timer keeps running</p>
    </section>
  );
}
