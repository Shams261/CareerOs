'use client';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from 'react';
import { Button } from '@/components/ui/button';
// The device's speech now lives in one place for Listen and Rumi's voice (WI-104).
import { speechSupported, useVoices } from '@/lib/speech';
import {
  DEFAULT_TICKS,
  MODEL_LABEL,
  PROVIDER_LABEL,
  studyInput,
  type StudyItem,
} from '@/features/ai/domain';
import { SentFields } from '@/features/ai/sent-fields';
import { GRILL, GRILL_FACTS } from '@/features/ai/classes';
import { cn } from '@/lib/utils';
import { listenAction } from './actions';
import { sourcePlan, TIER_LABEL, type Passage } from './domain';
import type { ListenScript } from './service';
import { linkProps } from '@/components/ui/button-class';
import { FORM_MESSAGE, MUTED, pillClass, ui } from '@/components/ui/classes';

const noop = () => () => undefined;
// A line of the script: its number in a narrow column, the text and its sources beside it.
const LINE =
  'grid grid-cols-[26px_1fr] gap-x-1.5 gap-y-1 rounded-md py-2 pr-2.5 pl-1.5 leading-[1.5] [counter-increment:line] before:pt-0.5 before:text-right before:text-[13px] before:text-meta before:tabular-nums before:content-[counter(line)]';
// The voice and the speed: as wide as their words, as tall as the buttons beside them.
const PLAYER_SELECT = 'min-h-11 w-auto max-w-full';
const RATES = [
  ['0.9', 'Slower'],
  ['1', 'Normal'],
  ['1.15', 'Faster'],
] as const;

/** "Nov 2, 6:30 PM" on every device (WI-145; 12-hour since WI-178): month-day and clock. */
const FETCHED = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h12',
});
const fetchedLabel = (iso: string) => FETCHED.format(new Date(iso));

/**
 * Listen (WI-037). First what will be sent and which sources will be fetched; then the
 * checked script, read aloud by the device's own voice line by line, each line with the
 * passages that support it, and the passages themselves with their link and fetch time.
 */
