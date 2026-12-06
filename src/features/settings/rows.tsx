import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { PanelButton } from '@/components/side-panel';
import {
  ATTENTION_CHEVRON,
  ATTENTION_CONTEXT,
  ATTENTION_ICON,
  ATTENTION_LABEL,
  ATTENTION_LINK,
  ATTENTION_MAIN,
  ATTENTION_ROW,
  ATTENTION_TITLE,
  ui,
} from '@/components/ui/classes';

/**
 * One group of Settings: it stops under the header when its link is followed (under the pill
 * row below 1101px), stands apart from the group before it and keeps its heading close.
 */
export const SETTINGS_GROUP =
  'scroll-mt-6 max-[1101px]:scroll-mt-16 [&+&]:mt-8 [&>[data-ui~=agenda-head]]:mb-1';
// A setting's tile is teal whatever its source: settings are not sources (WI-058).
const ROW = ui(
  ATTENTION_ROW,
  '[--tile-bg:var(--tint)] [--tile-fg:var(--primary)]',
);
// The tile, the words and what is at the right; a phone puts the right part under the words.
const ROW_LINK = ui(
  ATTENTION_LINK,
  'grid-cols-[48px_minmax(0,1fr)_auto] phone:grid-cols-[48px_minmax(0,1fr)]',
);
// A row's own control, kept on one line; its tick box sits tight and reads at 14px.
const ROW_CONTROL =
  'inline-flex items-center gap-2 whitespace-nowrap phone:col-[2] phone:justify-self-start [&_[data-ui~=check]]:m-0 [&_[data-ui~=check]]:text-[14px]';

/**
 * One setting as Today's row recipe (WI-025): a tile, the small label, the setting's name,
 * its current value as the context, and either a chevron that opens its panel, a link, or
 * a control on the right.
 */
export function SettingRow({
  source,
  icon,
  label,
  title,
  context,
  panel,
  focus,
  href,
  download,
  control,
}: {
  source: 'notification' | 'roadmap' | 'practice' | 'job' | 'weekly';
  icon: ReactNode;
  label: string;
  title: string;
  context: ReactNode;
  /** Opens this side panel on click. */
  panel?: string;
  focus?: string;
  /** Or follows this link. */
  href?: string;
  download?: boolean;
  /** Or shows a control on the right (the row itself is not clickable). */
  control?: ReactNode;
}) {
  const body = (
    <>
      <span className={ATTENTION_ICON} aria-hidden="true">
        {icon}
      </span>
      <span className={ATTENTION_MAIN}>
        <span className={ATTENTION_LABEL}>{label}</span>
        <span className={ATTENTION_TITLE} data-ui="attention-title">
          {title}
        </span>
        <span className={ATTENTION_CONTEXT}>{context}</span>
      </span>
    </>
  );
  return (
    <li className={ROW} data-source={source} data-setting-row>
      {panel ? (
        <PanelButton panel={panel} focus={focus} className={ROW_LINK}>
          {body}
          <ChevronRight
            size={18}
            aria-hidden="true"
            className={ui(ATTENTION_CHEVRON, 'phone:hidden')}
          />
        </PanelButton>
      ) : href ? (
        <a className={ROW_LINK} href={href} download={download}>
          {body}
          <ChevronRight
            size={18}
            aria-hidden="true"
            className={ui(ATTENTION_CHEVRON, 'phone:hidden')}
          />
        </a>
      ) : (
        <span className={`${ROW_LINK} cursor-default`}>
          {body}
          {control && <span className={ROW_CONTROL}>{control}</span>}
        </span>
      )}
    </li>
  );
}
