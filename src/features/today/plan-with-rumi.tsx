'use client';
import { useRouter } from 'next/navigation';
import { prefillRumi } from '@/features/agent/events';
import { RumiMark } from '@/features/agent/mark';
import { buttonProps } from '@/components/ui/button-class';

/**
 * "Plan today with Rumi" (WI-152; the owner's whiteboard): the words are put in Rumi's
 * composer, not sent, so the owner adds the topic or the company first. Rumi answers with a
 * plan card, and only the owner's press adds its goals.
 */
export function PlanWithRumi() {
  const router = useRouter();
  return (
    <button
      type="button"
      {...buttonProps({ variant: 'secondary' })}
      onClick={() =>
        prefillRumi('Plan today for me. I want to work on: ', (href) =>
          router.push(href),
        )
      }
    >
      <RumiMark size={18} /> Plan today with Rumi
    </button>
  );
}
