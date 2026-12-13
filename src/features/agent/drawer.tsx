'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SquarePen, X } from 'lucide-react';
import { RumiChat } from './chat';
import { STUDY_EVENT, type StudyRequest } from '@/lib/rumi';
import { shownTitle } from '@/lib/item-href';
import { drawerStartAction, pageAboutAction } from './actions';
import type { About } from './page-domain';
import { linkProps } from '@/components/ui/button-class';
import { AGENT_NAME } from '@/features/agent/constants';
import { RumiMark } from './mark';
import { RumiButton } from './rumi-button';
import { BUTTON_EVENT, type ButtonPref } from './button-pref';
import {
  ASK_EVENT,
  ASK_ITEM_KEY,
  ASK_KEY,
  DRAWER_FLAG,
  OPEN_RUMI_EVENT,
  PREFILL_EVENT,
  PREFILL_KEY,
  RUMI_KEY_LABEL,
  isRumiKey,
} from './events';
import { buttonProps } from '@/components/ui/button-class';

/**
 * Pages where the round button would repeat or interrupt: Rumi's own page, Focus (the one
 * screen kept free of everything else), and the signed-out pages.
 */
const HIDDEN = ['/rumi', '/focus', '/login', '/privacy'];
const hiddenOn = (path: string) =>
  HIDDEN.some((p) => path === p || path.startsWith(`${p}/`));
/** The owner's date for the plan cards' "Today"; the device's clock is the owner's. */
const localToday = () => new Intl.DateTimeFormat('en-CA').format(new Date());
const noSubscribe = () => () => {};
type Start = NonNullable<Awaited<ReturnType<typeof drawerStartAction>>>;
/** What a drawer that could not read its start opens on: a new conversation. */
const EMPTY_START: Start = {
  conversation: null,
  budget: '',
  nearCap: false,
  capped: null,
  about: null,
};
/** The focusable controls inside the drawer, for its focus trap on a phone. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
// A sheet above the round button, in its corner; on a phone the whole width above the bar.
const DRAWER =
  'fixed right-6 bottom-[88px] z-30 flex max-h-[min(680px,calc(100vh-120px))] w-[min(440px,calc(100vw-48px))] flex-col overflow-hidden rounded-lg border-2 border-outline bg-surface [box-shadow:var(--shadow-md)] data-[side=left]:right-auto data-[side=left]:left-[272px] phone:right-0 phone:bottom-[calc(64px+env(safe-area-inset-bottom))] phone:left-0 phone:max-h-[calc(100vh-140px)] phone:w-full phone:rounded-b-none phone:data-[side=left]:left-0 [&[hidden]]:hidden';

/**
 * Rumi from any page (WI-060): a round button at the bottom right opens a chat drawer beside
 * the page, which stays as it is. The chat is the same one as /rumi, kept while the tab lives,
 * so closing and reopening continues the conversation. Esc closes it. Since WI-162 it opens on
 * the conversation updated last today (else a new one), always offers History and New
 * conversation, says what record the page shows ("About: …", with × to drop it), shows a dot
 * on the button while an answer is written with the drawer closed, and on a phone, where it
 * covers the page, keeps the focus inside. Since WI-111 the button
 * carries Rumi's mark and shows on a desktop too, and ⌘/ (Ctrl+/) opens or closes the drawer
 * from any page that has it; on the Rumi page the key goes to the composer. Since WI-115 the
 * button is `RumiButton` (hide, drag to a corner, fold to the edge); with it hidden the
 * drawer still opens from the sidebar's hand-overs, ⌘/ and ⌘K.
 */
