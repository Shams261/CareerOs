import 'server-only';
import { owner } from '@/server/db';
import { AREAS, areasOf, type AreaKey } from './domain';
import { AreaOff } from './off';

/** The signed-in owner, as an area's page receives it from the gate. */
export type AreaOwner = Awaited<ReturnType<typeof owner>>;

/**
 * An area's page decides first whether its area is on (WI-154). The layout's `AreaOff` hides
 * the page, but Next renders a layout and its page in parallel, so a page that is off must
 * return before any loader runs: otherwise its reads are paid for, its writes happen and its
 * data reaches the browser while the area is off. The owner row comes with the request's
 * session, so this costs no read.
 */
export async function areaGate(
  area: AreaKey,
): Promise<
  { off: React.ReactElement; user: null } | { off: null; user: AreaOwner }
> {
  const user = await owner();
  return areasOf(user)[area]
    ? { off: null, user }
    : { off: <AreaOff area={area} />, user: null };
}

/** The tab's title while an area is off: its name, and nothing read. */
export const areaOffTitle = (area: AreaKey) => ({ title: AREAS[area].label });
