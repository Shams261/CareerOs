'use client';
import { weekdayDate } from '@/lib/time';
import { notFromRecords } from './grounding';
import Link from 'next/link';
import { StudyCard } from './study-card';
import type { StudyRequest } from '@/lib/rumi';
import { pageRef, promptsFor, type About } from './page-domain';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Square, X } from 'lucide-react';
import { MoreMenu } from '@/components/more-menu';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  answerForAction,
  deleteConversationAction,
  renameConversationAction,
  stopAnswerAction,
  type AskResult,
} from './actions';
import {
  ASK_EVENT,
  ASK_ITEM_KEY,
  ASK_KEY,
  PREFILL_EVENT,
  PREFILL_KEY,
} from './events';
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
  STOPPED,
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
import { plural } from '@/lib/copy';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  FORM_MESSAGE,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  UNDO_LINK,
  ui,
} from '@/components/ui/classes';

// One layout on Rumi's page and in the drawer (WI-162): a column whose log scrolls and whose
// composer stays at its foot; on the page it is a card that fills the screen's height.
const CHAT_PAGE =
  'flex h-full min-h-0 min-w-0 flex-col gap-3 rounded-lg border-2 border-outline bg-surface p-5 [box-shadow:var(--shadow-poster-sm)] phone:rounded-none phone:border-x-0 phone:p-3 phone:[box-shadow:none]';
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
  /** WI-162 (audit U): the owner pressed Stop. */
  stopped?: boolean;
  /** WI-162 (Part 9.2): the day of the saved answer this one reuses. */
  saved?: string | null;
  /** WI-162 (Part 9.3): numbers not in the records (only while the check enforces). */
  notGrounded?: string[] | null;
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
  /** WI-162 (audit F): the roadmap item Explain it names. */
  item: string | null = null,
  /** WI-162 (Part 9.2): Ask again, past a saved answer. */
  fresh = false,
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
        body: JSON.stringify({
          conversationId,
          text,
          voice,
          page,
          requestId,
          item,
          ...(fresh ? { fresh: true } : {}),
        }),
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

/** The owner's question at the top of the log, and the room below it while Rumi writes. */
const QUESTION_GAP = 8;
const plainText = (text: string) =>
  renderText(text)
    .flatMap((b) =>
      b.type === 'code'
        ? []
        : b.type === 'p'
          ? [b.spans.map((s) => s.text).join('')]
          : b.items.map((i) => i.map((s) => s.text).join('')),
    )
    .join(' ');
const finePointer = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(pointer: fine)').matches;

/**
 * Rumi (WI-040; one chat since WI-162, Part 5): the conversation, the composer and the
 * suggested questions, the same on /rumi and in the drawer. The log scrolls and the composer
 * stays in view. A sent question goes to the top of the log and the view is left alone while
 * the answer is written ("New text below" when it runs past the fold). While Rumi writes, Send
 * is Stop. The chat stays mounted when its first answer gives it an id, so typed text and focus
 * survive; another conversation chosen from History resets it.
 */
