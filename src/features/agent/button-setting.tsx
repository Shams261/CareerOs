'use client';
import { useEffect, useState } from 'react';
import {
  BUTTON_EVENT,
  saveButtonPref,
  type ButtonPref,
  type Side,
} from './button-pref';
import { SEGMENTS } from '@/components/ui/classes';

/**
 * Settings → Rumi button (WI-115): shown or not, and which corner, for this browser. Saves on
 * choice like the theme; the button on the page follows at once.
 */
/** The button's choice as it changes on this page, from the switch, the × or a drag. */
function useButtonPref(initial: ButtonPref) {
  const [pref, setPref] = useState(initial);
  useEffect(() => {
    const onPref = (e: Event) => setPref((e as CustomEvent<ButtonPref>).detail);
    window.addEventListener(BUTTON_EVENT, onPref);
    return () => window.removeEventListener(BUTTON_EVENT, onPref);
  }, []);
  return pref;
}
/** WI-165: one choice of three (Off, Left, Right) in place of a tick box beside a list. */
export function RumiButtonSetting({ initial }: { initial: ButtonPref }) {
  const pref = useButtonPref(initial);
  const value = pref.shown ? pref.side : 'off';
  const choose = (v: 'off' | Side) =>
    saveButtonPref(
      v === 'off' ? { ...pref, shown: false } : { shown: true, side: v },
    );
  return (
    <span
      className={SEGMENTS}
      role="radiogroup"
      aria-label="Rumi's round button"
    >
      {(
        [
          ['off', 'Off'],
          ['left', 'Left'],
          ['right', 'Right'],
        ] as const
      ).map(([v, word]) => (
        <label key={v} data-on={value === v || undefined}>
          <input
            type="radio"
            name="rumi-button"
            value={v}
            checked={value === v}
            onChange={() => choose(v)}
          />
          {word}
        </label>
      ))}
    </span>
  );
}
