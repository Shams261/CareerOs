'use client';
import { saveTextSize } from '@/features/theme-actions';
import { TEXT_SIZES, textSizeLabel, type TextSize } from '@/lib/theme';
import { buttonProps } from '@/components/ui/button-class';
import { SEGMENTS } from '@/components/ui/classes';

/** Default / Large / Larger as radios that save as soon as one is chosen (WI-087). */
export function TextSizeSwitch({ size }: { size: TextSize }) {
  return (
    <form action={saveTextSize} className={SEGMENTS} aria-label="Text size">
      {TEXT_SIZES.map((value) => (
        <label key={value} data-on={size === value || undefined}>
          <input
            type="radio"
            name="size"
            value={value}
            defaultChecked={size === value}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          />
          {textSizeLabel(value)}
        </label>
      ))}
      <noscript>
        <button {...buttonProps({ variant: 'secondary', size: 'small' })}>
          Save
        </button>
      </noscript>
    </form>
  );
}
