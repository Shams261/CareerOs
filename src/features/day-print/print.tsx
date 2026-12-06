import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { dayPrintAction } from './actions';
import { HEIGHT, PRINT, WIDTH, type DayPrintModel } from './domain';
import { SavePrint } from './save';
import { cn } from '@/lib/utils';
import { ACTIONS, CARD as BASE_CARD, MUTED, ui } from '@/components/ui/classes';

// A closed day's card: the picture, a headline, the colours, Save. Its headings and lines sit
// close, with no margins of their own.
const CARD =
  'mx-0 mt-0 grid rounded-lg border border-border bg-surface px-5 py-[18px] [box-shadow:var(--shadow-sm)] [&_h2]:m-0 [&_p]:m-0';
// In the day's column it is a narrow card with a larger heading.
const CARD_COLUMN = 'mb-4 max-w-[480px] gap-2.5 [&_h2]:text-[19px]';
// In Today's rail it is the size of the other rail cards (WI-082).
const CARD_RAIL = 'mb-6 max-w-none gap-2';
/** A rail card's heading with its count at the end of the line. */
export const CARD_HEAD = 'flex items-baseline justify-between gap-2';
export const CARD_HEADING = 'text-[18px]';
const LEGEND = 'm-0 flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0 text-ink-2';
// Keep or Remove: asked once, in a tinted strip under the card.
const ASK =
  '[&>fieldset]:mx-0 [&>fieldset]:mt-1 [&>fieldset]:mb-0 [&>fieldset]:flex [&>fieldset]:flex-wrap [&>fieldset]:items-center [&>fieldset]:gap-x-2.5 [&>fieldset]:gap-y-2 [&>fieldset]:rounded-md [&>fieldset]:[border:0] [&>fieldset]:bg-surface-2 [&>fieldset]:px-3 [&>fieldset]:py-2.5';

/** The print itself: an SVG with fixed colours, so a saved copy looks like the card. */
function PrintSvg({ model, id }: { model: DayPrintModel; id: string }) {
  return (
    <svg
      id={id}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${model.dateLabel}: ${model.headline} ${model.detail}`}
      className="block h-auto w-full"
    >
      <rect width={WIDTH} height={HEIGHT} rx="22" fill={PRINT.paper} />
      {model.rings.length ? (
        model.rings.map((r, i) => (
          <circle
            key={i}
            cx={r.cx}
            cy={r.cy}
            r={r.r}
            fill="none"
            stroke={r.colour}
            strokeWidth={Math.max(5, r.r * 0.16)}
          />
        ))
      ) : (
        <circle
          cx={WIDTH / 2}
          cy={128}
          r={34}
          fill="none"
          stroke={PRINT.empty}
          strokeWidth="5"
          strokeDasharray="6 8"
        />
      )}
      <text
        x={WIDTH / 2}
        y={HEIGHT - 34}
        textAnchor="middle"
        fill={PRINT.meta}
        fontFamily="Inter, system-ui, sans-serif"
        fontSize="15"
        letterSpacing="2.4"
      >
        {model.dateLabel.toUpperCase()} · SILSILA
      </text>
    </svg>
  );
}

/**
 * The Day Print card on a closed day (WI-033). Until the owner answers, it asks whether to
 * keep showing prints; Remove hides them (Settings brings them back). On today it sits in
 * the rail where the live rings were, at the rail's size (WI-082); a past day keeps it in
 * the column.
 */
export function DayPrintCard({
  model,
  day,
  isToday,
  ask,
  rail = false,
}: {
  model: DayPrintModel;
  day: string;
  isToday: boolean;
  ask: boolean;
  rail?: boolean;
}) {
  const id = `day-print-${day}`;
  const sessions = model.rings.length;
  return (
    <section
      className={rail ? ui(BASE_CARD, CARD, CARD_RAIL) : cn(CARD, CARD_COLUMN)}
      aria-labelledby={`${id}-heading`}
    >
      {rail ? (
        <div className={CARD_HEAD}>
          <h2 id={`${id}-heading`} className={CARD_HEADING}>
            Day print
          </h2>
          <span className={MUTED}>
            {sessions} session{sessions === 1 ? '' : 's'}
          </span>
        </div>
      ) : (
        <h2 id={`${id}-heading`}>
          {isToday ? 'Today is closed' : `${model.weekday} is closed`}
        </h2>
      )}
      <PrintSvg model={model} id={id} />
      <p
        className={
          rail ? 'text-[14px] font-medium' : 'text-[18px] font-semibold'
        }
      >
        {model.headline}
      </p>
      {!rail && <p className={MUTED}>{model.detail}</p>}
      {model.legend.length > 0 && (
        <ul
          className={cn(LEGEND, rail ? 'text-[13px]' : 'text-[14px]')}
          aria-label="Colours"
        >
          {model.legend.map((l) => (
            <li key={l.group} className="inline-flex items-center gap-1.5">
              <span
                className="size-[9px] rounded-[999px]"
                style={{ background: l.colour }}
                aria-hidden="true"
              />
              {l.group}
            </li>
          ))}
        </ul>
      )}
      <div
        className={cn(
          ui(ACTIONS, 'mx-0 mb-0 items-center'),
          rail ? 'mt-0.5' : 'mt-0',
        )}
      >
        <SavePrint svgId={id} fileName={`silsila-${day}.png`} small={rail} />
      </div>
      {ask && (
        <ActionForm
          action={dayPrintAction}
          label="Keep showing day prints?"
          broadcast="day-print"
          className={cn(
            ASK,
            rail ? '[&>fieldset]:text-[14px]' : '[&>fieldset]:text-[15px]',
          )}
        >
          <span>Keep a print like this after each closed day?</span>
          <Button variant="secondary" size="small" name="choice" value="keep">
            Keep
          </Button>
          <Button variant="secondary" size="small" name="choice" value="remove">
            Remove
          </Button>
        </ActionForm>
      )}
    </section>
  );
}
