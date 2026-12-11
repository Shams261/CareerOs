/**
 * Study Nudges (WI-028) and the coach of WI-039: what is left of them since WI-153 retired the
 * nudges themselves (WI-163 deleted their rules). The stored setting still holds the owner's
 * quiet hours, which the reminder job and Settings read, and the language of Rumi's lines.
 */
export type NudgeSetting = {
  morningEnabled: boolean;
  morningTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  /** Weekday bits, Monday = 1 … Sunday = 64. */
  days: number;
  onlyStudyDays: boolean;
  quietStart: string;
  quietEnd: string;
  /** Paused through this owner-calendar day ("yyyy-MM-dd"), or null. */
  pausedUntil: string | null;
  studyCategories: string[];
  /** WI-039: nudge once a study block's start has passed by `blockStartMinutes`. */
  blockStartEnabled: boolean;
  blockStartMinutes: number;
  /** WI-101: Rumi writes the lines; the templates stay as the fallback. */
  rumiLines: boolean;
  /** WI-101: the afternoon line, only while Rumi writes the lines. */
  middayEnabled: boolean;
  middayTime: string;
  /** "Too many" on a line pauses the afternoon one through this day ("yyyy-MM-dd"), or null. */
  middayPausedUntil: string | null;
  /** WI-109: the times follow when study starts; parts turned off by feedback; the last change. */
  learnTimes?: boolean;
  pausedByFeedback?: string[];
  learnedNote?: string | null;
};
export const DEFAULT_NUDGES: NudgeSetting = {
  morningEnabled: false,
  morningTime: '08:00',
  eveningEnabled: false,
  eveningTime: '19:30',
  days: 31,
  onlyStudyDays: true,
  quietStart: '22:00',
  quietEnd: '07:30',
  pausedUntil: null,
  studyCategories: ['DSA', 'Technical'],
  blockStartEnabled: false,
  blockStartMinutes: 15,
  rumiLines: false,
  middayEnabled: false,
  middayTime: '13:00',
  middayPausedUntil: null,
};
/** The languages Rumi's lines come in (WI-101; `AgentSetting.lineLanguage`). */
export type LineLanguage = 'en' | 'hinglish';
export const readLineLanguage = (value: unknown): LineLanguage =>
  value === 'hinglish' ? 'hinglish' : 'en';

const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
/** Quiet hours may wrap midnight ("22:00"–"07:30"); equal ends mean no quiet hours. */
export function inQuietHours(local: string, start: string, end: string) {
  const m = minutesOf(local),
    s = minutesOf(start),
    e = minutesOf(end);
  if (s === e) return false;
  return s < e ? m >= s && m < e : m >= s || m < e;
}
