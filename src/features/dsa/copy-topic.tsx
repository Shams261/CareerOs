'use client';
import { useId, useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * "Copy topic for ChatGPT" (WI-147): the pattern's study prompt, built on the server from the
 * curriculum's own template, copied only when the owner presses the button. The same
 * convention as the roadmap's Copy prompt: a confirmation beside the button, and the text to
 * select by hand where the clipboard is unavailable. Nothing is sent anywhere.
 */
export function CopyTopic({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const id = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 3000);
    } catch {
      setState('manual');
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button type="button" className="button secondary small" onClick={copy}>
        <Copy size={14} aria-hidden="true" /> Copy topic for ChatGPT
      </button>
      {state === 'copied' && (
        <span className="form-success" role="status">
          <Check size={14} aria-hidden="true" /> Copied. Paste it into ChatGPT.
        </span>
      )}
      {state === 'manual' && (
        <label htmlFor={`${id}-text`} className="study-manual w-full">
          Clipboard unavailable here; select and copy the text.
          <textarea id={`${id}-text`} readOnly rows={10} value={text} />
        </label>
      )}
    </div>
  );
}
