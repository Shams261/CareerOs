import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { buttonProps } from '@/components/ui/button-class';
import { keepGoingAction } from './actions';
import { sprintEndLine } from './domain';

/**
 * Home's one card once the sprint's length has run out (WI-169): save it and start fresh (in
 * Settings, where Start fresh shows what it holds), or keep going without a length.
 */
export function SprintEnd({ days }: { days: number }) {
  return (
    <section
      className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-2 border-outline bg-surface px-5 py-4"
      aria-label="Sprint done"
    >
      <p className="m-0 flex-1 text-row font-semibold text-ink">
        {sprintEndLine(days)} Save it and start fresh, or keep going.
      </p>
      <Link href="/settings#start-fresh" {...buttonProps({ size: 'small' })}>
        Save and start fresh
      </Link>
      <ActionForm action={keepGoingAction} label="Keep going" quiet>
        <Button variant="secondary" size="small">
          Keep going
        </Button>
      </ActionForm>
    </section>
  );
}
