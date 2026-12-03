import { hhmm } from '@/lib/time';

/**
 * Rumi's reminders (WI-150, ADR-035), by the owner's rules of 2026-12-02: told before, and
 * called out after. An hour before the day's first block, the whole day's plan; thirty minutes
 * before each block, one reminder; ten minutes after a block's start with nothing begun, one
 * more. Each carries the streak and one quotation, in Hinglish, firmly. Pure.
 */
const PLAN_LEAD_MIN = 60;
const SOON_LEAD_MIN = 30;
const LATE_AFTER_MIN = 10;
/** A block this long past its start is no longer called out; the day's close handles it. */
const LATE_WINDOW_MIN = 60;

export type ReminderBlock = {
  id: string;
  title: string;
  status: string;
  plannedStart: Date;
  plannedEnd: Date;
  /** A session was recorded against it, running or ended. */
  recorded: boolean;
};
export type Due =
  | { kind: 'plan'; first: ReminderBlock; blocks: ReminderBlock[] }
  | { kind: 'soon' | 'late'; block: ReminderBlock };

const MIN = 60_000;
const open = (b: ReminderBlock) => b.status === 'PLANNED' && !b.recorded;

export function remindersDue(input: {
  blocks: ReminderBlock[];
  now: Date;
  /** A session is running: nothing is called out while the owner is working. */
  running: boolean;
  /** The day is a rest day or already closed. */
  off: boolean;
}): Due[] {
  const { now } = input;
  if (input.off) return [];
  const day = input.blocks
    .filter((b) => !['CANCELLED', 'SKIPPED'].includes(b.status))
    .sort((a, b) => +a.plannedStart - +b.plannedStart);
  const due: Due[] = [];
  const first = day[0];
  if (
    first &&
    open(first) &&
    +now >= +first.plannedStart - PLAN_LEAD_MIN * MIN &&
    now < first.plannedStart
  )
    due.push({ kind: 'plan', first, blocks: day });
  for (const b of day.filter(open)) {
    const start = +b.plannedStart;
    if (+now >= start - SOON_LEAD_MIN * MIN && +now < start)
      due.push({ kind: 'soon', block: b });
    else if (
      !input.running &&
      +now >= start + LATE_AFTER_MIN * MIN &&
      +now < Math.min(+b.plannedEnd, start + LATE_WINDOW_MIN * MIN)
    )
      due.push({ kind: 'late', block: b });
  }
  return due;
}

export type ReminderStreak = { current: number; todayCounts: boolean };

/** The evening wrap is due from this hour of the owner's day, once. */
export const WRAP_HOUR = 21;
/**
 * The evening wrap (WI-150): what today recorded, whether the day counts, and how tomorrow
 * starts. While today is still open it says what closes it before midnight. On a Sunday it
 * adds the week. One text for the inbox and the lock screen: it names no block.
 */
export function wrapText(input: {
  streak: ReminderStreak;
  todayMinutes: number;
  /** Tomorrow's first block as "09:00", or null. */
  tomorrowFirst: string | null;
  /** Sunday only: the week's sessions against the commitment, and problems solved alone. */
  week: { done: number; target: number; solved: number } | null;
}) {
  const { streak: s, todayMinutes: m } = input;
  const day = s.todayCounts
    ? `Aaj ka din gin liya gaya: ${m} minute record hue. Streak: Day ${s.current}.`
    : s.current
      ? `Aaj abhi khula hai: ${Math.min(m, 25)} of 25 minute. Raat 12 baje se pehle 25 minute ya ek problem kar lo, warna Day ${s.current} yahin rukega.`
      : `Aaj kuch record nahi hua: ${Math.min(m, 25)} of 25 minute. Raat 12 baje se pehle 25 minute ya ek problem se streak shuru ho sakta hai.`;
  const tomorrow = input.tomorrowFirst
    ? ` Kal pehla block ${input.tomorrowFirst} par hai.`
    : ' Kal ke liye koi block nahi hai; ek rakh lo.';
  const w = input.week;
  const week = w
    ? ` Is hafte: ${w.done} of ${w.target} sessions, ${w.solved} ${w.solved === 1 ? 'problem' : 'problems'} apne dum par.${w.done >= w.target ? ' Vaada poora hua.' : ` Vaade se ${w.target - w.done} kam.`}`
    : '';
  return {
    title: s.todayCounts ? 'Aaj ka saar' : 'Aaj abhi khula hai',
    text: `${day}${tomorrow}${week}`,
  };
}
const streakWords = (s: ReminderStreak) =>
  s.current
    ? s.todayCounts
      ? `Streak: Day ${s.current}, aaj ka din gin liya gaya.`
      : `Streak: Day ${s.current}. Aaj ka din abhi khula hai.`
    : s.todayCounts
      ? 'Streak: Day 1. Shuruaat ho gayi.'
      : 'Streak abhi shuru nahi hua. 25 minute ya ek problem se aaj shuru hoga.';
const quoted = (q: { text: string; by: string }) => `“${q.text}” — ${q.by}`;

/**
 * The words of one reminder. `body` is the inbox's full text with the blocks' names; `push`
 * is what a lock screen may show: times, the streak and the quotation, never a block's title.
 */
export function reminderText(
  due: Due,
  ctx: {
    zone: string;
    now: Date;
    streak: ReminderStreak;
    quote: { text: string; by: string };
  },
) {
  const { zone, streak, quote } = ctx;
  const tail = `${streakWords(streak)} ${quoted(quote)}`;
  if (due.kind === 'plan') {
    const list = due.blocks
      .map((b) => `${hhmm(b.plannedStart, zone)} ${b.title}`)
      .join(' · ');
    const n = due.blocks.length;
    const first = hhmm(due.first.plannedStart, zone);
    return {
      title: 'Aaj ka plan',
      body: `Aaj ka plan: ${list}. Pehla block ${first} par hai, ek ghante mein. Tayyar ho jao. ${tail}`,
      push: `Aaj ${n} ${n === 1 ? 'block' : 'blocks'} hain, pehla ${first} par. Tayyar ho jao. ${tail}`,
    };
  }
  const at = hhmm(due.block.plannedStart, zone);
  if (due.kind === 'soon') {
    const left = Math.max(
      1,
      Math.ceil((+due.block.plannedStart - +ctx.now) / MIN),
    );
    return {
      title: `${left} minute mein: ${due.block.title}`,
      body: `${due.block.title} ${at} par shuru hoga, ${left} minute mein. Jagah par baith jao aur Start dabao. ${tail}`,
      push: `${at} ka block ${left} minute mein shuru hoga. Jagah par baith jao. ${tail}`,
    };
  }
  const late = Math.floor((+ctx.now - +due.block.plannedStart) / MIN);
  return {
    title: `Shuru nahi hua: ${due.block.title}`,
    body: `${due.block.title} ${at} par shuru hona tha. ${late} minute nikal gaye aur kuch record nahi hua. Abhi Start dabao, ya ise saaf-saaf aage badhao. ${tail}`,
    push: `${at} ka block shuru nahi hua. ${late} minute nikal gaye. Abhi Start dabao. ${tail}`,
  };
}
