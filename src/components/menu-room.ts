/**
 * Whether a menu that opens under its button should open above it instead (2026-12-05): a row
 * at the foot of a card that clips its content (Home's day), or of the screen, used to show a
 * list whose last items could not be reached. True when the list would be cut off below and
 * there is more room above. On the page itself (no clipping card) the list opens above only
 * when it fits there (WI-159): the page can scroll down to a list below, never above its top,
 * so a long list opened upward near the top of the page lost its first items under the header.
 */
const HEADER = 64;
export function opensUp(button: HTMLElement, list: HTMLElement) {
  let floor = window.innerHeight;
  let ceiling = 0;
  let clipped = false;
  for (let el = button.parentElement; el; el = el.parentElement) {
    // The page's own scroller is the screen, not a card.
    if (el === document.body || el === document.documentElement) break;
    if (getComputedStyle(el).overflowY === 'visible') continue;
    const r = el.getBoundingClientRect();
    floor = Math.min(floor, r.bottom);
    ceiling = Math.max(ceiling, r.top);
    clipped = true;
    break;
  }
  const b = button.getBoundingClientRect();
  const height = list.offsetHeight + 6;
  if (b.bottom + height <= floor) return false;
  const roomier = b.top - ceiling > floor - b.bottom;
  if (clipped) return roomier;
  return roomier && b.top + window.scrollY - HEADER >= height;
}
