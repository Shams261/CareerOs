import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { categoryGroup } from '@/lib/categories';
import {
  nudgePauseAction,
  nudgeSettingsAction,
  resumePartAction,
} from './actions';
import { AGENT_NAME } from '@/features/agent/constants';
import {
  BLOCK_START_OFFSETS,
  EVENING_LINES,
  LINE_LANGUAGES,
  MORNING_LINES,
  PAUSED_FOREVER,
  WEEKDAYS,
  type LineLanguage,
  type NudgeSetting,
} from './domain';
import { ACTIONS, CHECK, DSA_FORM, MUTED, ui } from '@/components/ui/classes';

// The form's groups stand apart with no frame; a tick box inside sits tight to its group.
const FORM = ui(
  DSA_FORM,
  '[&_label[data-ui~=check]]:m-0 [&>fieldset]:mx-0 [&>fieldset]:mt-4 [&>fieldset]:mb-0 [&>fieldset]:gap-[22px] [&>fieldset]:border-0 [&>fieldset]:p-0',
);
// One kind of nudge: its switch, its time and the line as it will read.
const MODE = 'm-0 grid gap-2.5 border-0 p-0';
const LEGEND = 'mb-1 font-semibold';
// Days and categories as a grid of tick boxes under their legend.
const DAYS = `${MODE} grid-cols-[repeat(auto-fill,minmax(84px,1fr))]`;
const DAYS_LEGEND = `${LEGEND} col-[1/-1]`;
// The line the owner will see, on a quiet strip.
const COPY =
  'm-0 rounded-md bg-surface-2 px-[11px] py-2 text-[14px] text-ink-2';
// Pause and Resume under the form, each with its one line.
const PAUSE =
  'mt-3.5 [&_p:not(.sr-only)]:mx-0 [&_p:not(.sr-only)]:mt-0 [&_p:not(.sr-only)]:mb-1.5';

/**
 * Settings → Study nudges (WI-028): both modes off until switched on here. The copy the owner
 * will see is shown as it will read; nothing is written by a model.
 */
