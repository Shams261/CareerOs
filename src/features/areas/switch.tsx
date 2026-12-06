'use client';
import { ActionForm } from '@/components/action-form';
import { SEGMENTS } from '@/components/ui/classes';
import { areaAction } from './actions';
import { AREAS, type AreaKey } from './domain';

/** On / Off for one area, saved as soon as one is chosen (WI-153). */
export function AreaSwitch({ area, on }: { area: AreaKey; on: boolean }) {
  const label = AREAS[area].label;
  return (
    <ActionForm action={areaAction} label={label} toast>
      <input type="hidden" name="area" value={area} />
      <div className={SEGMENTS} role="radiogroup" aria-label={label}>
        {([true, false] as const).map((value) => (
          <label key={String(value)} data-on={on === value || undefined}>
            <input
              type="radio"
              name="on"
              value={value ? '1' : '0'}
              defaultChecked={on === value}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
            />
            {value ? 'On' : 'Off'}
          </label>
        ))}
      </div>
    </ActionForm>
  );
}
