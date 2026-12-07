'use server';
import { failure, runAction } from '@/server/action';
import { revalidatePath } from 'next/cache';
import { owner } from '@/server/db';
import { forgetAll } from '@/server/memo';
import type { ActionState } from '@/lib/action-state';
import { addReadyRoadmap, restoreCurriculum } from './service';

/**
 * "Add" on a ready roadmap (WI-159): copied once, under the lock; a second press adds nothing
 * and says so.
 */
export async function addReadyRoadmapAction(_s: ActionState, f: FormData) {
  return runAction(
    async () => {
      const title = String(f.get('title') ?? '');
      const r = await addReadyRoadmap(await owner(), { title });
      if (!r.roadmaps && !r.items && !r.unarchived)
        return `${title} is already here.`;
      return `Added ${title}${r.items ? ` · ${r.items} item${r.items === 1 ? '' : 's'}` : ''}.`;
    },
    { area: 'curriculum' },
  );
}

const count = (n: number, word: string) =>
  n ? `${n} ${word}${n === 1 ? '' : 's'}` : '';

/** Settings → Restore default curriculum (WI-064). */
export async function restoreCurriculumAction(): Promise<ActionState> {
  try {
    const r = await restoreCurriculum(await owner());
    forgetAll();
    for (const p of ['/roadmap', '/dsa', '/today', '/settings'])
      revalidatePath(p, 'layout');
    const parts = [
      count(r.roadmaps, 'roadmap'),
      count(r.items, 'item'),
      count(r.problems, 'problem'),
      count(r.unarchived, 'archived roadmap'),
      count(r.unhidden, 'hidden problem'),
    ].filter(Boolean);
    return {
      ok: true,
      message: parts.length
        ? `Restored ${parts.join(', ')}.`
        : 'Everything in the default curriculum is already here.',
    };
  } catch (error) {
    // `failure` logs names, codes and a reference only (docs/engineering/security.md).
    return {
      message: failure(
        error,
        'curriculum',
        'Could not restore the curriculum. Try again.',
      ),
    };
  }
}
