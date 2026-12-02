/**
 * Where a roadmap item opens (WI-147). One definition, so every list, reminder and search
 * result agrees. While the DSA curriculum is presented in Practice, its lessons open as
 * Practice lessons and its question references as their canonical problem; every other item,
 * and every item after a rollback, opens in its roadmap week as before. A title never decides
 * this: the roadmap's key and its surface do.
 */
export const DSA_ROADMAP_KEY = 'dsa-patterns';

export type HrefItem = {
  id: string;
  roadmapId: string;
  section: string;
  dsaProblemId?: string | null;
  practiceRole?: string | null;
  roadmap?: { key?: string | null; surface?: string | null } | null;
};

/** The item belongs to the DSA curriculum and that curriculum is shown in Practice. */
export const inPractice = (i: Pick<HrefItem, 'practiceRole' | 'roadmap'>) =>
  !!i.practiceRole &&
  i.roadmap?.key === DSA_ROADMAP_KEY &&
  i.roadmap?.surface === 'PRACTICE';

export function itemHref(i: HrefItem, show?: 'revision' | 'all') {
  if (inPractice(i))
    return i.dsaProblemId
      ? `/dsa/${i.dsaProblemId}?from=${i.id}`
      : `/dsa/learn/${i.id}`;
  return `/roadmap/${i.roadmapId}?section=${encodeURIComponent(i.section)}${show ? `&show=${show}` : ''}#item-${i.id}`;
}
/** What to select so `itemHref` can decide. */
export const HREF_SELECT = {
  practiceRole: true,
  roadmap: { select: { key: true, surface: true } },
} as const;
