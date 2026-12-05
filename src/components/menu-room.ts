/**
 * Whether a menu that opens under its button should open above it instead (2026-12-05): a row
 * at the foot of a card that clips its content (Home's day), or of the screen, used to show a
 * list whose last items could not be reached. True when the list would be cut off below and
 * there is more room above.
 */
export function opensUp(button: HTMLElement, list: HTMLElement) {
  let floor = window.innerHeight;
  let ceiling = 0;
  for (let el = button.parentElement; el; el = el.parentElement) {
    if (getComputedStyle(el).overflowY === 'visible') continue;
    const r = el.getBoundingClientRect();
    floor = Math.min(floor, r.bottom);
    ceiling = Math.max(ceiling, r.top);
    break;
  }
  const b = button.getBoundingClientRect();
  return (
    b.bottom + list.offsetHeight + 6 > floor &&
    b.top - ceiling > floor - b.bottom
  );
}