export function RumiDrawer({
  button: initialButton,
  sees,
}: {
  button: ButtonPref;
  /** WI-153: what Rumi reads, naming only the areas that are on. */
  sees?: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // WI-115: shown or hidden, and which corner; the server read it from the cookie.
  const [pref, setPref] = useState(initialButton);
  useEffect(() => {
    const onPref = (e: Event) => setPref((e as CustomEvent<ButtonPref>).detail);
    window.addEventListener(BUTTON_EVENT, onPref);
    return () => window.removeEventListener(BUTTON_EVENT, onPref);
  }, []);
  // Mounted on first open and kept, so the conversation survives closing the drawer.
  const [started, setStarted] = useState(false);
  // WI-162: what it opens on, read once on the first open; New conversation starts afresh.
  const [start, setStart] = useState<Start | null>(null);
  const [chat, setChat] = useState(0);
  const [busy, setBusy] = useState(false);
  // The record the page shows, and whether the owner dropped it for this conversation.
  const [about, setAbout] = useState<About | null>(null);
  const [dropped, setDropped] = useState(false);
  // WI-144: Grill me or Read it to me from a roadmap item, shown as a card in the chat.
  const [study, setStudy] = useState<StudyRequest | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const hidden = hiddenOn(path);
  useEffect(() => {
    if (hidden) return;
    const onStudy = (e: Event) => {
      const request = (e as CustomEvent<StudyRequest>).detail;
      setStarted(true);
      setOpen(true);
      // Explain it is a short question naming the item, whose scope goes as data (WI-162);
      // the tools are a card.
      if (request.kind === 'explain') {
        try {
          sessionStorage.setItem(
            ASK_KEY,
            `Explain: ${shownTitle(request.item.title)}`,
          );
          sessionStorage.setItem(ASK_ITEM_KEY, request.item.id);
        } catch {
          return;
        }
        setTimeout(() => window.dispatchEvent(new Event(ASK_EVENT)), 0);
        return;
      }
      setStudy(request);
    };
    window.addEventListener(STUDY_EVENT, onStudy);
    return () => window.removeEventListener(STUDY_EVENT, onStudy);
  }, [hidden]);
  // The device decides the key's name; the server render uses the general one.
  const keyLabel = useSyncExternalStore(
    noSubscribe,
    () =>
      /Mac|iPhone|iPad/.test(navigator.userAgent)
        ? RUMI_KEY_LABEL.mac
        : RUMI_KEY_LABEL.other,
    () => RUMI_KEY_LABEL.other,
  );

  // ⌘/ (Ctrl+/) from anywhere: the drawer opens or closes; on the Rumi page, the composer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isRumiKey(e)) return;
      if (path === '/rumi' || path.startsWith('/rumi/')) {
        e.preventDefault();
        document.querySelector<HTMLTextAreaElement>('#rumi-input')?.focus();
        return;
      }
      if (hidden) return;
      e.preventDefault();
      setStarted(true);
      setOpen(!open);
      if (open) button.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hidden, path, open]);

  useEffect(() => {
    if (hidden) return;
    document.body.dataset[DRAWER_FLAG] = 'on';
    const show = () => {
      setStarted(true);
      setOpen(true);
      // A question handed over while the chat is already mounted.
      setTimeout(() => {
        try {
          if (sessionStorage.getItem(ASK_KEY))
            window.dispatchEvent(new Event(ASK_EVENT));
          if (sessionStorage.getItem(PREFILL_KEY))
            window.dispatchEvent(new Event(PREFILL_EVENT));
        } catch {
          /* storage unavailable: nothing to take */
        }
      }, 0);
    };
    window.addEventListener(OPEN_RUMI_EVENT, show);
    return () => {
      delete document.body.dataset[DRAWER_FLAG];
      window.removeEventListener(OPEN_RUMI_EVENT, show);
    };
  }, [hidden]);

  // The first open reads what to open on (WI-162); a failed read opens a new conversation.
  useEffect(() => {
    if (!started || start) return;
    let live = true;
    drawerStartAction(path)
      .catch(() => null)
      .then((s) => {
        if (!live) return;
        setStart(s ?? EMPTY_START);
        setAbout(s?.about ?? null);
      });
    return () => {
      live = false;
    };
    // The page it starts on is read once; later pages update the About line below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, start]);
  // A new page names its own record, and the owner's × no longer applies.
  const seenPath = useRef(path);
  useEffect(() => {
    if (!start || seenPath.current === path) return;
    seenPath.current = path;
    setDropped(false);
    let live = true;
    pageAboutAction(path)
      .catch(() => null)
      .then((a) => {
        if (live) setAbout(a);
      });
    return () => {
      live = false;
    };
  }, [path, start]);

  // A reply read aloud stops when the drawer closes (WI-104).
  useEffect(() => {
    if (!open && typeof window !== 'undefined' && 'speechSynthesis' in window)
      window.speechSynthesis.cancel();
  }, [open]);
  // The composer takes the keys once the chat is drawn (its start is read on the first open).
  useEffect(() => {
    if (open && start)
      panel.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }, [open, start]);
  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      button.current?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      close();
    };
    // WI-144: with the focus on the page behind, Escape closes the drawer first and only it,
    // so an open roadmap item stays open. From inside the drawer the composer may take the key
    // first (it drops what the microphone heard), so that case keeps the bubbling listener.
    const onKeyFirst = (e: KeyboardEvent) => {
      // WI-162 (UX-18): on a phone the drawer covers the page, so Tab stays inside it.
      if (
        e.key === 'Tab' &&
        panel.current &&
        window.matchMedia('(max-width: 700px)').matches
      ) {
        const items = [
          ...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ].filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items.at(-1);
        const at = document.activeElement;
        if (!first || !last) return;
        if (!panel.current.contains(at)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && at === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && at === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (panel.current?.contains(e.target as Node)) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKeyFirst, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKeyFirst, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // On a phone the drawer covers the page: it is a modal there (WI-162, UX-18).
  const phone = useSyncExternalStore(
    (cb) => {
      const q = window.matchMedia('(max-width: 700px)');
      q.addEventListener('change', cb);
      return () => q.removeEventListener('change', cb);
    },
    () => window.matchMedia('(max-width: 700px)').matches,
    () => false,
  );
  if (hidden) return null;
  return (
    <>
      {pref.shown && (
        <RumiButton
          open={open}
          onToggle={() => {
            setStarted(true);
            setOpen((o) => !o);
          }}
          keyLabel={keyLabel}
          pref={pref}
          buttonRef={button}
          busy={busy && !open}
        />
      )}
      {started && (
        <div
          ref={panel}
          id="rumi-drawer"
          className={DRAWER}
          data-side={pref.side}
          role="dialog"
          aria-label={AGENT_NAME}
          aria-modal={phone || undefined}
          hidden={!open}
        >
          <div className="flex items-center gap-2 border-b border-b-divider px-4 py-2.5">
            <h2 className="m-0 mr-auto flex items-center gap-2 text-[17px]">
              <RumiMark size={26} />
              {AGENT_NAME}
            </h2>
            <Link
              href="/rumi"
              prefetch={false}
              {...linkProps(
                'inline-flex min-h-6 items-center px-1 phone:min-h-11',
              )}
            >
              History
            </Link>
            <button
              type="button"
              {...buttonProps(
                { variant: 'secondary', size: 'small' },
                'w-9 p-0 phone:size-11',
              )}
              aria-label="New conversation"
              title="New conversation"
              onClick={() => {
                setStart((s) => ({
                  ...(s ?? EMPTY_START),
                  conversation: null,
                }));
                setChat((n) => n + 1);
                setDropped(false);
              }}
            >
              <SquarePen size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              {...buttonProps(
                { variant: 'secondary', size: 'small' },
                'phone:min-h-11',
              )}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" /> Close
            </button>
          </div>
          {start ? (
            <RumiChat
              key={`${start.conversation?.id ?? 'new'}-${chat}`}
              conversationId={start.conversation?.id ?? null}
              title={start.conversation?.title ?? null}
              initial={start.conversation?.messages ?? []}
              budget={start.budget}
              nearCap={start.nearCap}
              capped={start.capped}
              today={localToday()}
              page={dropped ? null : path}
              about={dropped ? null : about}
              onDropAbout={() => setDropped(true)}
              sees={sees}
              drawer
              study={study}
              onStudyClose={() => setStudy(null)}
              onBusy={setBusy}
            />
          ) : (
            <p className="m-0 px-4 py-6 text-[14px] text-ink-2" role="status">
              Opening…
            </p>
          )}
        </div>
      )}
    </>
  );
}
