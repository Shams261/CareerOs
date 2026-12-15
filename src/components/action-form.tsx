'use client';
import { closePanel } from '@/components/side-panel';
import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Check } from 'lucide-react';
import { publishToast } from './toast';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { ActionState } from '@/lib/action-state';
import { callAction } from './action-call';
import { undoAction } from '@/features/undo/actions';
import { publishFeedback } from './feedback-channel';
import { Button } from '@/components/ui/button';
import { useDisclosure } from './disclosure';
import { startProgress, stopProgress } from './progress-bar-top';
import {
  applyDraft,
  clearDraft,
  hasDraft,
  readDraft,
  serializeForm,
  subscribeDrafts,
  writeDraft,
} from './drafts';
import { linkProps } from '@/components/ui/button-class';
import {
  FORM_MESSAGE,
  FORM_SUCCESS,
  PREVIEW,
  UNDO_LINK,
  UNDO_RESULT,
  ui,
} from '@/components/ui/classes';

/** A field the browser refused is ringed in red until the next try. */
const INVALID =
  'look:[&_[data-invalid]]:!border-danger look:[&_[data-invalid]]:[box-shadow:0_0_0_3px_var(--danger-soft)]';

/** How long a success message stays beside the button before it clears. */
export const SUCCESS_VISIBLE_MS = 3000;
/** A message that offers Undo stays longer, so the way back is never a race. */
export const UNDO_VISIBLE_MS = 8000;

/** The form's last result, for a field that shows only after a certain refusal (WI-070). */
const FormResult = createContext<ActionState | null>(null);
export const useFormResult = () => useContext(FormResult);

