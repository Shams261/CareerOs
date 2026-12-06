'use client';
import { useRouter } from 'next/navigation';
import { askRumi } from './events';
import { buttonProps } from '@/components/ui/button-class';

/** Opens Ask Rumi with a question already asked (WI-042), handed over in this tab's storage. */
export function AskRumiButton({
  text,
  children,
  ...look
}: {
  text: string;
  children: React.ReactNode;
  className?: string;
  'data-ui'?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      {...(look.className === undefined
        ? buttonProps({ variant: 'secondary' })
        : look)}
      onClick={() => askRumi(text, (href) => router.push(href))}
    >
      {children}
    </button>
  );
}
