'use client';
import { ActionForm } from '@/components/action-form';
import { useLinkOptions } from '@/components/use-link-options';
import { Button } from '@/components/ui/button';
import { DSA_FORM, FORM_GRID } from '@/components/ui/classes';
import { prepAction } from './actions';

/**
 * Add a prep item or a weak area to a round. A client form since WI-160 (ARCH-6): its link
 * choices are read when its panel opens, never sent with the page. Before, every round carried
 * the whole list twice, and an application page weighed about 760 KB.
 */
export function PrepForm({
  roundId,
  kind,
}: {
  roundId: string;
  kind: 'PREP' | 'GAP';
}) {
  const links = useLinkOptions();
  return (
    <ActionForm
      action={prepAction}
      label={kind === 'GAP' ? 'Add weak area' : 'Add prep item'}
      className={DSA_FORM}
      resetOnSuccess
    >
      <input type="hidden" name="roundId" value={roundId} />
      <input type="hidden" name="kind" value={kind} />
      <div className={FORM_GRID} data-ui="form-grid">
        <label>
          {kind === 'GAP' ? 'Weak area' : 'Prep item'}
          <input
            name="title"
            required
            maxLength={200}
            placeholder={
              kind === 'GAP'
                ? 'Explaining isolation levels'
                : 'Review rate limiting'
            }
          />
        </label>
        <label>
          Link (optional)
          <select
            key={links ? 'links' : 'loading'}
            name="link"
            defaultValue=""
            aria-busy={!links}
          >
            <option value="">Free text only</option>
            {links?.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Button variant="secondary">
        {kind === 'GAP' ? 'Add weak area' : 'Add prep item'}
      </Button>
    </ActionForm>
  );
}