export function ActionForm({
  action,
  children,
  className = '',
  label,
  resetOnSuccess = false,
  broadcast,
  closeOnSuccess = false,
  closePanelOnSuccess = false,
  onSuccess,
  onPending,
  onSettled,
  draft,
  toast = false,
  previewTitle = 'Review affected goals',
  quiet = false,
  id,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  label?: string;
  resetOnSuccess?: boolean;
  /**
   * A `FeedbackOutlet` channel. The success message (and Undo) is shown there instead of
   * inside this form, so it survives when the row holding the form disappears.
   */
  broadcast?: string;
  /** Close the surrounding Disclosure after a successful save (pair with `broadcast`). */
  closeOnSuccess?: boolean;
  /** Close the open side panel or modal after a successful save (WI-096). */
  closePanelOnSuccess?: boolean;
  /** Called after a successful save, for client state the DOM reset cannot touch. */
  onSuccess?: () => void;
  /** Called with the submitted data before the action runs: flip the row optimistically. */
  onPending?: (form: FormData) => void;
  /** Called with the result: reconcile an optimistic flip (revert when `ok` is false). */
  onSettled?: (result: ActionState) => void;
  /**
   * Keep what is typed in this browser tab under this key until it is saved or discarded,
   * so Back, a refresh or a closed panel never loses it (WI-018).
   */
  draft?: string;
  /** A refusal shows as a toast at the foot of the screen, not beside the button (WI-080). */
  toast?: boolean;
  /** The heading over a previewed change's lines (WI-164: a timezone moves days, not goals). */
  previewTitle?: string;
  /** WI-165: a switch that worked says nothing (the switch itself shows it); a refusal still shows. */
  quiet?: boolean;
  /**
   * The form's id, so fields placed elsewhere on the page can belong to it through their
   * `form` attribute (WI-157: Close the week's two questions sit above its button).
   */
  id?: string;
}) {
  const disclosure = useDisclosure();
  const [state, dispatch, pending] = useActionState(
    async (previous: ActionState, form: FormData) => {
      // A press that never reaches the server says so here, never on the error page (WI-154).
      const result = await callAction(action, previous, form);
      // Published before React commits the refreshed page, which may unmount this form.
      if (broadcast && result.ok && result.message && !result.preview)
        publishFeedback(broadcast, result);
      if (result.ok && !result.preview) {
        if (draft) clearDraft(draft);
        onSuccess?.();
        if (closeOnSuccess) disclosure?.close();
        if (closePanelOnSuccess) closePanel();
      }
      if (toast && !result.ok && result.message && !result.preview)
        publishToast(result.message);
      onSettled?.(result);
      return result;
    },
    { message: '' },
  );
  // The first field the browser refused: shown as an inline message instead of its bubble.
  const [invalid, setInvalid] = useState<string | null>(null);
  const burst = useRef(false);
  // The result whose success message has already faded out.
  const [faded, setFaded] = useState<ActionState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitter = useRef<HTMLElement | null>(null);
  // A kept draft lands in the fields once, after hydration; the line below says so.
  const kept = useSyncExternalStore(
    subscribeDrafts,
    () => (draft ? hasDraft(draft) : false),
    () => false,
  );
  useEffect(() => {
    if (!draft || !formRef.current) return;
    const data = readDraft(draft);
    if (data) applyDraft(formRef.current, data);
  }, [draft]);
  const keep = (form: HTMLFormElement) => {
    if (!draft) return;
    const { data, dirty } = serializeForm(form);
    if (dirty) writeDraft(draft, data);
    else clearDraft(draft);
  };
  // Clear inputs after a save while keeping the form mounted so its confirmation stays visible.
  // Hidden inputs keep the fresh values rendered by the revalidated page (for example requestId).
  useEffect(() => {
    if (resetOnSuccess && state.ok) formRef.current?.reset();
  }, [state, resetOnSuccess]);
  // Success clears itself after a moment; problems and previews stay until the next attempt.
  useEffect(() => {
    if (!state.message || !state.ok || state.preview) return;
    const timer = setTimeout(
      () => setFaded(state),
      state.undo || state.link ? UNDO_VISIBLE_MS : SUCCESS_VISIBLE_MS,
    );
    return () => clearTimeout(timer);
  }, [state]);
  const shown =
    state.message &&
    faded !== state &&
    !(broadcast && state.ok) &&
    !(quiet && state.ok && !state.preview) &&
    !(toast && !state.ok && !state.preview)
      ? state
      : null;
  // The top progress bar runs while the action is on its way (also across a redirect).
  useEffect(() => {
    if (!pending) return;
    startProgress();
    return () => stopProgress();
  }, [pending]);
  // The button that was pressed shows the pending state; the others only disable.
  useEffect(() => {
    const el = submitter.current;
    if (!el) return;
    if (pending) el.setAttribute('aria-busy', 'true');
    else {
      el.removeAttribute('aria-busy');
      // The disabled fieldset dropped focus to the body; put it back where it was.
      if (el.isConnected && document.activeElement === document.body)
        el.focus();
      submitter.current = null;
    }
  }, [pending]);
  return (
    <form
      ref={formRef}
      id={id}
      // Before hydration a press would send the form natively: as a POST its fields never
      // land in the address, and the page only reloads with nothing saved (WI-154).
      method="post"
      aria-label={label}
      className={ui(INVALID, className)}
      onSubmit={(event) => {
        event.preventDefault();
        setInvalid(null);
        event.currentTarget
          .querySelectorAll('[data-invalid]')
          .forEach((el) => el.removeAttribute('data-invalid'));
        const button = (event.nativeEvent as SubmitEvent).submitter;
        submitter.current = button;
        const form = new FormData(event.currentTarget, button);
        onPending?.(form);
        startTransition(() => dispatch(form));
      }}
      onChange={(event) => keep(event.currentTarget)}
      onInvalidCapture={(event) => {
        // One message for the first refused field; the field itself is focused and marked.
        event.preventDefault();
        if (burst.current) return;
        burst.current = true;
        setTimeout(() => {
          burst.current = false;
        }, 0);
        const el = event.target as HTMLInputElement;
        event.currentTarget
          .querySelectorAll('[data-invalid]')
          .forEach((n) => n.removeAttribute('data-invalid'));
        el.setAttribute('data-invalid', '');
        el.focus();
        setInvalid(requiredMessage(el));
      }}
    >
      <fieldset disabled={pending} className="min-w-0">
        <input type="hidden" name="token" value={state.token ?? ''} />
        <FormResult.Provider value={state}>{children}</FormResult.Provider>
        {state.preview && (
          <div className={PREVIEW}>
            <strong>{previewTitle}</strong>
            <ul>
              {state.preview.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <Button className="mt-3" type="submit">
              Confirm these changes
            </Button>
          </div>
        )}
      </fieldset>
      {pending && (
        <p className="sr-only" role="status">
          Saving…
        </p>
      )}
      {draft && kept && !pending && (
        <p className="look:mx-0 look:mt-2.5 look:mb-0 look:text-[13px] look:text-meta">
          Draft kept on this device.
          <button
            type="button"
            className={ui(UNDO_LINK, 'look:font-semibold look:text-primary')}
            onClick={() => {
              clearDraft(draft);
              formRef.current?.reset();
            }}
          >
            Discard
          </button>
        </p>
      )}
      {invalid && !pending && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="alert">
          {invalid}
        </p>
      )}
      {shown?.message && !pending && (
        <p
          className={shown.ok ? FORM_SUCCESS : FORM_MESSAGE}
          data-ui={shown.ok ? 'form-success' : 'form-message'}
          role={shown.ok ? 'status' : 'alert'}
        >
          {shown.ok && <Check size={14} aria-hidden="true" />}
          {shown.message}
          {shown.ok && shown.link && (
            <Link prefetch={false} {...linkProps()} href={shown.link.href}>
              {shown.link.label}
            </Link>
          )}
          {shown.ok && shown.undo && (
            <UndoButton undo={shown.undo} onDone={() => setFaded(shown)} />
          )}
        </p>
      )}
    </form>
  );
}

