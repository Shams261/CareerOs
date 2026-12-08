'use client';
import Link from 'next/link';
import { StudyCard } from './study-card';
import type { StudyRequest } from '@/lib/rumi';
import { pageRef, promptsFor } from './page-domain';
import { RumiPose } from './pose';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  answerForAction,
  deleteConversationAction,
  type AskResult,
} from './actions';
import { ASK_EVENT, ASK_KEY, PREFILL_EVENT, PREFILL_KEY } from './events';
import {
  ActionRows,
  KeptRows,
  ProposalCard,
  RequestCard,
  SuggestionCard,
} from './cards';
import type { CardView } from './request-domain';
import {
  MicButton,
  StopReading,
  TalkBar,
  TalkButton,
  useCanDictate,
  useCanSpeak,
  useComposerVoice,
  useReplyVoice,
  useTalk,
  useVoiceState,
  type VoiceState,
} from './voice';
import { TALK_RESUME_KEY, voiceMeta, type VoiceMeta } from './voice-domain';
import type { WriteAction } from './write-domain';
import { WRITE_WORDS, isWrite } from '@/features/agent/text';
import type { Kept, Proposal, Suggestion } from './plan-domain';
import {
  CONTINUE_TEXT,
  CUT_SHORT,
  MESSAGE_MAX,
  NOT_SENT,
  RAN_OUT,
  STILL_ANSWERING,
} from '@/features/agent/constants';
import {
  readingLine,
  readLine,
  renderText,
  type Span,
} from '@/features/agent/text';
import { AGENT_NAME } from '@/features/agent/constants';
import { ASK_PLACEHOLDER } from '@/features/agent/words';
import { RumiMark } from './mark';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/copy';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { FORM_MESSAGE, UNDO_LINK, ui } from '@/components/ui/classes';

// The chat as a card on Rumi's page; in the drawer it fills the sheet and its log scrolls.
const CHAT_PAGE =
  'grid min-w-0 gap-3.5 rounded-lg border border-border bg-surface p-6 [box-shadow:var(--shadow-sm)] max-[901px]:p-4';
const CHAT_DRAWER =
  'flex min-h-0 min-w-0 flex-1 flex-col gap-3.5 bg-surface px-4 pt-3 pb-4';
// The delete question on one line: the form's fieldset holds its parts.
const CONFIRM =
  '[:where(&_fieldset)]:flex [:where(&_fieldset)]:flex-wrap [:where(&_fieldset)]:items-center [:where(&_fieldset)]:gap-x-3.5 [:where(&_fieldset)]:gap-y-2 [:where(&_fieldset)]:text-[14px]';
// A message; the owner's own sits to the right on the teal tint.
const MESSAGE =
  'grid max-w-[72ch] gap-1 data-[role=owner]:justify-self-end data-[role=owner]:rounded-lg data-[role=owner]:bg-primary-soft data-[role=owner]:px-3.5 data-[role=owner]:py-2.5';
// Who is speaking: the secondary ink on the tint, for contrast; Rumi's with its head beside it.
const WHO = 'm-0 text-[12px] font-semibold';
const WHO_OWNER = `${WHO} text-ink-2`;
const WHO_RUMI = `${WHO} inline-flex items-center gap-1.5 text-meta`;
// Rumi's answer: paragraphs and lists close together, long words broken.
const REPLY =
  'grid gap-2 leading-[1.55] [overflow-wrap:anywhere] [:where(&_ol)]:m-0 [:where(&_ol)]:grid [:where(&_ol)]:list-decimal [:where(&_ol)]:gap-1 [:where(&_ol)]:pl-5 [:where(&_p)]:m-0 [:where(&_ul)]:m-0 [:where(&_ul)]:grid [:where(&_ul)]:list-disc [:where(&_ul)]:gap-1 [:where(&_ul)]:pl-5';

type Message = {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  proposals?: Proposal[];
  suggestions?: Suggestion[];
  /** Lines Rumi kept after this answer (WI-100). */
  kept?: Kept[];
  /** Changes Rumi made in this answer (WI-102). */
  actions?: WriteAction[];
  /** Cards Rumi made for the owner to apply (WI-103). */
  requests?: CardView[];
  /** The reads behind an answer, for its "Read:" line (WI-055). */
  tools?: string[];
  /** WI-162: the answer did not finish. */
  cut?: boolean;
};

