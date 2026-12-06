'use client';
import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MAX_INPUT, parseInput, trace, TRACES, type TraceKind } from './trace';
import {
  ACTIONS,
  CARD_FLAT,
  FORM_MESSAGE,
  MUTED,
  ui,
} from '@/components/ui/classes';

const PLAY_MS = 1400;
// One number of the input: its value, its index, and the pointers standing on it.
const CELL =
  'grid min-w-10 justify-items-center gap-0.5 rounded-[8px] border px-1 pt-1.5 pb-1';
// The facts and the stack under the cells read as one quiet line each.
const FACTS = 'text-[14px] text-ink-2 tabular-nums';
const query = '(prefers-reduced-motion: reduce)';
function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', notify);
      return () => m.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
}

/**
 * Watch It Run (WI-030) as a closed band on the problem page (WI-141): one line naming the
 * pattern, opened by the owner when they want it, so it no longer takes the room of the
 * attempt form. Nothing is saved.
 */
export function WatchItRun({ kind }: { kind: TraceKind }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const meta = TRACES[kind];
  return (
    <section className={CARD_FLAT} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="m-0 text-[17px]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left font-[inherit] text-ink"
        >
          <span className="min-w-0 flex-1">Watch it run · {meta.title}</span>
          <span className="text-[14px] font-normal text-meta phone:hidden">
            A sample of the pattern
          </span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={cn(
              'flex-none text-meta motion-safe:transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      </h2>
      {open && (
        <div id={id} className="mt-3">
          <Trace kind={kind} />
        </div>
      )}
    </section>
  );
}

/**
 * The trace itself (WI-030): the pattern traced by Silsila's own code on a small input. Step
 * and Back move one step; Play advances on its own and is not offered under reduced motion.
 * The arrow keys step while the trace has focus.
 */
function Trace({ kind }: { kind: TraceKind }) {
  const meta = TRACES[kind];
  const reduced = useReducedMotion();
  const [input, setInput] = useState(meta.sample);
  const [target, setTarget] = useState(meta.target ?? 0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [draft, setDraft] = useState(meta.sample.join(', '));
  const [draftTarget, setDraftTarget] = useState(String(meta.target ?? ''));
  const [error, setError] = useState('');
  const run = useMemo(() => trace(kind, input, target), [kind, input, target]);
  const step = run.steps[Math.min(at, run.steps.length - 1)];
  const end = run.steps.length - 1;
  const last = at >= end;
  const live = playing && !reduced && !last;

  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => setAt((n) => Math.min(n + 1, end)), PLAY_MS);
    return () => clearTimeout(timer);
  }, [live, at, end]);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInput(draft, kind);
    if (parsed.error) return setError(parsed.error);
    let t = target;
    if (kind === 'binary-search') {
      t = Number(draftTarget);
      if (!Number.isInteger(t) || t < -99 || t > 99)
        return setError('The target is a whole number from -99 to 99.');
    }
    setError('');
    setInput(parsed.values!);
    setTarget(t);
    setAt(0);
    setPlaying(false);
  };

  return (
    <div className="grid gap-3 [&_p]:m-0">
      <p className={MUTED}>
        Not this problem: {meta.question}
        {kind === 'binary-search' ? ` Target ${target}.` : ''}
      </p>
      <div
        className="grid gap-2.5 rounded-md border border-border bg-surface-2 p-3.5 focus-visible:[outline:2px_solid_var(--focus)] focus-visible:outline-offset-2"
        tabIndex={0}
        role="group"
        aria-label={`Trace, step ${at + 1} of ${run.steps.length}. Left and right arrows move.`}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          setPlaying(false);
          setAt((n) =>
            e.key === 'ArrowRight' ? Math.min(n + 1, end) : Math.max(n - 1, 0),
          );
        }}
      >
        <ol
          className="m-0 flex list-none flex-wrap gap-1.5 p-0"
          aria-hidden="true"
        >
          {run.input.map((v, i) => {
            const inRange =
              step.range && i >= step.range[0] && i <= step.range[1];
            const marks = Object.entries(step.marks)
              .filter(([, p]) => p === i)
              .map(([m]) => m);
            const onStack = step.stack?.includes(i);
            return (
              <li
                key={i}
                className={cn(
                  CELL,
                  // In the window: tinted. On the stack: a dashed teal edge. A pointer on
                  // it: a bar under the cell. The colours ease unless motion is reduced.
                  inRange ? 'bg-primary-soft' : 'bg-surface',
                  inRange || onStack ? 'border-primary' : 'border-border',
                  onStack && 'border-dashed',
                  marks.length > 0 &&
                    '[box-shadow:inset_0_-3px_0_var(--primary)]',
                  !reduced &&
                    '[transition:background-color_200ms_ease,border-color_200ms_ease]',
                )}
              >
                <span className="font-semibold tabular-nums">{v}</span>
                <span className="text-[11px] text-meta">{i}</span>
                <span className="min-h-3.5 text-[11px] font-bold text-primary">
                  {marks.join(' ')}
                </span>
              </li>
            );
          })}
        </ol>
        {step.stack && (
          <p className={FACTS} aria-hidden="true">
            Stack:{' '}
            {step.stack.length
              ? step.stack.map((i) => run.input[i]).join(' ')
              : 'empty'}
          </p>
        )}
        <p className={FACTS}>{step.facts.join(' · ')}</p>
        <p className="min-h-[3em]" aria-live="polite">
          <span className={MUTED}>
            Step {at + 1} of {run.steps.length}.{' '}
          </span>
          {step.narration}
        </p>
      </div>
      <div
        className={ui(ACTIONS, 'm-0 [&_[data-ui~=button]]:gap-1.5')}
        data-ui="actions"
      >
        <Button
          type="button"
          variant="secondary"
          disabled={at === 0}
          onClick={() => {
            setAt((n) => Math.max(n - 1, 0));
            setPlaying(false);
          }}
        >
          <ChevronLeft size={16} aria-hidden="true" /> Back
        </Button>
        <Button
          type="button"
          disabled={last}
          onClick={() => {
            setAt((n) => Math.min(n + 1, end));
            setPlaying(false);
          }}
        >
          Step <ChevronRight size={16} aria-hidden="true" />
        </Button>
        {!reduced && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (last) setAt(0);
              setPlaying(!live);
            }}
          >
            {live ? (
              <>
                <Pause size={16} aria-hidden="true" /> Pause
              </>
            ) : (
              <>
                <Play size={16} aria-hidden="true" />
                {last ? 'Replay' : 'Play'}
              </>
            )}
          </Button>
        )}
      </div>
      <form className="grid max-w-[420px] gap-2" onSubmit={apply} noValidate>
        <label>
          Your numbers (up to {MAX_INPUT})
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            inputMode="numeric"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? 'trace-error' : undefined}
          />
        </label>
        {kind === 'binary-search' && (
          <label>
            Target
            <input
              value={draftTarget}
              onChange={(e) => setDraftTarget(e.target.value)}
              inputMode="numeric"
            />
          </label>
        )}
        <div className={ui(ACTIONS, 'm-0 items-center')} data-ui="actions">
          <Button type="submit" variant="secondary" size="small">
            Trace these
          </Button>
          <Button
            type="button"
            variant="link"
            onClick={() => {
              setDraft(meta.sample.join(', '));
              setDraftTarget(String(meta.target ?? ''));
              setInput(meta.sample);
              setTarget(meta.target ?? 0);
              setAt(0);
              setPlaying(false);
              setError('');
            }}
          >
            Back to the sample
          </Button>
        </div>
        {error && (
          <p
            id="trace-error"
            className={FORM_MESSAGE}
            data-ui="form-message"
            role="alert"
          >
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
