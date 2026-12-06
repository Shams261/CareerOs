'use client';
import { saveTheme } from '@/features/theme-actions';
import { buttonProps } from '@/components/ui/button-class';
import { SEGMENTS } from '@/components/ui/classes';

/** Light / Dark as two radios that save as soon as one is chosen; no Save button. */
export function ThemeSwitch({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <form action={saveTheme} className={SEGMENTS} aria-label="Theme">
      {(['light', 'dark'] as const).map((value) => (
        <label key={value} data-on={theme === value || undefined}>
          <input
            type="radio"
            name="theme"
            value={value}
            defaultChecked={theme === value}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          />
          {value === 'light' ? 'Light' : 'Dark'}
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