export function Listen({
  item,
  budget,
}: {
  item: StudyItem & { id: string };
  budget: string;
}) {
  const plan = useMemo(() => sourcePlan(item.references), [item.references]);
  const payload = useMemo(() => studyInput(item, DEFAULT_TICKS(item)), [item]);
  const [script, setScript] = useState<ListenScript | null>(null);
  const [error, setError] = useState('');
  const [spent, setSpent] = useState(budget);
  const [pending, start] = useTransition();
  const canSpeak = useSyncExternalStore(noop, speechSupported, () => false);
  const voices = useVoices();
  const [voice, setVoice] = useState('');
  const [rate, setRate] = useState('1');
  const [at, setAt] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // Bumped on every stop, so a line that ends after Stop does not start the next one.
  const run = useRef(0);

  const send = () =>
    start(async () => {
      setError('');
      const r = await listenAction(item.id);
      if (r.budget) setSpent(r.budget);
      if (r.ok) setScript(r.script);
      else setError(r.message);
    });
  useEffect(() => {
    if (script) heading.current?.focus();
  }, [script]);

  // The spoken script: the item's title, the checked lines, and a closing line.
  const spoken = useMemo(
    () =>
      script
        ? [
            `${item.title}.`,
            ...script.lines.map((l) => l.text),
            'That is the script. Its sources are on screen.',
          ]
        : [],
    [script, item.title],
  );
  const stop = useCallback(() => {
    run.current++;
    if (speechSupported()) speechSynthesis.cancel();
    setAt(null);
    setPaused(false);
  }, []);
  useEffect(() => stop, [stop]);
  const speakFrom = (index: number) => {
    if (!speechSupported()) return;
    const id = ++run.current;
    speechSynthesis.cancel();
    setPaused(false);
    const say = (i: number) => {
      if (id !== run.current) return;
      if (i >= spoken.length) {
        setAt(null);
        return;
      }
      setAt(i);
      const u = new SpeechSynthesisUtterance(spoken[i]);
      const v = voices.find((x) => x.voiceURI === voice) ?? voices[0];
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'en-US';
      u.rate = Number(rate);
      u.onend = () => say(i + 1);
      u.onerror = () => {
        if (id === run.current) setAt(null);
      };
      speechSynthesis.speak(u);
    };
    say(index);
  };
  const byId = useMemo(
    () => new Map((script?.passages ?? []).map((p) => [p.id, p])),
    [script],
  );

  if (!script)
    return (
      <div className={GRILL}>
        <section aria-labelledby="listen-sent">
          <h3 id="listen-sent">What will be sent</h3>
          <SentFields payload={payload} />
          <p className={ui(MUTED, 'm-0 text-[13px]')}>
            With passages from these sources, fetched when you press Listen.
          </p>
          <ul className="mx-0 my-2.5 grid list-none gap-2 p-0 text-[14px]">
            {plan.fetch.map((s) => (
              <li key={s.url}>
                <span
                  className={pillClass(
                    s.tier === 'official' ? 'success' : null,
                  )}
                >
                  {TIER_LABEL[s.tier]}
                </span>{' '}
                {s.label} <span className={MUTED}>· {s.host}</span>
              </li>
            ))}
            {plan.skipped.map((s) => (
              <li key={`${s.host}:${s.label}`} className={MUTED}>
                {s.label} · not fetched: {s.reason}
              </li>
            ))}
          </ul>
          <p className={GRILL_FACTS}>
            A line is kept only when official docs, or two different sites,
            support it. {MODEL_LABEL} · {PROVIDER_LABEL} · {spent}
          </p>
        </section>
        <Button type="button" onClick={send} disabled={pending}>
          {pending ? 'Fetching and checking…' : 'Fetch sources and write'}
        </Button>
        {error && (
          <p className={FORM_MESSAGE} data-ui="form-message" role="alert">
            {error}
          </p>
        )}
      </div>
    );

  const chip = (p: Passage | undefined) =>
    p ? (
      <a
        key={p.id}
        href={`#listen-${p.id}`}
        className="inline-flex min-h-6 items-center rounded-[999px] border border-border px-[7px] py-0 text-[12px] font-semibold text-primary no-underline"
        title={`${p.label} · ${TIER_LABEL[p.tier]}`}
      >
        {p.id}
      </a>
    ) : null;
  return (
    <div className={GRILL}>
      <h3 ref={heading} tabIndex={-1}>
        Listen · {script.lines.length} checked lines
      </h3>
      {canSpeak ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {at === null ? (
            <Button
              type="button"
              className="min-w-24"
              onClick={() => speakFrom(0)}
            >
              Play
            </Button>
          ) : paused ? (
            <Button
              type="button"
              className="min-w-24"
              onClick={() => {
                speechSynthesis.resume();
                setPaused(false);
              }}
            >
              Resume
            </Button>
          ) : (
            <Button
              type="button"
              className="min-w-24"
              onClick={() => {
                speechSynthesis.pause();
                setPaused(true);
              }}
            >
              Pause
            </Button>
          )}
          {at !== null && (
            <Button
              type="button"
              variant="secondary"
              className="min-w-24"
              onClick={stop}
            >
              Stop
            </Button>
          )}
          {voices.length > 1 && (
            <label className="m-0 inline-flex">
              <span className="sr-only">Voice</span>
              <select
                className={PLAYER_SELECT}
                value={voice}
                onChange={(e) => {
                  stop();
                  setVoice(e.target.value);
                }}
              >
                <option value="">Default voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="m-0 inline-flex">
            <span className="sr-only">Speed</span>
            <select
              className={PLAYER_SELECT}
              value={rate}
              onChange={(e) => {
                stop();
                setRate(e.target.value);
              }}
            >
              {RATES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <p className={MUTED}>
          This browser has no voice to read with; the script is below to read.
        </p>
      )}
      <ol className="m-0 grid list-none gap-1 p-0 [counter-reset:line]">
        {script.lines.map((l, i) => (
          <li
            key={i}
            className={cn(LINE, at === i + 1 && 'bg-primary-soft')}
            aria-current={at === i + 1 ? 'true' : undefined}
          >
            <span className="col-start-2">{l.text}</span>{' '}
            <span className="col-start-2 inline-flex flex-wrap gap-1">
              {l.sources.map((id) => chip(byId.get(id)))}
            </span>
          </li>
        ))}
      </ol>
      {script.dropped && (
        <p className={ui(MUTED, 'm-0 text-[13px]')}>{script.dropped}</p>
      )}
      <section aria-labelledby="listen-passages">
        <h4 id="listen-passages">Passages used</h4>
        <ul className="m-0 grid list-none gap-3.5 p-0">
          {script.passages.map((p) => (
            <li key={p.id} id={`listen-${p.id}`}>
              <p className="text-[13px] [overflow-wrap:anywhere]">
                <strong>{p.id}</strong>{' '}
                <span
                  className={pillClass(
                    p.tier === 'official' ? 'success' : null,
                  )}
                >
                  {TIER_LABEL[p.tier]}
                </span>{' '}
                <a
                  {...linkProps()}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {p.label}
                </a>{' '}
                <span className={MUTED}>
                  · {p.host} · fetched {fetchedLabel(p.fetchedAt)}
                </span>
              </p>
              <blockquote className="m-0 border-l-[3px] border-l-border bg-surface-2 px-3 py-2 text-[14px] leading-[1.55] [overflow-wrap:anywhere]">
                {p.text}
              </blockquote>
            </li>
          ))}
        </ul>
        {script.failed.length > 0 && (
          <p className={ui(MUTED, 'm-0 text-[13px]')}>
            Couldn’t read: {script.failed.map((f) => f.label).join(', ')}.
          </p>
        )}
      </section>
    </div>
  );
}