/** "Role is required." from the field's label, or the fieldset's legend for a choice. */
function requiredMessage(el: HTMLInputElement) {
  const legend =
    el.type === 'radio'
      ? el.closest('fieldset')?.querySelector('legend')?.textContent?.trim()
      : null;
  if (legend) return `Answer “${legend}” first.`;
  const label = el.labels?.[0];
  // The label's own words, without the control it wraps (a select's options are text too).
  // WI-167 (T2-14): all of them, so 'Type “DISCONNECT” to confirm' keeps its middle.
  const own = label
    ? [...label.childNodes]
        .filter(
          (n) =>
            n.nodeType === Node.TEXT_NODE ||
            (n instanceof HTMLElement &&
              !n.matches('input, select, textarea, button, [role=status]')),
        )
        .map((n) => n.textContent ?? '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
    : '';
  const text =
    (own || null) ??
    el.getAttribute('aria-label') ??
    el.getAttribute('placeholder') ??
    'This field';
  const name = text.replace(/\s*\((optional|required)\)\s*$/i, '').trim();
  if (el.validity.valueMissing) return `${name} is required.`;
  // WI-166: the one time field says how a time is written (12-hour since WI-178).
  if (
    (el.validity.customError || el.validity.patternMismatch) &&
    el.matches('[data-ui~=time-field]')
  )
    return `${name}: type a time such as 9:30 AM.`;
  if (el.validity.typeMismatch || el.validity.patternMismatch)
    return `${name} does not look right.`;
  if (el.validity.rangeUnderflow || el.validity.rangeOverflow)
    return `${name} is out of range.`;
  return el.validationMessage || `${name} needs attention.`;
}

/** Reverses the action that produced the message; the page refreshes with the restored record. */
export function UndoButton({
  undo,
  onDone,
}: {
  undo: NonNullable<ActionState['undo']>;
  onDone: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  if (result) return <span className={UNDO_RESULT}>{result}</span>;
  return (
    <button
      type="button"
      className={UNDO_LINK}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await undoAction(undo.kind, undo.payload, undo.seal);
        setBusy(false);
        setResult(r.message);
        if (r.ok) {
          router.refresh();
          setTimeout(onDone, SUCCESS_VISIBLE_MS);
        }
      }}
    >
      {busy ? 'Undoing…' : (undo.label ?? 'Undo')}
    </button>
  );
}