/**
 * Sends one question to the streaming route and calls `onRead` as each read starts; resolves
 * with the same result the server action gives (WI-055) as soon as it arrives, and keeps
 * reading for the lines Rumi kept after it (WI-100), handed to `onKept`.
 */
/** A result as the page reads it: `lost` when the stream broke before its answer. */
type Asked = AskResult & { lost?: boolean };
/** WI-162: how often, and how many times, the page asks after a question still answering. */
const WAIT_MS = 3000;
const WAITS = 40;

function askStreaming(
  conversationId: string | null,
  text: string,
  onRead: (tool: string) => void,
  onKept: (messageId: string, items: Kept[]) => void,
  voice: VoiceMeta | null = null,
  /** WI-117: the page Rumi was opened on; the server reads its record. */
  page: string | null = null,
  /** WI-119: the answer's text as it is written, or a reset when a round turns to tools. */
  onText: (e: { delta?: string; reset?: boolean }) => void = () => {},
  /** WI-162 (audit L): this question's id, so a repeat runs once. */
  requestId: string | null = null,
): Promise<Asked> {
  // The stream broke before its answer: the page reads back what the server finished.
  const failed: Asked = {
    ok: false,
    message: `${AGENT_NAME} couldn’t answer right now. Try again.`,
    lost: true,
  };
  return new Promise((resolve) => {
    (async () => {
      const response = await fetch('/api/rumi/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, text, voice, page, requestId }),
      }).catch(() => null);
      if (!response?.ok || !response.body) return resolve(failed);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let answered = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        let cut: number;
        while ((cut = buffer.indexOf('\n')) >= 0) {
          const raw = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 1);
          try {
            const event = JSON.parse(raw) as {
              read?: string;
              delta?: string;
              reset?: boolean;
              done?: AskResult;
              kept?: { messageId: string; items: Kept[] };
            };
            if (event.read) onRead(event.read);
            if (typeof event.delta === 'string') onText({ delta: event.delta });
            if (event.reset) onText({ reset: true });
            if (event.done) {
              answered = true;
              resolve(event.done);
            }
            if (event.kept) onKept(event.kept.messageId, event.kept.items);
          } catch {
            /* a broken line is skipped */
          }
        }
        if (done) {
          if (!answered) resolve(failed);
          return;
        }
      }
    })().catch(() => resolve(failed));
  });
}

/**
 * WI-162 (audit J): the changes in a conversation that can still be undone (Rumi's own, the
 * applied cards with an Undo, the plans added), which its delete would take away.
 */
const undoable = (messages: Message[]) =>
  messages.reduce(
    (n, m) =>
      n +
      (m.actions?.filter((a) => a.status === 'done').length ?? 0) +
      (m.requests?.filter((c) => c.status === 'applied' && c.canUndo).length ??
        0) +
      (m.proposals?.filter((p) => p.status === 'applied' && p.blockIds?.length)
        .length ?? 0),
    0,
  );

/** One piece of a line: text, bold, inline code or an `https:` link (opened in a new tab). */
function SpanView({ span }: { span: Span }) {
  if (span.code)
    return (
      <code className="rounded-sm bg-surface-2 px-1 font-mono text-[0.92em] [overflow-wrap:anywhere]">
        {span.text}
      </code>
    );
  const text = span.bold ? <strong>{span.text}</strong> : span.text;
  return span.href?.startsWith('https://') ? (
    <a
      href={span.href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline [overflow-wrap:anywhere]"
    >
      {text}
    </a>
  ) : (
    <>{text}</>
  );
}

/** Copies the text inside the press; an older browser copies through a hidden field. */
function copyText(text: string) {
  if (navigator.clipboard?.writeText)
    return navigator.clipboard.writeText(text).then(() => true, fallback);
  return Promise.resolve(fallback());
  function fallback() {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    field.remove();
    return ok;
  }
}

/** A fenced block: its own scroll (the page never scrolls sideways), mono, with Copy. */
function CodeBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState<'' | 'yes' | 'no'>('');
  return (
    <div className="relative my-2 min-w-0 max-w-full" data-ui="rumi-code">
      {/* Focusable, so a keyboard can scroll a wide line (axe: scrollable-region-focusable). */}
      <pre
        tabIndex={0}
        aria-label="Code"
        className="m-0 max-w-full overflow-x-auto rounded-md border border-border bg-surface-2 p-3 pr-16 font-mono text-[13px] leading-normal focus-visible:outline-2 focus-visible:outline-primary"
      >
        <code>{text}</code>
      </pre>
      <button
        type="button"
        className={ui(
          UNDO_LINK,
          'absolute top-1.5 right-2 inline-flex min-h-6 items-center phone:min-h-11',
        )}
        onClick={async () => {
          const ok = await copyText(text);
          setCopied(ok ? 'yes' : 'no');
          setTimeout(() => setCopied(''), 2000);
        }}
      >
        {copied === 'yes' ? 'Copied' : copied === 'no' ? 'Not copied' : 'Copy'}
      </button>
    </div>
  );
}

