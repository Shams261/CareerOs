'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { publishToast } from '@/components/toast';
import { RumiMark } from './mark';
import { AGENT_NAME } from '@/features/agent/constants';
import {
  DRAG_SLOP,
  saveButtonPref,
  sideFor,
  COVERED,
  tucked,
  type ButtonPref,
} from './button-pref';

/** A press held this long on a touch screen shows the × (WI-115). */
const LONG_PRESS_MS = 550;

// The corner it sits in (the left one clears the sidebar; a phone has none), above the phone's
// bar; folded small while the page scrolls or a pose shows, whole again under the pointer; gone
// on a phone while the sheet is; gone while a side panel or a modal is open, and beside Focus's
// card (Focus and the drawer never share the screen).
const WRAP =
  'group/wrap fixed right-6 bottom-6 z-30 touch-none data-[dragging=true]:cursor-grabbing data-[side=left]:right-auto data-[side=left]:left-[272px] data-[tucked=true]:origin-[100%_100%] data-[tucked=true]:[transform:scale(0.55)] data-[tucked=true]:opacity-85 data-[tucked=true]:data-[side=left]:origin-[0_100%] data-[tucked=true]:hover:[transform:none] data-[tucked=true]:hover:opacity-100 data-[tucked=true]:focus-within:[transform:none] data-[tucked=true]:focus-within:opacity-100 motion-safe:[&:not([data-dragging=true])]:[transition:transform_220ms_ease,opacity_220ms_ease] phone:right-4 phone:bottom-[calc(76px+env(safe-area-inset-bottom))] phone:has-[[aria-expanded=true]]:hidden phone:data-[side=left]:right-auto phone:data-[side=left]:left-4 [[data-ui~=shell]:has([data-ui~=focus-card])_&]:hidden [html[data-panel-open]_&]:hidden';
// The button is the mascot itself, with nothing drawn around it.
const FAB =
  'group/fab relative inline-grid h-[60px] w-[60px] cursor-pointer place-items-center rounded-[50%] [border:0] bg-transparent p-0 focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:outline-offset-[3px]';
// A soft shadow under the head, which tips a little under the pointer.
const FAB_MARK =
  '[filter:drop-shadow(0_6px_12px_rgb(27_26_22/0.26))] motion-safe:[transition:transform_180ms_ease] motion-safe:group-hover/fab:[transform:translateY(-2px)_rotate(-4deg)]';
// The × that hides the button: shown under the pointer, on keyboard focus or after a long press.
const HIDE =
  'pointer-events-none absolute -top-1.5 -left-1.5 z-[2] grid h-6 w-6 cursor-pointer place-items-center rounded-[50%] border border-border-strong bg-surface p-0 text-ink-2 opacity-0 [box-shadow:var(--shadow-sm)] group-hover/wrap:pointer-events-auto group-hover/wrap:opacity-100 group-focus-within/wrap:pointer-events-auto group-focus-within/wrap:opacity-100 group-data-[reveal=true]/wrap:pointer-events-auto group-data-[reveal=true]/wrap:opacity-100 group-data-[side=left]/wrap:-right-1.5 group-data-[side=left]/wrap:left-auto focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:outline-offset-2 motion-safe:[transition:opacity_140ms_ease]';

/**
 * The round Rumi button (WI-115): Rumi's head in a corner of every page. The owner can hide it
 * from its own ×, drag it to the other corner, or switch it in Settings; it folds small into
 * its corner while the page scrolls down or while one of Rumi's poses is in view, so one Rumi
 * shows at a time and less of any row stays covered. The happy head loads on first hover.
 */
