import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { ConfirmDelete } from '@/components/confirm-delete';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { shortDate } from '@/lib/time';
import {
  addMemoryAction,
  forgetRumiAction,
  memoryEnabledAction,
  removeMemoryAction,
  rumiStyleAction,
} from './actions';
import { RUMI_STYLES, type RumiStyle } from './domain';
import { AGENT_NAME } from '@/features/agent/constants';
import {
  KIND_LABELS,
  MEMORY,
  MEMORY_KINDS,
  STALE_DAYS,
  type MemoryRow,
} from './memory-domain';
import { MemoryToggle, StyleSwitch } from './memory-controls';
import { MUTED, PANEL_DANGER, PLAIN_LIST, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export { memoryContext } from './memory-domain';

// A switch's row: what it is on the left, the control on the right, a hairline under it.
const SETTING_ROW =
  'flex flex-wrap items-center justify-between gap-3 border-b border-b-divider py-2.5 text-[14px]';

const STYLE_WORDS: Record<RumiStyle, string> = {
  firm: 'Firm',
  warm: 'Warm',
  brief: 'Brief',
};

/**
 * Settings → "Rumi knows" (WI-040; WI-100): the lines Rumi keeps in mind, grouped by kind,
 * each with who wrote it and when it lapses, removable with Undo; a line the owner adds with
 * its kind; the switch for notes from conversations, the style, and Forget everything.
 */
export function MemorySettings({
  lines,
  today,
  memoryEnabled,
  style,
}: {
  lines: MemoryRow[];
  today: string;
  memoryEnabled: boolean;
  style: RumiStyle;
}) {
  const staleBefore = new Date(
    +new Date(`${today}T00:00:00Z`) - STALE_DAYS * 86400000,
  );
  const rumi = lines.filter((l) => l.source === 'RUMI').length;
  return (
    <div className="grid gap-3.5 [:where(&_[data-ui~=button])]:justify-self-start">
      <div className={SETTING_ROW}>
        <span>
          <strong>Style</strong>
          <span className={MUTED}> · how {AGENT_NAME} speaks</span>
        </span>
        <StyleSwitch
          style={style}
          action={rumiStyleAction}
          options={RUMI_STYLES.map((s) => [s, STYLE_WORDS[s]])}
        />
      </div>
      <div className={SETTING_ROW}>
        <span>
          <strong>Notes from conversations</strong>
          <span className={MUTED}>
            {' '}
            · {AGENT_NAME} keeps what you state about yourself
          </span>
        </span>
        <MemoryToggle enabled={memoryEnabled} action={memoryEnabledAction} />
      </div>
      {/* The row leaves with its form; the answer and its Undo show here (WI-014). */}
      <FeedbackOutlet channel="rumi-memory" className="mt-3" />
      {lines.length ? (
        MEMORY_KINDS.map((kind) => {
          const rows = lines.filter((l) => l.kind === kind);
          if (!rows.length) return null;
          return (
            <section key={kind} className="mt-3.5">
              <h3 className="tracking-[0.06em] text-ink-2 uppercase">
                {KIND_LABELS[kind]}s
                <span className={MUTED}> · {rows.length}</span>
              </h3>
              <ul className={ui(PLAIN_LIST, 'm-0 grid gap-2')}>
                {rows.map((l) => {
                  const facts = [
                    l.source === 'RUMI'
                      ? `by ${AGENT_NAME} · ${shortDate(l.createdAt.toISOString().slice(0, 10))}`
                      : 'you',
                    l.expiresAt
                      ? `until ${shortDate(l.expiresAt.toISOString().slice(0, 10))}`
                      : null,
                    !l.expiresAt && (l.lastUsedAt ?? l.createdAt) < staleBefore
                      ? `not mentioned since ${shortDate((l.lastUsedAt ?? l.createdAt).toISOString().slice(0, 10))}`
                      : null,
                  ].filter(Boolean);
                  return (
                    <li
                      key={l.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 [overflow-wrap:anywhere]"
                    >
                      <span className="min-w-0">
                        {l.text}
                        <span className={ui(MUTED, 'text-[13px]')}>
                          {' '}
                          · {facts.join(' · ')}
                        </span>
                      </span>
                      <ActionForm
                        action={removeMemoryAction}
                        label="Remove this line"
                        broadcast="rumi-memory"
                        className="shrink-0 [overflow-wrap:normal]"
                      >
                        <input type="hidden" name="id" value={l.id} />
                        <Button variant="secondary" size="small">
                          Remove
                        </Button>
                      </ActionForm>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      ) : (
        <p>
          Nothing yet. Add what {AGENT_NAME} should know, such as your best
          hours or your rest day; {AGENT_NAME} also notes what you tell it in a
          conversation.
        </p>
      )}
      {lines.length < MEMORY.items && (
        <ActionForm
          action={addMemoryAction}
          label={`Add a line for ${AGENT_NAME}`}
          resetOnSuccess
          className="mt-4 grid grid-cols-[minmax(0,1fr)_140px_auto] items-end gap-2 phone:grid-cols-[minmax(0,1fr)]"
        >
          <label className="m-0">
            Keep in mind
            <input
              name="text"
              maxLength={MEMORY.text}
              required
              placeholder="I focus best between 06:00 and 09:00"
            />
          </label>
          <label className="m-0">
            Kind
            <select name="kind" defaultValue="PREFERENCE">
              {MEMORY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <Button size="small">Add</Button>
        </ActionForm>
      )}
      {rumi > 0 && (
        <div className={PANEL_DANGER}>
          <ConfirmDelete
            action={forgetRumiAction}
            id="rumi"
            label={`Forget everything ${AGENT_NAME} noted`}
            question={`Forget the ${rumi} ${rumi === 1 ? 'line' : 'lines'} ${AGENT_NAME} noted? Your own lines stay.`}
          />
        </div>
      )}
    </div>
  );
}
