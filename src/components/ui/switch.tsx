/**
 * The one switch (WI-165): a submit button with `role="switch"` for a form that saves on the
 * press. The form carries the value to save; the look is the base rule in `globals.css`, the
 * same one a tick box with `role="switch"` gets.
 */
export function SwitchButton({
  on,
  label,
  disabled,
}: {
  on: boolean;
  /** What the switch turns on or off, for a screen reader ("Plan reminder"). */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      data-ui="switch"
    />
  );
}