export function RumiButton({
  open,
  onToggle,
  keyLabel,
  pref,
  buttonRef,
  busy = false,
}: {
  open: boolean;
  onToggle: () => void;
  keyLabel: string;
  pref: ButtonPref;
  buttonRef: RefObject<HTMLButtonElement | null>;
  /** WI-162 (audit U): an answer is being written while the drawer is closed. */
  busy?: boolean;
}) {
  const path = usePathname();
  const [hovered, setHovered] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [isTucked, setTucked] = useState(false);
  const press = useRef<{
    x: number;
    y: number;
    moved: boolean;
    timer?: ReturnType<typeof setTimeout>;
  } | null>(null);
  const swallowClick = useRef(false);

  // Fold to the edge while scrolling down, or while a pose of Rumi is on screen.
  useEffect(() => {
    let lastY = window.scrollY;
    let down = false;
    let covers = false;
    const visible = new Set<Element>();
    const update = () =>
      setTucked(
        tucked({
          scrollingDown: down,
          scrollY: window.scrollY,
          poseInView: visible.size > 0,
          coversPage: covers,
        }),
      );
    // WI-174 (the walk-through): at rest on a phone the head sat on a row's Move and on a
    // label. Once the page is still, it looks under its whole size and folds into its corner
    // when something to press or read is there.
    const wrap = document.querySelector<HTMLElement>('[data-rumi=button]');
    const look = () => {
      const box = wrap?.getBoundingClientRect();
      if (!wrap || !box || !box.width) return;
      // Its unfolded size, whatever it shows now: it folds toward its bottom corner.
      const w = wrap.offsetWidth,
        h = wrap.offsetHeight,
        left = wrap.dataset.side === 'left' ? box.left : box.right - w,
        top = box.bottom - h,
        pad = 6;
      const points = [
        [left + w / 2, top + h / 2],
        [left + pad, top + pad],
        [left + w - pad, top + pad],
        [left + pad, top + h - pad],
        [left + w / 2, top + pad],
      ];
      covers = points.some(([x, y]) =>
        document
          .elementsFromPoint(x, y)
          .some((el) => !wrap.contains(el) && el.matches(COVERED)),
      );
      update();
    };
    let still: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(still);
      still = setTimeout(look, 180);
    };
    const onScroll = () => {
      settle();
      const y = window.scrollY;
      if (Math.abs(y - lastY) < 6) return;
      down = y > lastY;
      lastY = y;
      update();
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) visible.add(e.target);
          else visible.delete(e.target);
        update();
      },
      { threshold: 0.35 },
    );
    const main = document.getElementById('main');
    const scan = () =>
      main?.querySelectorAll('[data-pose]').forEach((el) => io.observe(el));
    let pending: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(pending);
      pending = setTimeout(() => {
        scan();
        look();
      }, 300);
    };
    scan();
    // The head unfolds first, then looks (its full size is what covers).
    setTimeout(look, 400);
    const mo = new MutationObserver(later);
    if (main) mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', settle);
    return () => {
      clearTimeout(pending);
      clearTimeout(still);
      window.removeEventListener('resize', settle);
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', onScroll);
      visible.clear();
    };
  }, [path]);

  const hide = () => {
    saveButtonPref({ ...pref, shown: false });
    publishToast(
      `${AGENT_NAME} button hidden. The sidebar and ${keyLabel} still open ${AGENT_NAME}; Settings brings the button back.`,
      'info',
      { label: 'Undo', run: () => saveButtonPref({ ...pref, shown: true }) },
    );
  };

  return (
    <div
      className={WRAP}
      data-rumi="button"
      data-side={pref.side}
      data-tucked={!open && !drag && isTucked ? 'true' : undefined}
      data-reveal={reveal ? 'true' : undefined}
      data-dragging={drag ? 'true' : undefined}
      style={
        drag
          ? {
              left: drag.x - 30,
              top: drag.y - 30,
              right: 'auto',
              bottom: 'auto',
            }
          : undefined
      }
      onPointerEnter={() => setHovered(true)}
    >
      <button
        ref={buttonRef}
        type="button"
        className={FAB}
        aria-label={
          open
            ? `Close ${AGENT_NAME}`
            : busy
              ? `Open ${AGENT_NAME}, answering`
              : `Open ${AGENT_NAME}`
        }
        aria-expanded={open}
        aria-controls="rumi-drawer"
        title={
          open
            ? `Close ${AGENT_NAME}`
            : `Open ${AGENT_NAME} · ${keyLabel} · drag to move`
        }
        onFocus={() => setHovered(true)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          press.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType === 'touch')
            press.current.timer = setTimeout(() => {
              setReveal(true);
              swallowClick.current = true;
              setTimeout(() => setReveal(false), 4000);
            }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p) return;
          if (
            !p.moved &&
            Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_SLOP
          ) {
            p.moved = true;
            clearTimeout(p.timer);
          }
          if (p.moved) setDrag({ x: e.clientX, y: e.clientY });
        }}
        onPointerUp={(e) => {
          const p = press.current;
          press.current = null;
          if (!p) return;
          clearTimeout(p.timer);
          if (p.moved) {
            swallowClick.current = true;
            setDrag(null);
            saveButtonPref({
              ...pref,
              side: sideFor(e.clientX, window.innerWidth),
            });
          }
        }}
        onPointerCancel={() => {
          clearTimeout(press.current?.timer);
          press.current = null;
          setDrag(null);
        }}
        onClick={() => {
          if (swallowClick.current) {
            swallowClick.current = false;
            return;
          }
          onToggle();
        }}
      >
        <RumiMark
          size={60}
          closed={open}
          happy={hovered}
          className={FAB_MARK}
        />
        {busy && (
          <span
            aria-hidden="true"
            data-ui="rumi-busy"
            className="absolute top-1 right-1 size-3 rounded-pill border-2 border-surface bg-primary motion-safe:animate-pulse"
          />
        )}
      </button>
      {!open && (
        <button
          type="button"
          className={HIDE}
          aria-label={`Hide the ${AGENT_NAME} button`}
          title={`Hide the ${AGENT_NAME} button`}
          onClick={hide}
        >
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