/** The model's text as paragraphs, lists, code and links, rendered as text only (`renderText`). */
function RumiText({ text }: { text: string }) {
  return (
    <>
      {renderText(text).map((block, i) => {
        const line = (spans: Span[]) =>
          spans.map((s, j) => <SpanView key={j} span={s} />);
        if (block.type === 'code')
          return <CodeBlock key={i} text={block.text} />;
        if (block.type === 'p') return <p key={i}>{line(block.spans)}</p>;
        const List = block.type;
        return (
          <List key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{line(item)}</li>
            ))}
          </List>
        );
      })}
    </>
  );
}

/**
 * Ask Rumi (WI-040): the conversation, the composer and the suggested questions. Every send
 * is one server action; the answer is stored with the conversation and shown here. The page
 * keys this by conversation, so choosing another one starts it afresh.
 */
export function RumiChat({
  conversationId,
  title,
  initial,
  budget: initialBudget,
  nearCap: initialNear = false,
  today,
  drawer = false,
  voice: voiceInitial,
  page = null,
  study = null,
  onStudyClose,
  brief = null,
  sees = 'goals, study, practice and jobs',
}: {
  /** WI-150: the streak and the week as one line, shown before the first question. */
  brief?: string | null;
  /** WI-153: what Rumi reads, naming only the areas that are on (`rumiReads`). */
  sees?: string;
  conversationId: string | null;
  title: string | null;
  initial: Message[];
  budget: string;
  /** The month's spend shows only near the cap; Settings always has it (WI-060). */
  nearCap?: boolean;
  /** The owner's today, so a plan for today reads "Today". */
  today: string;
  /** In the drawer (WI-060) the page and its address stay as they are. */
  drawer?: boolean;
  /** Voice (WI-104): from the page; the drawer reads it once (undefined). */
  voice?: VoiceState | null;
  /** WI-117: the page the drawer is open on, for its record and its questions. */
  page?: string | null;
  /** WI-144: Grill me or Read it to me from a roadmap item, as a card in the chat. */
  study?: StudyRequest | null;
  onStudyClose?: () => void;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [current, setCurrent] = useState(conversationId);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  // WI-162: the question whose answer ran out before it began, for Try again.
  const [retry, setRetry] = useState<string | null>(null);
  // WI-162 (audit L): the same question is still being answered by its first run.
  const [waiting, setWaiting] = useState(false);
  const [budget, setBudget] = useState(initialBudget);
  const [near, setNear] = useState(initialNear);
  const [pending, start] = useTransition();
  // WI-119: the answer as it is being written, until the stored one replaces it.
  const [draft, setDraft] = useState('');
  const [reads, setReads] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A refresh (after Add to plan, or Undo) brings the stored cards; keep any question in flight.
  const [seenInitial, setSeenInitial] = useState(initial);
  // The drawer has no stored copy to take: a page refresh must not clear it (WI-060).
  if (!drawer && initial !== seenInitial && !pending) {
    setSeenInitial(initial);
    setMessages(initial);
  }
  const end = useRef<HTMLDivElement>(null);
  const voice = useVoiceState(voiceInitial);
  const canDictate = useCanDictate();
  const canSpeak = useCanSpeak();
  const mic = useComposerVoice({
    lang: voice?.lang ?? 'en-IN',
    text,
    setText,
  });
  const reader = useReplyVoice(voice);
  // Talk (WI-142) sends through the latest `send`, set after it is defined below.
  const sendRef = useRef<(text: string) => void>(() => undefined);
  const talk = useTalk({ composer: mic, reader, send: sendRef, text });

  const send = (raw: string) => {
    const question = raw.trim();
    if (!question || pending) return;
    setError(null);
    setRetry(null);
    setText('');
    if (mic.listening) mic.cancel();
    reader.stop();
    const spoken = voiceMeta(mic.take(), question);
    const local: Message = {
      id: `local-${Date.now()}`,
      role: 'USER',
      content: question,
    };
    setMessages((m) => [...m, local]);
    setReads([]);
    setDraft('');
    // One id per question: a repeat of this request never runs it twice (WI-162).
    const requestId = crypto.randomUUID();
    start(async () => {
      let result: Asked = await askStreaming(
        current,
        question,
        (tool) => setReads((r) => [...r, tool]),
        (messageId, items) => {
          setMessages((m) =>
            m.map((x) => (x.id === messageId ? { ...x, kept: items } : x)),
          );
          // The stored answer carries them too; a refresh in flight must not drop them.
          router.refresh();
        },
        spoken,
        page,
        (e) => setDraft((d) => (e.reset ? '' : d + (e.delta ?? ''))),
        requestId,
      );
      // WI-162 (audit L): when the stream broke, what the server finished is shown, not hidden;
      // while the question is still being answered, the page waits for that answer.
      const readBack = () =>
        answerForAction(requestId).catch((): Asked => ({
          ok: false,
          message: NOT_SENT,
          retry: true,
        }));
      if (!result.ok && result.lost) result = await readBack();
      for (let n = 0; !result.ok && result.pending && n < WAITS; n++) {
        setWaiting(true);
        await new Promise((r) => setTimeout(r, WAIT_MS));
        result = await readBack();
      }
      setWaiting(false);
      if (!result.ok && result.pending)
        result = { ...result, pending: false, retry: true, message: RAN_OUT };
      setDraft('');
      if (result.budget) setBudget(result.budget);
      if (result.nearCap !== undefined) setNear(result.nearCap);
      if (!result.ok) {
        setError(result.message);
        // The question is stored in its conversation: Try again asks there (WI-162).
        if (result.retry) {
          setRetry(question);
          if (result.conversationId) setCurrent(result.conversationId);
        }
        talk.failed();
        return;
      }
      setMessages((m) => [...m, { ...result.reply, role: 'ASSISTANT' }]);
      // Talk reads every reply and listens again (WI-142); otherwise the setting decides.
      // A first answer on /rumi opens its conversation's page, which mounts this anew: the
      // answer waits in the tab for it.
      const moving = result.conversationId !== current && !drawer;
      if (talk.on() && moving) {
        try {
          sessionStorage.setItem(TALK_RESUME_KEY, result.reply.content);
        } catch {
          talk.failed();
        }
      } else if (talk.on()) talk.replied(result.reply.content);
      else reader.read(result.reply.content);
      if (result.conversationId !== current) setCurrent(result.conversationId);
      // The page's address follows the conversation it opened with (also after Try again).
      if (!drawer && result.conversationId !== conversationId)
        router.replace(`/rumi?c=${result.conversationId}`, {
          scroll: false,
        });
      router.refresh();
    });
  };

  useEffect(() => {
    sendRef.current = send;
  });
  // Talk carried over from /rumi to the conversation it started (WI-142).
  const latestTalk = useRef(talk);
  useEffect(() => {
    latestTalk.current = talk;
  });
  useEffect(() => {
    let reply: string | null = null;
    try {
      reply = sessionStorage.getItem(TALK_RESUME_KEY);
      sessionStorage.removeItem(TALK_RESUME_KEY);
    } catch {
      reply = null;
    }
    if (reply) latestTalk.current.resume(reply);
  }, []);

  // "Ask Rumi · …" from the command bar, Rumi noticed or Plan with Rumi: on arrival, or while
  // already here. The listener reads the latest render (WI-062): the drawer stays mounted across
  // pages, so a handover must continue the open conversation, and one that arrives while an
  // answer is coming waits in storage until it is done.
  const take = () => {
    if (pending) return;
    let q: string | null = null;
    try {
      q = sessionStorage.getItem(ASK_KEY);
      sessionStorage.removeItem(ASK_KEY);
    } catch {
      q = null;
    }
    if (q) send(q);
  };
  const latestTake = useRef(take);
  useEffect(() => {
    latestTake.current = take;
  });
  useEffect(() => {
    const listen = () => latestTake.current();
    window.addEventListener(ASK_EVENT, listen);
    return () => window.removeEventListener(ASK_EVENT, listen);
  }, []);
  // On arrival, and again once an answer finishes, in case a question waited.
  useEffect(() => {
    if (!pending) latestTake.current();
  }, [pending]);
  // Reply on one of Rumi's lines (WI-101): the words land in the composer, nothing is sent.
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const fill = () => {
      let q: string | null = null;
      try {
        q = sessionStorage.getItem(PREFILL_KEY);
        sessionStorage.removeItem(PREFILL_KEY);
      } catch {
        q = null;
      }
      if (!q) return;
      setText(q);
      setTimeout(() => {
        const el = input.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }, 0);
    };
    fill();
    window.addEventListener(PREFILL_EVENT, fill);
    return () => window.removeEventListener(PREFILL_EVENT, fill);
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, pending]);

  return (
    <section
      className={drawer ? CHAT_DRAWER : CHAT_PAGE}
      aria-label={title ?? `Ask ${AGENT_NAME}`}
    >
      {current && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {drawer ? (
            <a {...linkProps()} href={`/rumi?c=${current}`}>
              Open full page
            </a>
          ) : (
            <h2 className="m-0 text-[17px] [overflow-wrap:anywhere]">
              {title ?? 'New conversation'}
            </h2>
          )}
          {confirmDelete ? (
            <ActionForm
              action={deleteConversationAction}
              className={CONFIRM}
              onSuccess={() => {
                if (!drawer) return router.replace('/rumi');
                setCurrent(null);
                setMessages([]);
                setConfirmDelete(false);
              }}
            >
              <input type="hidden" name="id" value={current} />
              <span>
                {undoable(messages)
                  ? `${plural(undoable(messages), 'change')} in this conversation can still be undone. Delete anyway?`
                  : 'Delete this conversation?'}
              </span>
              <Button variant="destructive" size="small">
                Delete
              </Button>
              <button
                type="button"
                {...linkProps()}
                onClick={() => setConfirmDelete(false)}
              >
                Keep
              </button>
            </ActionForm>
          ) : (
            <button
              type="button"
              {...linkProps()}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </button>
          )}
        </div>
      )}
      <div
        className={cn(
          'grid gap-4',
          drawer && 'min-h-0 flex-1 content-start overflow-y-auto',
        )}
        aria-live="polite"
      >
        {messages.length === 0 && (
          <div className="grid gap-3">
            <RumiPose pose="hello" size={124} className="block" />
            <p className="m-0 text-ink-2">
              {AGENT_NAME} reads your {sees}, and answers from them. It never
              sees your notes.
            </p>
            {brief && (
              <p
                className="m-0 mb-3 rounded-md border border-divider bg-surface-2 px-3 py-2 text-center text-[0.92rem] font-medium text-ink"
                role="status"
              >
                {brief}
              </p>
            )}
            <ul
              className="m-0 flex list-none flex-wrap gap-2 p-0"
              aria-label="Suggested questions"
            >
              {promptsFor(pageRef(page)).map((p) => (
                <li key={p}>
                  <button
                    type="button"
                    className="cursor-pointer rounded-pill border border-border bg-surface-2 px-3 py-2 text-left text-[14px] text-ink hover:border-primary"
                    onClick={() => send(p)}
                    disabled={pending}
                  >
                    {p}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          <article
            key={m.id}
            className={MESSAGE}
            data-role={m.role === 'USER' ? 'owner' : 'rumi'}
          >
            <p className={m.role === 'USER' ? WHO_OWNER : WHO_RUMI}>
              {m.role === 'USER' ? (
                'You'
              ) : (
                <>
                  <RumiMark size={18} />
                  {AGENT_NAME}
                </>
              )}
            </p>
            {m.role === 'USER' ? (
              <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {m.content}
              </p>
            ) : (
              <div className={REPLY}>
                <RumiText text={m.content} />
                {m.cut && (
                  <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
                    {CUT_SHORT}
                    {i === messages.length - 1 && (
                      <button
                        type="button"
                        {...buttonProps(
                          { variant: 'secondary', size: 'small' },
                          'phone:min-h-11',
                        )}
                        disabled={pending}
                        onClick={() => send(CONTINUE_TEXT)}
                      >
                        Continue
                      </button>
                    )}
                  </p>
                )}
                {m.tools && readLine(m.tools) && (
                  <p className="text-[12px] text-ink-2">{readLine(m.tools)}</p>
                )}
                {m.actions && m.actions.length > 0 && (
                  <ActionRows messageId={m.id} actions={m.actions} />
                )}
                {m.requests?.map((c) => (
                  <RequestCard key={c.id} messageId={m.id} card={c} />
                ))}
                {m.proposals?.map((p) => (
                  <ProposalCard
                    key={p.id}
                    messageId={m.id}
                    proposal={p}
                    today={today}
                  />
                ))}
                {m.suggestions?.map((x) => (
                  <SuggestionCard key={x.id} messageId={m.id} suggestion={x} />
                ))}
                {m.kept && m.kept.length > 0 && <KeptRows kept={m.kept} />}
              </div>
            )}
          </article>
        ))}
        {pending && draft && (
          <article className={MESSAGE} data-role="rumi">
            <p className={WHO_RUMI}>
              <RumiMark size={18} state="busy" />
              {AGENT_NAME}
            </p>
            <div className={`${REPLY} text-ink-2`}>
              <RumiText text={draft} />
            </div>
          </article>
        )}
        {pending && !draft && (
          <p
            className="m-0 flex items-center gap-2 text-[14px] text-ink-2"
            role="status"
          >
            <RumiMark size={22} state="busy" />
            {(() => {
              // A change in progress names itself (WI-102); otherwise the reads so far.
              const writing = reads.filter(isWrite).at(-1);
              if (waiting) return STILL_ANSWERING;
              return writing
                ? `${AGENT_NAME} is ${WRITE_WORDS[writing]}…`
                : readingLine(reads);
            })()}
          </p>
        )}
        {error && (
          <p
            className={ui(
              FORM_MESSAGE,
              'm-0 flex flex-wrap items-center gap-2',
            )}
            data-ui="form-message"
            role="alert"
          >
            {error}
            {retry && (
              <button
                type="button"
                {...buttonProps(
                  { variant: 'secondary', size: 'small' },
                  'phone:min-h-11',
                )}
                disabled={pending}
                onClick={() => {
                  const question = retry;
                  // The question goes again; its first bubble makes way for the new one.
                  setMessages((m) =>
                    m.at(-1)?.role === 'USER' && m.at(-1)?.content === question
                      ? m.slice(0, -1)
                      : m,
                  );
                  send(question);
                }}
              >
                Try again
              </button>
            )}
          </p>
        )}
        {study && <StudyCard study={study} onClose={() => onStudyClose?.()} />}
        <div ref={end} />
      </div>
      <form
        className="grid auto-cols-auto grid-flow-col grid-cols-[minmax(0,1fr)] items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label htmlFor="rumi-input" className="sr-only">
          Ask {AGENT_NAME}
        </label>
        <textarea
          ref={input}
          id="rumi-input"
          className="max-h-[200px] min-h-[52px] w-full resize-y"
          rows={2}
          maxLength={MESSAGE_MAX}
          placeholder={ASK_PLACEHOLDER}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Escape drops what the microphone heard and puts the typed text back (WI-104).
            if (e.key === 'Escape' && mic.listening) {
              e.preventDefault();
              e.stopPropagation();
              mic.cancel();
              return;
            }
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send(text);
            }
          }}
        />
        {voice?.consented && canDictate && !talk.on() && (
          <MicButton listening={mic.listening} onClick={mic.toggle} />
        )}
        {voice?.consented && canDictate && canSpeak && (
          <TalkButton
            on={talk.phase !== 'off'}
            onClick={talk.phase !== 'off' ? talk.stop : talk.start}
          />
        )}
        <button
          type="submit"
          {...buttonProps({}, 'h-11 w-11 p-0')}
          disabled={pending || !text.trim()}
          aria-label="Send"
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </form>
      <TalkBar talk={talk} heard={mic.interim} />
      {/* Typing is not the only way (WI-142): where the browser can listen, say so once. */}
      {voice && !voice.consented && canDictate && (
        <p className="m-0 mt-2 text-[13px] text-meta">
          Speak instead of typing:{' '}
          <Link href="/settings#rumi" prefetch={false} {...linkProps()}>
            turn on Voice
          </Link>
          .
        </p>
      )}
      {talk.phase === 'off' &&
        (mic.listening || mic.interim || mic.error || reader.speaking) && (
          <p
            className="m-0 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-meta"
            aria-live="polite"
          >
            {mic.error ||
              (mic.listening
                ? mic.interim
                  ? `Hearing: ${mic.interim}`
                  : 'Listening… tap the microphone to stop, Escape to drop it.'
                : '')}
            {reader.speaking && <StopReading onClick={reader.stop} />}
          </p>
        )}
      {/* The spend lives in Settings; here only when the month is near its cap (WI-060). */}
      {near && <p className="m-0 text-[12px] text-meta">{budget}</p>}
    </section>
  );
}
