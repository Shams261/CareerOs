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
      ? problemHref({ id: i.id, dsaProblemId: i.dsaProblemId })
      : lessonHref(i.id);
  return `${weekHref(i.roadmapId, i.section)}${show ? `&show=${show}` : ''}#item-${i.id}`;
}
/** A roadmap week's own page (WI-158: one way to write it, beside the item's). */
export const weekHref = (roadmapId: string, section: string) =>
  `/roadmap/${roadmapId}?section=${encodeURIComponent(section)}`;
/**
 * Where a problem-linked roadmap item records its work: the problem in Practice, remembering
 * the item it came from. The roadmap's own card offers it however the curriculum is shown.
 */
export const problemHref = (i: { id: string; dsaProblemId: string }) =>
  `/dsa/${i.dsaProblemId}?from=${i.id}`;
/** A Practice lesson's own page, while Practice presents the curriculum. */
export const lessonHref = (id: string) => `/dsa/learn/${id}`;
/** What to select so `itemHref` can decide. */
export const HREF_SELECT = {
  practiceRole: true,
  roadmap: { select: { key: true, surface: true } },
} as const;
/**
 * An item's title as the screen shows it (WI-159, X): a curriculum's code prefix
 * ("PSE-03 · ") is left out. The stored title keeps it (an import matches on slugs, and the
 * study prompt names the item as stored).
 */
export const shownTitle = (title: string) =>
  title.replace(/^[A-Z][A-Z0-9]{1,5}-\d{1,4}\s*·\s*/, '');
