'use client';
import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';

/**
 * The date in Today's header is the way to another day: pressing it opens the browser's own
 * date picker, and a chosen day opens. It replaces the date field that sat in the More menu.
 */
export function DatePick({
  value,
  long,
  short,
}: {
  value: string;
  /** "Friday, 4 December" */
  long: string;
  /** "Fri 4 Dec", shown on a phone */
  short: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className="inline-flex min-h-9 min-w-[15rem] cursor-pointer items-center justify-center gap-1 rounded-md phone:min-h-11 phone:min-w-[7.4rem] border-0 bg-transparent px-2 text-[1.02rem] font-medium text-ink-2 hover:bg-surface hover:text-ink"

        onClick={() => {
          const el = input.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.focus();
          }
        }}
      >
        {/* The name is the date as shown, then what the press does (WCAG 2.5.3, label in
            name: on a phone the short date shows, so a label of the long one mismatched). */}
        <span className="phone:hidden">{long}</span>
        <span className="hidden phone:inline">{short}</span>
        <span className="sr-only">. Open another day</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <input
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        defaultValue={value}
        className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
        onChange={(event) => {
          // A year still being typed ("0002") must not open the year 2.
          const v = event.target.value;
          if (v && Number(v.slice(0, 4)) >= 2000)
            router.push(`/today?date=${v}`);
        }}
      />
    </span>
  );
}
