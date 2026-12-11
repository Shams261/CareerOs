import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { shortDate, dayKey } from '@/lib/time';
import { aiCheckAction, aiEnabledAction, aiLimitAction } from './actions';
import {
  budgetLine,
  dollars,
  LIMIT_CHOICES,
  MODEL_LABEL,
  PROVIDER_LABEL,
} from './domain';
import type { aiState } from './service';
import {
  CHECK,
  FORM_MESSAGE,
  STATUS_LINE,
  CHOICE,
  CHIPS,
  ui,
} from '@/components/ui/classes';

type State = Awaited<ReturnType<typeof aiState>>;

/** The Settings row's line: "On · US$0.12 used this month", with the owner's limit if set. */
export function aiContext(state: State) {
  if (!state.configured) return 'Not configured on this server';
  if (state.blocked) return `Unavailable · ${state.blocked}`;
  return `${state.enabled ? 'On' : 'Off'} · ${budgetLine(state.spent, state.limit)}`;
}

/** The Grill Me panel in Settings (WI-031, ADR-022): the switch, the check and the rules. */
export function AiSettings({
  state,
  zone,
  cache = null,
}: {
  state: State;
  zone: string;
  /** WI-162 (Part 9.1): "62% of what Rumi read this month came from cache." */
  cache?: string | null;
}) {
  if (!state.configured)
    return (
      <p>
        Quiz me needs an OpenRouter key on the server (OPENROUTER_API_KEY).
        Without it, no AI control appears anywhere.
      </p>
    );
  return (
    <div className="grid gap-3.5">
      <p className={STATUS_LINE}>
        <span>
          {MODEL_LABEL} · {PROVIDER_LABEL}
        </span>
        <span>
          {budgetLine(state.spent, state.limit)} · resets{' '}
          {shortDate(state.resetDay)}
        </span>
        {cache && <span>{cache}</span>}
        <span>
          {state.checkedAt
            ? `Provider checked ${shortDate(dayKey(state.checkedAt, zone))}`
            : 'Provider not checked yet'}
        </span>
      </p>
      {state.blocked && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          Quiz me is off: {state.blocked}. It stays off until a check passes.
        </p>
      )}
      <LimitForm limit={state.limit} />
      <ActionForm action={aiEnabledAction} label="Quiz me switch">
        <label className={CHECK} data-ui="check">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={state.enabled}
          />
          Offer Quiz me on roadmap items
        </label>
        <Button variant="secondary" size="small">
          Save
        </Button>
      </ActionForm>
      <ActionForm action={aiCheckAction} label="Check the provider again">
        <Button variant="secondary" size="small">
          Check the provider again
        </Button>
      </ActionForm>
      <ul className="m-0 list-disc pl-[18px] text-[14px] text-ink-2">
        <li>
          Only the title, scope, “done when” and reference names you tick are
          sent. Your notes never are.
        </li>
        <li>One endpoint, with no fallback to another provider.</li>
        <li>No prompt or answer is stored; only the cards you keep.</li>
      </ul>
    </div>
  );
}

const limitLabel = (l: number | null) =>
  l === null ? 'No limit' : dollars(l).replace('.00', '');
// A limit as a chip: a pill with its radio inside, teal once chosen.
const CHIP = ui(
  CHOICE,
  'inline-flex w-auto flex-none gap-2 rounded-[999px] px-3 py-1.5 text-[14px] whitespace-nowrap has-[input:checked]:border-primary has-[input:checked]:bg-primary-soft has-[input:checked]:font-semibold has-[input:checked]:text-primary',
);
const CHIP_RADIO = 'h-3.5 min-h-0 w-3.5 flex-none';

/**
 * The owner's monthly AI limit (WI-114): No limit by default, a few common amounts, or any
 * amount. It only stops new AI calls for the rest of the month; nothing else depends on it.
 */
function LimitForm({ limit }: { limit: number | null }) {
  const isChoice = LIMIT_CHOICES.includes(limit);
  return (
    <ActionForm action={aiLimitAction} label="Monthly AI limit">
      <fieldset className={ui(CHIPS, 'items-center')}>
        <legend>Monthly AI limit</legend>
        {LIMIT_CHOICES.map((l) => (
          <label key={String(l)} className={CHIP}>
            <input
              className={CHIP_RADIO}
              type="radio"
              name="limit"
              value={l === null ? 'none' : String(l / 1e6)}
              defaultChecked={l === limit}
            />
            {limitLabel(l)}
          </label>
        ))}
        <label className={CHIP}>
          <input
            className={CHIP_RADIO}
            type="radio"
            name="limit"
            value="other"
            defaultChecked={!isChoice}
          />
          Other
        </label>
        <label className="inline-flex items-center gap-1.5 text-[14px] text-ink-2">
          <span>US$</span>
          <input
            className="h-[34px] min-h-0 w-24 px-2.5 py-1"
            // WI-164: no min or max here. The browser checked this box even with "No limit"
            // chosen, so a stray number refused every other choice; the server names the range.
            type="text"
            name="amount"
            inputMode="decimal"
            aria-label="Other monthly limit in US dollars"
            defaultValue={!isChoice && limit !== null ? limit / 1e6 : undefined}
          />
        </label>
      </fieldset>
      <Button variant="secondary" size="small">
        Save limit
      </Button>
    </ActionForm>
  );
}
