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

/**
 * Where a row's menu opens (WI-178, the owner's screenshot of 2026-12-14: a day with one goal
 * cut its menu off at the card's top). Like `opensUp`, and when a clipping card has room on
 * neither side, the list opens below and `grow` says how many pixels its row must grow so the
 * whole list is inside the card.
 */
export function menuPlacement(button: HTMLElement, list: HTMLElement) {
  let floor = window.innerHeight;
  let ceiling = 0;
  let clipped = false;
  for (let el = button.parentElement; el; el = el.parentElement) {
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
  if (b.bottom + height <= floor) return { up: false, grow: 0 };
  if (clipped) {
    if (b.top - ceiling >= height) return { up: true, grow: 0 };
    return { up: false, grow: Math.ceil(b.bottom + height + 8 - floor) };
  }
  return { up: opensUp(button, list), grow: 0 };
}

/**
 * How far a row's open menu must move sideways to stay inside its clipping card, or the
 * screen (WI-178): on a phone the row's ⋯ sits at the start of its line and a list aligned to
 * its right edge ran off the card's left, cut off there. Negative moves it left.
 */
export function menuShift(button: HTMLElement, list: HTMLElement) {
  let left = 0;
  let right = window.innerWidth;
  for (let el = button.parentElement; el; el = el.parentElement) {
    if (el === document.body || el === document.documentElement) break;
    if (getComputedStyle(el).overflowX === 'visible') continue;
    const r = el.getBoundingClientRect();
    left = Math.max(left, r.left);
    right = Math.min(right, r.right);
    break;
  }
  const r = list.getBoundingClientRect();
  const gap = 8;
  if (r.left < left + gap) return Math.ceil(left + gap - r.left);
  if (r.right > right - gap) return -Math.ceil(r.right - (right - gap));
  return 0;
}
