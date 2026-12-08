'use client';
import { useState } from 'react';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { followUpDoneAction } from './actions';

/**
 * Done on an application's next step (WI-017; "Done" since WI-161, one word everywhere). The
 * button flips to done as soon as it is pressed and comes back if the server refuses; a note
 * or the step after it goes through the forms beside it. Used on the application page, its
 * row on /jobs and the job steps on Home and Goal (`broadcast` names where the answer shows).
 */
export function NextActionBox({
  id,
  requestId,
  version,
  title,
  primary = false,
  small = false,
  broadcast = 'next-action',
}: {
  id: string;
  /** Minted on the server so the hidden field matches between render and hydration. */
  requestId: string;
  /** The next action as drawn (`followUpVersion`): Done refuses once it changed (WI-160). */
  version: string;
  title: string;
  /** True when Done is the page's one filled primary. */
  primary?: boolean;
  small?: boolean;
  /** The outlet that shows the answer: the row disappears or changes after it. */
  broadcast?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <ActionForm
      action={followUpDoneAction}
      broadcast={broadcast}
      onPending={() => setDone(true)}
      onSettled={(r) => {
        if (!r.ok) setDone(false);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="actionOwner" value="ME" />
      <Button
        variant={primary ? 'primary' : 'secondary'}
        size={small ? 'small' : undefined}
        className={small ? 'phone:min-h-11' : undefined}
        aria-label={`Done: ${title}`}
        disabled={done}
      >
        <Check size={14} aria-hidden="true" /> Done
      </Button>
    </ActionForm>
  );
}