export function RumiChat({
  conversationId,
  title,
  initial,
  budget: initialBudget,
  nearCap: initialNear = false,
  capped: initialCapped = null,
  today,
  drawer = false,
  voice: voiceInitial,
  page = null,
  about = null,
  onDropAbout,
  study = null,
  onStudyClose,
  sees = 'goals, study, practice and jobs',
  onBusy,
}: {
  /** WI-153: what Rumi reads, naming only the areas that are on (`rumiReads`). */
  sees?: string;
  conversationId: string | null;
  title: string | null;
  initial: Message[];
  budget: string;
  /** The month's spend shows only near the cap; Settings always has it (WI-060). */
  nearCap?: boolean;
  /** WI-162 (audit H): the monthly limit's line, which replaces the composer. */
  capped?: string | null;
  /** The owner's today, so a plan for today reads "Today". */
  today: string;
  /** In the drawer (WI-060) the page and its address stay as they are. */
  drawer?: boolean;
  /** Voice (WI-104): from the page; the drawer reads it once (undefined). */
  voice?: VoiceState | null;
  /** WI-117: the page the drawer is open on, for its record and its questions. */
  page?: string | null;
  /** WI-162 (audit R): the record the page shows, said once under the drawer's header. */
  about?: About | null;
  /** The × beside it: talk without the page for this conversation. */
  onDropAbout?: () => void;
  /** WI-144: Quiz me or Read it to me from a roadmap item, as a card in the chat. */
  study?: StudyRequest | null;
  onStudyClose?: () => void;
  /** WI-162 (audit U): whether an answer is being written, for the round button's dot. */
  onBusy?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [current, setCurrent] = useState(conversationId);
  const [seenId, setSeenId] = useState(conversationId);
  const [text, setText] = useState('');
  // A refusal: the question is back in the composer and nothing looks sent (WI-162, audit H).
  const [refusal, setRefusal] = useState<string | null>(null);
  // A question that was not answered: marked on its bubble, with Try again when it can be.
  const [failure, setFailure] = useState<{
    question: string;
    message: string;
  } | null>(null);
  // WI-162 (audit L): the same question is still being answered by its first run.
  const [waiting, setWaiting] = useState(false);
  const [budget, setBudget] = useState(initialBudget);
  const [near, setNear] = useState(initialNear);
  const [capped, setCapped] = useState(initialCapped);
  // One question at a time; the page's refresh after it never blocks the next (PM-9).
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [, startRefresh] = useTransition();
  // WI-119: the answer as it is being written, until the stored one replaces it.
  const [draft, setDraft] = useState('');
  const [reads, setReads] = useState<string[]>([]);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The finished answer, said once to a screen reader; never the growing draft.
  const [announce, setAnnounce] = useState('');
  // The question just sent, kept at the top of the log; the room below it lets it get there.
  const [anchor, setAnchor] = useState<string | null>(null);
  const [room, setRoom] = useState(0);
  // A refresh (after a card's press, or Undo) brings the stored cards; keep a question in flight.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (conversationId !== seenId) {
    // Another conversation was chosen (History, New conversation): start from it. The one this
    // chat just opened arrives here too, and changes nothing.
    setSeenId(conversationId);
    if (conversationId !== current) {
      setCurrent(conversationId);
      setMessages(initial);
      setSeenInitial(initial);
      setFailure(null);
      setRefusal(null);
      setDraft('');
      setConfirmDelete(false);
      setRenaming(false);
      setAnchor(null);
      setRoom(0);
    }
  } else if (!drawer && initial !== seenInitial && !asking) {
    // The drawer has no stored copy to take: a page refresh must not clear it (WI-060).
    setSeenInitial(initial);
    setMessages(initial);
  }
  useEffect(() => {
    onBusy?.(asking);
  }, [asking, onBusy]);
  const log = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const requestRef = useRef<string | null>(null);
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
  const input = useRef<HTMLTextAreaElement>(null);

  // ---- the scroll rule (WI-162, UX-2) ----
  const [below, setBelow] = useState(false);
  const toTop = useRef(false);
  const checkBelow = () => {
    const l = log.current;
    const e = end.current;
    if (!l || !e) return;
    setBelow(e.offsetTop > l.scrollTop + l.clientHeight + 4);
  };
  const fit = () => {
    const l = log.current;
    const e = end.current;
    const q = anchor
      ? l?.querySelector<HTMLElement>(`[data-msg="${anchor}"]`)
      : null;
    if (!l || !e || !q) return;
    setRoom(Math.max(0, l.clientHeight - (e.offsetTop - q.offsetTop)));
  };
  useLayoutEffect(() => {
    fit();
    const l = log.current;
    const q = anchor
      ? l?.querySelector<HTMLElement>(`[data-msg="${anchor}"]`)
      : null;
    // The question goes to the top once the room below it is drawn (the next pass).
    const target = q ? Math.max(0, q.offsetTop - QUESTION_GAP) : 0;
    if (toTop.current && l && q && l.scrollHeight - l.clientHeight >= target) {
      toTop.current = false;
      l.scrollTop = target;
    }
    checkBelow();
    // fit and checkBelow read the log as it is now drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, draft, messages, asking, failure, room]);
  // A conversation opens on its latest message.
  useLayoutEffect(() => {
    const l = log.current;
    if (l) l.scrollTop = l.scrollHeight;
  }, [seenId]);
  // On a laptop the composer takes the keys at once (on a phone that would open the keyboard).
  useEffect(() => {
    if (!drawer && finePointer()) input.current?.focus({ preventScroll: true });
  }, [drawer]);

  const send = (raw: string, item: string | null = null, fresh = false) => {
    const question = raw.trim();
    if (!question || asking) return;
    setRefusal(null);
    if (failure) {
      // A question that was not answered makes way; one never sent is not kept.
      const old = failure.question;
      setMessages((m) =>
        m.filter((x) => !(x.id.startsWith('local-') && x.content === old)),
      );
      setFailure(null);
    }
    setText('');
    if (mic.listening) mic.cancel();
    reader.stop();
    const spoken = voiceMeta(mic.take(), question);
    const local: Message = {
      id: `local-${Date.now()}`,
      role: 'USER',
      content: question,
    };
    const typedHere = document.activeElement === input.current;
    setMessages((m) => [...m, local]);
    toTop.current = true;
    setAnchor(local.id);
    setReads([]);
    setDraft('');
    setAsking(true);
    setStopping(false);
    setAnnounce(`${AGENT_NAME} is answering`);
    // One id per question: a repeat of this request never runs it twice (WI-162).
    const requestId = crypto.randomUUID();
    requestRef.current = requestId;
    const putBack = () => {
      setMessages((m) => m.filter((x) => x.id !== local.id));
      setText((t) => t || question);
    };
    void (async () => {
      try {
        let result: Asked = await askStreaming(
          current,
          question,
          (tool) => setReads((r) => [...r, tool]),
          (messageId, items) => {
            setMessages((m) =>
              m.map((x) => (x.id === messageId ? { ...x, kept: items } : x)),
            );
            // The stored answer carries them too; a refresh in flight must not drop them.
            startRefresh(() => router.refresh());
          },
          spoken,
          page,
          (e) => setDraft((d) => (e.reset ? '' : d + (e.delta ?? ''))),
          requestId,
          item,
          fresh,
        );
        // WI-162 (audit L): when the stream broke, what the server finished is shown, not
        // hidden; while the question is still being answered, the page waits for that answer.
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
          setAnnounce(result.message);
          if (result.capped) {
            setCapped(result.capped);
            putBack();
          } else if (result.retry) {
            // The question is stored in its conversation: Try again asks there (WI-162).
            setFailure({ question, message: result.message });
            if (result.conversationId) setCurrent(result.conversationId);
          } else {
            putBack();
            setRefusal(result.message);
          }
          talk.failed();
          return;
        }
        setMessages((m) => [...m, { ...result.reply, role: 'ASSISTANT' }]);
        setAnnounce(
          `${AGENT_NAME} answered: ${plainText(result.reply.content).slice(0, 400)}`,
        );
        // Talk reads every reply and listens again (WI-142); otherwise the setting decides.
        if (talk.on()) talk.replied(result.reply.content);
        else reader.read(result.reply.content);
        if (result.conversationId !== current)
          setCurrent(result.conversationId);
        // The page's address follows the conversation; the chat stays as it is (WI-162).
        if (!drawer && result.conversationId !== conversationId)
          router.replace(`/rumi?c=${result.conversationId}`, {
            scroll: false,
          });
        startRefresh(() => router.refresh());
      } finally {
        setAsking(false);
        setStopping(false);
        requestRef.current = null;
        // The next question can follow at once, from the keyboard too.
        if (typedHere || finePointer())
          setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
      }
    })();
  };

  // WI-162 (audit U): Stop reaches this question's run; its stream then brings what arrived.
  const stop = async () => {
    const id = requestRef.current;
    if (!id || stopping) return;
    setStopping(true);
    const r = await stopAnswerAction(id).catch(() => ({ ok: false }));
    if (!r.ok) {
      // Pressed before the run was registered: once more, a moment later.
      await new Promise((ok) => setTimeout(ok, 500));
      await stopAnswerAction(id).catch(() => null);
    }
  };

  useEffect(() => {
    sendRef.current = send;
  });
  // Talk carried over from an earlier /rumi page to this one (WI-142).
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

  // "Ask Rumi · …" from the command bar, Rumi noticed, Plan with Rumi or Explain it: on
  // arrival, or while already here. The listener reads the latest render (WI-062): the drawer
  // stays mounted across pages, so a handover continues the open conversation, and one that
  // arrives while an answer is coming waits in storage until it is done.
  const take = () => {
    if (asking) return;
    let q: string | null = null;
    let item: string | null = null;
    try {
      q = sessionStorage.getItem(ASK_KEY);
      item = sessionStorage.getItem(ASK_ITEM_KEY);
      sessionStorage.removeItem(ASK_KEY);
      sessionStorage.removeItem(ASK_ITEM_KEY);
    } catch {
      q = null;
    }
    if (q) send(q, item);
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
    if (!asking) latestTake.current();
  }, [asking]);
  // Reply on one of Rumi's lines (WI-101): the words land in the composer, nothing is sent.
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

  // The failed question's bubble: the last one, when it is that question; else one of its own.
  const last = messages.at(-1);
  const failedOnLast =
    !!failure && last?.role === 'USER' && last.content === failure.question;
  const failureLine = failure && (
    <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-danger-text">
      {failure.message}
      <button
        type="button"
        {...buttonProps(
          { variant: 'secondary', size: 'small' },
          'phone:min-h-11',
        )}
        disabled={asking}
        onClick={() => {
          const question = failure.question;
          // The question goes again; its first bubble makes way for the new one.
          setMessages((m) =>
            m.at(-1)?.role === 'USER' && m.at(-1)?.content === question
              ? m.slice(0, -1)
              : m,
          );
          setFailure(null);
          send(question);
        }}
      >
        Try again
      </button>
    </p>
  );

  return (
    <section
      className={drawer ? CHAT_DRAWER : CHAT_PAGE}
      aria-label={title ?? AGENT_NAME}
    >
      {drawer && about && (
        <p className="m-0 -mt-1 flex items-center gap-1 text-[13px] text-ink-2">
          <span className="min-w-0 truncate">About: {about.label}</span>
          <button
            type="button"
            className="inline-grid size-6 shrink-0 cursor-pointer place-items-center rounded-pill text-meta hover:bg-surface-2 phone:size-11"
            aria-label={`Talk without ${about.label}`}
            onClick={onDropAbout}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </p>
      )}
      {current && (
        <div className="flex min-w-0 items-center justify-between gap-x-3 gap-y-2">
          {renaming ? (
            <ActionForm
              action={renameConversationAction}
              label="Rename this conversation"
              className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
              onSuccess={() => {
                setRenaming(false);
                startRefresh(() => router.refresh());
              }}
            >
              <input type="hidden" name="id" value={current} />
              <label className="sr-only" htmlFor="rumi-rename">
                New name
              </label>
              <input
                id="rumi-rename"
                name="title"
                defaultValue={title ?? ''}
                maxLength={60}
                required
                autoFocus
                className="min-w-0 flex-1"
              />
              <Button size="small">Save</Button>
              <button
                type="button"
                {...linkProps(
                  'inline-flex min-h-6 items-center phone:min-h-11',
                )}
                onClick={() => setRenaming(false)}
              >
                Cancel
              </button>
            </ActionForm>
          ) : (
            <h2 className="m-0 min-w-0 truncate text-[15px] font-semibold text-ink-2">
              {title ?? 'New conversation'}
            </h2>
          )}
          {!renaming && (
            <MoreMenu
              label="More for this conversation"
              className="phone:size-11"
            >
              <button
                type="button"
                className={MENU_ITEM}
                data-ui="menu-item"
                onClick={() => setRenaming(true)}
              >
                Rename
              </button>
              <button
                type="button"
                className={MENU_ITEM_DANGER}
                data-ui="menu-item"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            </MoreMenu>
          )}
        </div>
      )}
      {current && confirmDelete && (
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
            {...linkProps('inline-flex min-h-6 items-center phone:min-h-11')}
            onClick={() => setConfirmDelete(false)}
          >
            Keep
          </button>
        </ActionForm>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={log}
          className="relative grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain rounded-sm pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          role="log"
          // Focusable, so a keyboard can scroll it (axe: scrollable-region-focusable).
          tabIndex={0}
          aria-live="off"
          aria-busy={asking || undefined}
          aria-label={`Conversation with ${AGENT_NAME}`}
          onScroll={checkBelow}
        >
          {messages.length === 0 && !failure && (
            <div className="grid gap-3">
              <p className="m-0 flex items-center gap-2.5 text-ink-2">
                <RumiMark size={36} />
                <span>Ask about your {sees}. I never read your notes.</span>
              </p>
              {!capped && (
                <ul
                  className="m-0 flex list-none flex-wrap gap-2 p-0"
                  aria-label="Suggested questions"
                >
                  {promptsFor(pageRef(page), about).map((p) => (
                    <li key={p}>
                      <button
                        type="button"
                        className="cursor-pointer rounded-pill border border-border bg-surface-2 px-3 py-2 text-left text-[14px] text-ink hover:border-primary phone:min-h-11 phone:py-2.5"
                        onClick={() => send(p)}
                        disabled={asking}
                      >
                        {p}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {messages.map((m, i) => (
            <article
              key={m.id}
              data-msg={m.id}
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
                <>
                  <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {m.content}
                  </p>
                  {failedOnLast && i === messages.length - 1 && failureLine}
                </>
              ) : (
                <div className={REPLY}>
                  {!(m.stopped && m.content === STOPPED) && (
                    <RumiText text={m.content} />
                  )}
                  {m.stopped && (
                    <p className="m-0 text-[13px] text-ink-2">{STOPPED}</p>
                  )}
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
                          disabled={asking}
                          onClick={() => send(CONTINUE_TEXT)}
                        >
                          Continue
                        </button>
                      )}
                    </p>
                  )}
                  {m.notGrounded && m.notGrounded.length > 0 && (
                    <p className="m-0 text-[13px] text-ink-2">
                      {notFromRecords(m.notGrounded)}
                    </p>
                  )}
                  {m.saved && (
                    <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
                      Saved · {weekdayDate(m.saved)}
                      {messages[i - 1]?.role === 'USER' && (
                        <button
                          type="button"
                          {...buttonProps(
                            { variant: 'secondary', size: 'small' },
                            'phone:min-h-11',
                          )}
                          disabled={asking}
                          onClick={() =>
                            send(messages[i - 1].content, null, true)
                          }
                        >
                          Ask again
                        </button>
                      )}
                    </p>
                  )}
                  {m.tools && readLine(m.tools) && (
                    <p className="text-[12px] text-ink-2">
                      {readLine(m.tools)}
                    </p>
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
                    <SuggestionCard
                      key={x.id}
                      messageId={m.id}
                      suggestion={x}
                    />
                  ))}
                  {m.kept && m.kept.length > 0 && <KeptRows kept={m.kept} />}
                </div>
              )}
            </article>
          ))}
          {failure && !failedOnLast && (
            <article className={MESSAGE} data-role="owner">
              <p className={WHO_OWNER}>You</p>
              <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {failure.question}
              </p>
              {failureLine}
            </article>
          )}
          {asking && draft && (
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
          {asking && !draft && (
            <p className="m-0 flex items-center gap-2 text-[14px] text-ink-2">
              <RumiMark size={22} state="busy" />
              {(() => {
                // A change in progress names itself (WI-102); otherwise the reads so far.
                const writing = reads.filter(isWrite).at(-1);
                if (stopping) return 'Stopping…';
                if (waiting) return STILL_ANSWERING;
                return writing
                  ? `${AGENT_NAME} is ${WRITE_WORDS[writing]}…`
                  : readingLine(reads);
              })()}
            </p>
          )}
          {study && (
            <StudyCard study={study} onClose={() => onStudyClose?.()} />
          )}
          <div ref={end} />
          {/* The room that lets the question just sent sit at the top of the log. */}
          {room > 0 && <div aria-hidden="true" style={{ height: room }} />}
        </div>
        {below && (
          <button
            type="button"
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'absolute bottom-2 left-1/2 -translate-x-1/2 [box-shadow:var(--shadow-md)] phone:min-h-11',
            )}
            onClick={() =>
              end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
            }
          >
            New text below <ArrowDown size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {announce}
      </p>
      {refusal && (
        <p
          className={ui(FORM_MESSAGE, 'm-0')}
          data-ui="form-message"
          role="alert"
        >
          {refusal}
        </p>
      )}
      {capped ? (
        <div
          className="grid gap-2 rounded-md border border-warning-soft bg-warning-soft px-3.5 py-3 text-[14px] text-ink"
          role="status"
        >
          <p className="m-0 font-semibold">{capped}</p>
          <Link
            href="/settings#ai"
            prefetch={false}
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'justify-self-start phone:min-h-11',
            )}
          >
            Raise the limit
          </Link>
        </div>
      ) : (
        <form
          className="grid gap-1 rounded-lg border border-border bg-surface-2 px-2.5 pt-2 pb-1.5 focus-within:border-primary"
          onSubmit={(e) => {
            e.preventDefault();
            if (asking) void stop();
            else send(text);
          }}
        >
          <label htmlFor="rumi-input" className="sr-only">
            Ask {AGENT_NAME}
          </label>
          <textarea
            ref={input}
            id="rumi-input"
            className="field-sizing-content max-h-[7.5lh] min-h-[2.5lh] w-full resize-none border-0 bg-transparent p-1 shadow-none outline-none focus-visible:[outline:none]"
            rows={1}
            maxLength={MESSAGE_MAX}
            placeholder={mic.listening ? 'Listening…' : ASK_PLACEHOLDER}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Escape drops what the microphone heard and puts the typed text back (WI-104);
              // while Rumi writes, it stops the answer (WI-162).
              if (e.key === 'Escape' && mic.listening) {
                e.preventDefault();
                e.stopPropagation();
                mic.cancel();
                return;
              }
              if (e.key === 'Escape' && asking) {
                e.preventDefault();
                e.stopPropagation();
                void stop();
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
          <div className="flex items-center gap-1.5">
            {voice?.consented && canDictate && !talk.on() && (
              <MicButton listening={mic.listening} onClick={mic.toggle} />
            )}
            {voice?.consented && canDictate && canSpeak && (
              <TalkButton
                on={talk.phase !== 'off'}
                onClick={talk.phase !== 'off' ? talk.stop : talk.start}
              />
            )}
            <span className="flex-1" />
            {asking ? (
              <button
                type="submit"
                {...buttonProps({}, 'h-11 w-11 p-0')}
                disabled={stopping}
                aria-label="Stop"
                title="Stop"
              >
                <Square size={16} aria-hidden="true" fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                {...buttonProps({}, 'h-11 w-11 p-0')}
                disabled={!text.trim()}
                aria-label="Send"
                title="Send"
              >
                <ArrowUp size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          <TalkBar talk={talk} heard={mic.interim} />
        </form>
      )}
      {/* Typing is not the only way (WI-142): where the browser can listen, say so once. */}
      {voice && !voice.consented && canDictate && !capped && (
        <p className="m-0 text-[13px] text-meta">
          Speak instead of typing:{' '}
          <Link href="/settings#rumi-voice" prefetch={false} {...linkProps()}>
            turn on Voice
          </Link>
          .
        </p>
      )}
      {talk.phase === 'off' &&
        (mic.listening || mic.interim || mic.error || reader.speaking) && (
          <p
            className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-meta"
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
      {near && !capped && <p className="m-0 text-[12px] text-meta">{budget}</p>}
    </section>
  );
}
