/**
 * The kinds a goal or a routine is offered (WI-153): the owner's own first, then a short list
 * that suits anyone, then DSA while Practice is on and Job search while Jobs is on. A kind is
 * still free text; this only suggests. Pure and client-safe (no Zod).
 */
import { categoryKey } from '@/lib/categories';
import type { Areas } from '@/features/areas/domain';

/** The id of the page's one kind list (`CategoryOptions`); every Kind field points to it. */
export const KIND_LIST = 'activity-categories';

/** Kinds for anyone, after the owner's own. */
export const GENERAL_KINDS = [
  'Study',
  'Work',
  'Exercise',
  'Reading',
  'Personal',
  'Other',
] as const;

/**
 * The owner's own kinds as they wrote them (most recent first), then the general ones and the
 * areas' ones, once each: "System design", "system-design" and SYSTEM_DESIGN are one kind.
 */
export function kindSuggestions(own: string[], areas: Areas) {
  const seen = new Set<string>();
  const list: string[] = [];
  const add = (kind: string) => {
    const text = kind.trim();
    const key = categoryKey(text);
    if (!text || seen.has(key)) return;
    seen.add(key);
    list.push(text);
  };
  own.forEach(add);
  GENERAL_KINDS.forEach(add);
  if (areas.practice) add('DSA');
  if (areas.jobs) add('Job search');
  return list;
}