export function NudgeSettingsForm({
  setting,
  categories,
  today,
  rumi = null,
}: {
  setting: NudgeSetting;
  /** Category groups the owner plans with, plus the defaults. */
  categories: string[];
  today: string;
  /** WI-101: shown only where AI is configured; the lines' language and the last days' count. */
  rumi?: {
    language: LineLanguage;
    stats: { written: number; total: number; failure?: string | null };
  } | null;
}) {
  const groups = [
    ...new Set([
      ...setting.studyCategories,
      'DSA',
      'Technical',
      ...categories.map(categoryGroup),
    ]),
  ];
  const paused = setting.pausedUntil && setting.pausedUntil >= today;
  return (
    <>
      <ActionForm
        action={nudgeSettingsAction}
        label="Study nudges"
        className={FORM}
        closeOnSuccess
      >
        <fieldset className={MODE}>
          <legend className={LEGEND}>Morning encouragement</legend>
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              name="morningEnabled"
              defaultChecked={setting.morningEnabled}
            />
            Send a morning line on study days
          </label>
          <label>
            Time
            <input
              required
              type="time"
              name="morningTime"
              defaultValue={setting.morningTime}
            />
          </label>
          <p className={COPY}>“{MORNING_LINES[0]}”</p>
        </fieldset>
        <fieldset className={MODE}>
          <legend className={LEGEND}>When a study goal starts</legend>
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              name="blockStartEnabled"
              defaultChecked={setting.blockStartEnabled}
            />
            Nudge once if nothing has begun
          </label>
          <label>
            After
            <select
              name="blockStartMinutes"
              defaultValue={String(setting.blockStartMinutes)}
            >
              {BLOCK_START_OFFSETS.map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </label>
          <p className={COPY}>
            “18:00–19:30 DSA practice started 15 minutes ago and no session has
            begun yet. 75 minutes of it are left.”
          </p>
        </fieldset>
        <fieldset className={MODE}>
          <legend className={LEGEND}>Evening check-in</legend>
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              name="eveningEnabled"
              defaultChecked={setting.eveningEnabled}
            />
            Only when a study goal passed and no session is recorded
          </label>
          <label>
            Not before
            <input
              required
              type="time"
              name="eveningTime"
              defaultValue={setting.eveningTime}
            />
          </label>
          <p className={COPY}>“{EVENING_LINES[0]}”</p>
        </fieldset>
        {rumi && (
          <fieldset className={MODE}>
            <legend className={LEGEND}>{AGENT_NAME} writes the lines</legend>
            <label className={CHECK} data-ui="check">
              <input
                type="checkbox"
                name="rumiLines"
                defaultChecked={setting.rumiLines}
              />
              One line from today’s records in the morning, the afternoon and
              the evening; the fixed lines stay as the fallback
            </label>
            <label>
              Language
              <select name="lineLanguage" defaultValue={rumi.language}>
                {LINE_LANGUAGES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={CHECK} data-ui="check">
              <input
                type="checkbox"
                name="middayEnabled"
                defaultChecked={setting.middayEnabled}
              />
              An afternoon line while a study goal is still ahead
            </label>
            <label>
              Afternoon time
              <input
                type="time"
                name="middayTime"
                defaultValue={setting.middayTime}
              />
            </label>
            <p className={COPY}>
              {rumi.stats.total
                ? `${AGENT_NAME} wrote ${rumi.stats.written} of ${rumi.stats.total} ${rumi.stats.total === 1 ? 'line' : 'lines'} in the last 14 days; the rest were the fixed lines.${rumi.stats.failure ? ` Most often the reason was: ${rumi.stats.failure}.` : ''}`
                : `Numbers in a line come only from your records; a line that fails the checks is replaced by the fixed line.`}
            </p>
          </fieldset>
        )}
        <label className={CHECK} data-ui="check">
          <input
            type="checkbox"
            name="learnTimes"
            defaultChecked={setting.learnTimes ?? true}
          />
          Let the times follow when I start (15 minutes at most a week; three
          “Too many” in a row turns a line off)
        </label>
        {setting.learnedNote && (
          <p className={COPY}>Last change: {setting.learnedNote}.</p>
        )}
        <fieldset className={DAYS}>
          <legend className={DAYS_LEGEND}>Days</legend>
          {WEEKDAYS.map(([name, bit]) => (
            <label className={CHECK} data-ui="check" key={name}>
              <input
                type="checkbox"
                name="days"
                value={bit}
                defaultChecked={(setting.days & bit) !== 0}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <label className={CHECK} data-ui="check">
          <input
            type="checkbox"
            name="onlyStudyDays"
            defaultChecked={setting.onlyStudyDays}
          />
          Mornings only on days with a study goal
        </label>
        <fieldset className={DAYS}>
          <legend className={DAYS_LEGEND}>Study categories</legend>
          {groups.map((g) => (
            <label className={CHECK} data-ui="check" key={g}>
              <input
                type="checkbox"
                name="studyCategories"
                value={g}
                defaultChecked={setting.studyCategories.includes(g)}
              />
              {g}
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-[1fr_1fr] gap-2.5">
          <label>
            Quiet from
            <input
              required
              type="time"
              name="quietStart"
              defaultValue={setting.quietStart}
            />
          </label>
          <label>
            until
            <input
              required
              type="time"
              name="quietEnd"
              defaultValue={setting.quietEnd}
            />
          </label>
        </div>
        <Button>Save</Button>
      </ActionForm>
      {(setting.pausedByFeedback ?? []).map((part) => (
        <ActionForm
          key={part}
          action={resumePartAction}
          label={`Resume the ${part} line`}
          className={PAUSE}
        >
          <input type="hidden" name="part" value={part} />
          <p className={MUTED}>
            {part === 'midday'
              ? 'Afternoon'
              : part[0].toUpperCase() + part.slice(1)}{' '}
            line paused by your feedback
          </p>
          <Button variant="secondary" size="small">
            Resume
          </Button>
        </ActionForm>
      ))}
      <ActionForm
        action={nudgePauseAction}
        label="Pause study nudges"
        className={PAUSE}
      >
        <p className={MUTED}>
          {paused
            ? setting.pausedUntil === PAUSED_FOREVER
              ? 'Paused until you turn them on.'
              : `Paused through ${setting.pausedUntil}.`
            : 'Pause'}
        </p>
        <div className={ACTIONS} data-ui="actions">
          {paused ? (
            <Button
              variant="secondary"
              size="small"
              name="pause"
              value="resume"
            >
              Resume
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="small"
                name="pause"
                value="week"
              >
                This week
              </Button>
              <Button
                variant="secondary"
                size="small"
                name="pause"
                value="forever"
              >
                Until I turn it on
              </Button>
            </>
          )}
        </div>
      </ActionForm>
    </>
  );
}
