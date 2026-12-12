'use client';
import { useState, useSyncExternalStore } from 'react';
import { isIanaZone, zoneLabel, zoneMatches } from '@/lib/zones';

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
  // WI-164: some four hundred zones are found by typing a city; the zone chosen so far stays
  // in the list whatever is typed, so the field never loses its value.
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const current = picked ?? chosen;
  const shown = typed
    ? options.filter((z) => z === current || zoneMatches(z, typed))
    : options;
  const matches =
    shown.length - (typed && !zoneMatches(current, typed) ? 1 : 0);
  // WI-166 (T2-8): typing a city chooses it when it names exactly one zone, so Save saves
  // what was found; with several, the owner picks one below.
  const find = (text: string) => {
    setTyped(text);
    const hits = text ? options.filter((z) => zoneMatches(z, text)) : [];
    if (hits.length === 1) setPicked(hits[0]);
  };
  return (
    <>
      <label>
        Find a city
        <input
          type="search"
          value={typed}
          onChange={(e) => find(e.target.value)}
          placeholder="Kolkata, Toronto, London"
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>
      {typed && (
        <p className="m-0 text-[13px] text-meta" role="status">
          {matches === 0
            ? 'No city by that name.'
            : matches === 1
              ? `Chosen: ${zoneLabel(current)}.`
              : `${matches} zones found; choose one below.`}
        </p>
      )}
      <label>
        Timezone
        {/* Controlled (WI-166): a city found by typing becomes the chosen zone. */}
        <select
          name="timezone"
          value={current}
          onChange={(e) => setPicked(e.target.value)}
          required
        >
          {shown.map((z) => (
            <option key={z} value={z}>
              {zoneLabel(z)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
