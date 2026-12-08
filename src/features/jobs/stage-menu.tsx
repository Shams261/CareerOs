import { randomUUID } from 'node:crypto';
import { ChevronDown } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { MoreMenu } from '@/components/more-menu';
import { cn } from '@/lib/utils';
import { stageAction } from './actions';
import { shownStage, shownStages, stageChoices, stageWords } from './domain';

/** The four stages a search moves through, as dots; Closed has none of its own. */
const PATH = shownStages.filter((s) => s !== 'Closed');

/**
 * The application's stage as one control (WI-161, the owner's decision 2): the five stages as
 * thin dots, the stage in words on a button, and its menu of the other stages. A choice saves
 * at once with Undo (the `stage` outlet); nothing saves on a focus or an arrow key (WCAG 3.2.2).
 */
export function StageMenu({ id, stage }: { id: string; stage: string }) {
  const now = shownStage(stage);
  const at = PATH.indexOf(now as (typeof PATH)[number]);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <MoreMenu
        label={`${stageWords(stage)}: change the stage`}
        className="w-auto gap-1.5 px-3 font-semibold phone:min-h-11"
        icon={
          <>
            {stageWords(stage)}
            <ChevronDown size={15} aria-hidden="true" />
          </>
        }
      >
        {stageChoices(stage).map((c) => (
          <ActionForm
            key={c.value}
            action={stageAction}
            label={`Move to ${c.label}`}
            broadcast="stage"
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="requestId" value={randomUUID()} />
            <input type="hidden" name="stage" value={c.value} />
            <button type="submit" data-ui="button">
              {c.label}
            </button>
          </ActionForm>
        ))}
      </MoreMenu>
      {/* Where the search stands, as dots: the ones passed and the one it is at in teal. */}
      <ol
        className="m-0 flex list-none items-center gap-1.5 p-0"
        aria-hidden="true"
      >
        {PATH.map((s, i) => (
          <li
            key={s}
            title={s}
            className={cn(
              'h-1.5 w-6 rounded-pill',
              now !== 'Closed' && i <= at ? 'bg-primary' : 'bg-divider',
            )}
          />
        ))}
      </ol>
    </div>
  );
}
