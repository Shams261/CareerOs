'use client';
import { useSyncExternalStore } from 'react';
import { isIanaZone, zoneLabel } from '@/lib/zones';

const never = () => () => undefined;
const browserZone = () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isIanaZone(zone) ? zone : null;
};

/**
 * The timezone select (WI-153). The server lists the zones, so the first render matches; with
 * `detect` the browser's own zone is chosen once the page is live (the first screen), else the
 * saved one stays chosen (Settings → Account).
 */
export function ZoneField({
  zones,
  value,
  detect = false,
}: {
  zones: string[];
  value: string;
  detect?: boolean;
}) {
  const found = useSyncExternalStore(never, browserZone, () => null);
  const chosen = (detect && found) || value;
  const options = zones.includes(chosen) ? zones : [...zones, chosen].sort();
  return (
    <label>
      Timezone
      {/* Keyed by the chosen zone: the detected one replaces the server's default once. */}
      <select key={chosen} name="timezone" defaultValue={chosen} required>
        {options.map((z) => (
          <option key={z} value={z}>
            {zoneLabel(z)}
          </option>
        ))}
      </select>
    </label>
  );
}
