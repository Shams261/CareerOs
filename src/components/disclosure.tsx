'use client';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { hasDraft, subscribeDrafts } from './drafts';
import { buttonProps } from '@/components/ui/button-class';
import {
  DISCLOSURE_LINK,
  DISCLOSURE_CHEVRON,
  DISCLOSURE_PANEL,
  ui,
} from '@/components/ui/classes';

type Variant = 'primary' | 'secondary' | 'link';
export const DisclosureContext = createContext<{ close: () => void } | null>(
  null,
);
/** The nearest Disclosure, so a form can close it after a successful save. */
export const useDisclosure = () => useContext(DisclosureContext);

/**
 * A real button that opens content in place. Replaces `<details>` for forms so the
 * primary action on a page is visible and keyboard users land on the first field.
 */
export function Disclosure({
  label,
  children,
  variant = 'secondary',
  defaultOpen = false,
  className = '',
  shortcut,
  draft,
  srLabel,
}: {
  label: string;
  children: ReactNode;
  variant?: Variant;
  defaultOpen?: boolean;
  className?: string;
  /** A `data-shortcut` name so a keyboard shortcut can press this trigger. */
  shortcut?: string;
  /** The form inside keeps a draft under this key: the panel opens while one exists. */
  draft?: string;
  /** A fuller name for assistive tech when the visible label is just "Edit". */
  srLabel?: string;
}) {
  const kept = useSyncExternalStore(
    subscribeDrafts,
    () => (draft ? hasDraft(draft) : false),
    () => false,
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (defaultOpen || kept);
  const setOpen = (next: boolean) => setChosen(next);
  const [userOpened, setUserOpened] = useState(false);
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !userOpened) return;
    panel.current
      ?.querySelector<HTMLElement>(
        'input:not([type=hidden]), select, textarea, button',
      )
      ?.focus();
  }, [open, userOpened]);
  return (
    <div
      className={className || undefined}
      data-ui={variant === 'link' ? 'disclosure is-link' : 'disclosure'}
    >
      <button
        type="button"
        {...(variant === 'link'
          ? { className: DISCLOSURE_LINK }
          : buttonProps(
              { variant: variant === 'secondary' ? 'secondary' : 'primary' },
              'look:gap-2',
            ))}
        aria-expanded={open}
        aria-controls={id}
        aria-label={srLabel}
        data-shortcut={shortcut}
        onClick={() => {
          setUserOpened(true);
          setOpen(!open);
        }}
      >
        {label}
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={DISCLOSURE_CHEVRON}
        />
      </button>
      {open && (
        <div
          id={id}
          ref={panel}
          // Under a link it opens a little closer.
          className={ui(DISCLOSURE_PANEL, variant === 'link' && 'look:mt-2')}
          data-ui="disclosure-panel"
        >
          <DisclosureContext.Provider value={{ close: () => setOpen(false) }}>
            {children}
          </DisclosureContext.Provider>
        </div>
      )}
    </div>
  );
}
