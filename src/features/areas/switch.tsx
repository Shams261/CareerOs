'use client';
import { ActionForm } from '@/components/action-form';
import { SwitchButton } from '@/components/ui/switch';
import { areaAction } from './actions';
import { AREAS, type AreaKey } from './domain';

/**
 * One area on or off (WI-153), by the one switch since WI-165. It was a pair of radios that
 * saved on an arrow key and dropped focus to the page; a switch is pressed, and the form puts
 * focus back on it.
 */
export function AreaSwitch({ area, on }: { area: AreaKey; on: boolean }) {
  const label = AREAS[area].label;
  return (
    <ActionForm action={areaAction} label={label} toast quiet>
      <input type="hidden" name="area" value={area} />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      <SwitchButton on={on} label={label} />
    </ActionForm>
  );
}
