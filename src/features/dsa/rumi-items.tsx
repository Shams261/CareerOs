'use client';
import { MENU_ITEM } from '@/components/ui/classes';
import { AGENT_NAME, studyWithRumi, type StudyRequest } from '@/lib/rumi';

/**
 * Ask Rumi from a problem's ⋯ menu (WI-155): one item. Before a first attempt Rumi explains the
 * problem; after one it grills the owner on it, as a revision would.
 */
export function RumiItems({
  item,
  budget,
  status,
  due,
}: {
  item: StudyRequest['item'];
  budget: string;
  status: StudyRequest['status'];
  due: boolean;
}) {
  const kind = status === 'NOT_STARTED' ? 'explain' : 'grill';
  return (
    <button
      type="button"
      className={MENU_ITEM}
      data-grill-open={kind === 'grill' || undefined}
      onClick={() =>
        studyWithRumi({ kind, item, budget, status, revisionDue: due })
      }
    >
      Ask {AGENT_NAME}
    </button>
  );
}
