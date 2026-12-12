/**
 * A roadmap item's links (WI-167, the final audit's SEC-6). `RoadmapItem.url` and
 * `RoadmapItem.references` have no database check (unlike `jobUrl`, `problemUrl` and
 * `Resource.url`), so every way in holds them to the item form's rule, an http or https
 * address: the form (`itemInput`, `parseReferenceLines`), a bundle (`validateBundle`, which the
 * import and the publish run), the copy of the published curriculum, and an Undo's payload. A
 * stored link with any other scheme is drawn as plain text, never as a link. Pure and
 * client-safe.
 */
export function isWebUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === 'https:' || protocol === 'http:';
}

/** The address when it is http or https, else null. */
export const webUrl = (value: unknown): string | null =>
  isWebUrl(value) ? value : null;

export type WebReference = { label: string; url: string; kind?: string };

/** The references whose address is http or https; anything else is left out. */
export function webReferences(value: unknown): WebReference[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (r): r is WebReference =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as { label?: unknown }).label === 'string' &&
      isWebUrl((r as { url?: unknown }).url),
  );
}
