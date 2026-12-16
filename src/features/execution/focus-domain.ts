/**
 * Pure rules for the Focus session (WI-027): the ring's target, what is left, and how the
 * intention and the learned line are kept in the session's existing notes.
 */
export const INTENTION_MAX = 140;
export const LEARNED_MAX = 200;
const NOTES_MAX = 1000;

/** The ambient sounds Focus offers (WI-035), by the value kept in the cookie and the form. */
export const SOUNDS = ['rain', 'brown'] as const;
export type Sound = (typeof SOUNDS)[number];
export const SOUND_NAMES: Record<Sound, string> = {
  rain: 'Rain',
  brown: 'Brown noise',
};

/**
 * The sounds that played during a session, as its notes line ("Rain, Brown noise"), from the
 * form's space-separated values. Unknown values are dropped; nothing played gives ''.
 */
export function soundsLine(value: string | null | undefined) {
  const picked = new Set((value ?? '').split(/\s+/));
  return SOUNDS.filter((s) => picked.has(s))
    .map((s) => SOUND_NAMES[s])
    .join(', ');
}

/**
 * When the ring closes: the block's planned length from the session's own start, early, on
 * time or late (WI-058: a 60-minute block begun three hours ahead is 60 minutes, not 182;
 * WI-182: one begun two minutes late is 60 minutes too, not 58). A block without a length (or an unlinked session) has no target: the ring is
 * untimed.
 */
export function focusTarget({
  startedAt,
  plannedStart,
  plannedEnd,
}: {
  startedAt: Date;
  plannedStart?: Date | null;
  plannedEnd?: Date | null;
}): Date | null {
  if (!plannedStart || !plannedEnd) return null;
  // Its whole length from its own start, whenever that is (WI-182): Done opens when the length
  // is worked, so a goal for 9:00–10:30 begun at 9:20 runs to 10:50, not to 10:30 where the
  // timer used to end twenty minutes short of what Done asks.
  const length = +plannedEnd - +plannedStart;
  return length > 0 ? new Date(+startedAt + length) : null;
}

/**
 * The ring's window, counting time already recorded on the block (WI-068). A first session
 * runs the block's length from its start (`focusTarget`). A resumed one continues where the last pause left it: the window
 * starts `doneBefore` ms before this session began and lasts the block's planned length, so
 * five minutes done of thirty resume at 25:00 left with the ring a sixth full. A block done
 * past its length reads "Time is up" at once.
 */
export function focusWindow({
  startedAt,
  plannedStart,
  plannedEnd,
  doneBefore = 0,
}: {
  startedAt: Date;
  plannedStart?: Date | null;
  plannedEnd?: Date | null;
  doneBefore?: number;
}): { start: Date; target: Date } | null {
  if (doneBefore <= 0) {
    const target = focusTarget({ startedAt, plannedStart, plannedEnd });
    if (!target) return null;
    // The planned length from its own start, so a 20-minute block reads "of 20 min" (WI-069)
    // whenever it is begun (WI-182).
    return { start: startedAt, target };
  }
  if (!plannedStart || !plannedEnd) return null;
  const length = +plannedEnd - +plannedStart;
  if (length <= 0) return null;
  const start = new Date(+startedAt - doneBefore);
  return { start, target: new Date(+start + Math.max(length, doneBefore)) };
}

/** Time recorded on a block's finished sessions, in ms: what a resume continues from. */
export function recordedBefore(
  sessions: { startedAt: Date; endedAt: Date | null }[],
) {
  return sessions.reduce(
    (n, s) => n + (s.endedAt ? Math.max(0, +s.endedAt - +s.startedAt) : 0),
    0,
  );
}

/** A paused block's time left of its planned length, in ms (0 once the length is used). */
export function pausedLeft(
  plannedStart: Date,
  plannedEnd: Date,
  doneBefore: number,
) {
  return Math.max(0, +plannedEnd - +plannedStart - doneBefore);
}

/** How much of the ring is filled, 0 at the start and 1 at the target (clamped). */
export function ringFraction(startedAt: Date, target: Date, now: Date) {
  const total = +target - +startedAt;
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, (+now - +startedAt) / total));
}

/** Whole minutes left before the target, rounded up; 0 once it has passed. */
export function minutesLeft(target: Date, now: Date) {
  return Math.max(0, Math.ceil((+target - +now) / 60_000));
}

/** Minutes in the target window, for "22 minutes left of 60". */
export function targetMinutes(startedAt: Date, target: Date) {
  return Math.max(1, Math.round((+target - +startedAt) / 60_000));
}

/** The ring as words, for assistive technology and the pop-out window title. */
export function focusLabel(left: number, total: number) {
  if (left <= 0) return `Time is up · ${total} min`;
  return `${left} minute${left === 1 ? '' : 's'} left of ${total}`;
}

/**
 * Appends one labelled line ("Intention: …", "Learned: …", "Sound: …") to the session's notes. Existing
 * text is never replaced; an empty line adds nothing; the whole stays within the notes limit.
 */
export function appendNote(
  existing: string | null | undefined,
  label: 'Intention' | 'Learned' | 'Sound' | 'Time',
  text: string | null | undefined,
): string | null {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  const before = existing?.trim() ? existing.trimEnd() : '';
  if (!value) return before || null;
  const line = `${label}: ${value}`;
  const joined = before ? `${before}\n${line}` : line;
  return joined.length > NOTES_MAX ? joined.slice(0, NOTES_MAX) : joined;
}

/** The intention written when the session started, read back from its notes. */
export function intentionOf(notes: string | null | undefined) {
  const line = (notes ?? '')
    .split('\n')
    .find((l) => l.startsWith('Intention: '));
  return line ? line.slice('Intention: '.length) : null;
}
