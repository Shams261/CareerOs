import { clockTime } from '@/lib/time';
import { clockOf } from '@/lib/time-input';

/**
 * Rumi's reminders (WI-150, ADR-035), by the owner's rules of 2026-12-02: told before, and
 * called out after. An hour before the day's first goal, the whole day's plan; thirty minutes
 * before each goal, one reminder; ten minutes after a goal's start with nothing begun, one
 * more. Each carries the streak and one quotation, in Hinglish, firmly. Pure.
 *
 * Since WI-152 (ADR-036) a planned block is called a goal, the plan and the wrap count this
 * week's goals, and nothing is sent on a day with nothing planned: no morning push invents a
 * plan. The evening wrap reaches the lock screen only as a recovery (`wrapDelivery`).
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

export type ReminderStreak = {
  current: number;
  todayCounts: boolean;
  /** A run that ended yesterday (WI-184): asked back, or a point can still bring it back. */
  broke?: { was: number } | null;
  asked?: boolean;
  pointsAtGap?: number;
};

/** This week's listed goals, as counts (never a title): what the plan and the wrap add. */
export type ReminderWeek = {
  total: number;
  done: number;
  left: number;
  /** Days of the week still to come, today included. */
  daysLeft: number;
};
/**
 * "Is hafte: 5 mein se 2 goals ho gaye, 3 bache, 4 din baaki." `after` counts the days after
 * today (the evening wrap); the morning plan counts today too. Empty when the week has no goals.
 */
export function weekWords(w: ReminderWeek | null, after = false) {
  if (!w?.total) return '';
  const head = `Is hafte: ${w.total} mein se ${w.done} ${w.done === 1 ? 'goal ho gaya' : 'goals ho gaye'}`;
  if (!w.left) return `${head}. Hafte ke goals poore hue.`;
  const days = Math.max(0, w.daysLeft - (after ? 1 : 0));
  return `${head}, ${w.left} bache, ${days ? `${days} din baaki` : 'hafta aaj khatam hota hai'}.`;
}

/**
 * How the evening wrap is delivered (WI-152). At most one evening push, and only as a
 * recovery: something planned for today still has no record and no work was logged. A rest
 * day or a closed day gets nothing; a running session is never interrupted (the wrap waits);
 * otherwise the day's summary stays in the inbox without a push, in quiet hours too.
 */
export function wrapDelivery(input: {
  /** Today's planned goals that have no record and no decision. */
  unrecorded: number;
  /** Today already counts: 25 minutes recorded or a goal logged. */
  todayCounts: boolean;
  running: boolean;
  rested: boolean;
  closed: boolean;
  quiet: boolean;
}): 'none' | 'wait' | 'inbox' | 'push' {
  if (input.rested || input.closed) return 'none';
  if (input.running) return 'wait';
  return input.unrecorded > 0 && !input.todayCounts && !input.quiet
    ? 'push'
    : 'inbox';
}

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
  /** Tomorrow's first goal as "09:00", or null. */
  tomorrowFirst: string | null;
  /** Sunday only: the week's days that counted (WI-157: never sessions against a commitment). */
  week: { counted: number } | null;
  /** This week's goals; while the week has any, their count is the week's one line. */
  goals?: ReminderWeek | null;
  /** WI-164: with Practice off the words never name a problem; a goal counts the day too. */
  practice?: boolean;
}) {
  const { streak: s, todayMinutes: m } = input;
  const one = oneThing(input.practice);
  const day = s.todayCounts
    ? `Aaj ka din gin liya gaya: ${m} minute record hue. Streak: Day ${s.current}.`
    : s.current
      ? `Aaj abhi khula hai: ${Math.min(m, 25)} of 25 minute. Raat 12 baje se pehle 25 minute ya ${one} kar lo, warna Day ${s.current} yahin rukega.`
      : `Aaj kuch record nahi hua: ${Math.min(m, 25)} of 25 minute. Raat 12 baje se pehle 25 minute ya ${one} se streak shuru ho sakta hai.`;
  const tomorrow = input.tomorrowFirst
    ? ` Kal pehla goal ${clockOf(input.tomorrowFirst)} par hai.`
    : ' Kal ke liye koi goal nahi hai; ek rakh lo.';
  const w = input.week;
  const counted = weekWords(input.goals ?? null, true);
  const week = counted
    ? ` ${counted}`
    : w
      ? ` Is hafte: 7 mein se ${w.counted} ${w.counted === 1 ? 'din gina gaya' : 'din gine gaye'}.`
      : '';
  return {
    title: s.todayCounts ? 'Aaj ka saar' : 'Aaj abhi khula hai',
    text: `${day}${tomorrow}${week}`,
  };
}
/** What counts a day besides 25 minutes, in the reminders' words (WI-164). */
const oneThing = (practice = true) => (practice ? 'ek problem' : 'ek goal');
const streakWords = (s: ReminderStreak, practice = true) =>
  s.current
    ? s.todayCounts
      ? `Streak: Day ${s.current}, aaj ka din gin liya gaya.`
      : `Streak: Day ${s.current}. Aaj ka din abhi khula hai.`
    : s.broke && (s.asked || (s.pointsAtGap ?? 0) > 0)
      ? s.asked
        ? `Streak: ${s.broke.was} din ek point se ruke hain. Aaj ka din gin jaaye to wapas aa jaayenge.`
        : `Streak: ${s.broke.was} din kal ruk gaye. Aaj ek point se wapas la sakte ho.`
      : s.todayCounts
        ? 'Streak: Day 1. Shuruaat ho gayi.'
        : `Streak abhi shuru nahi hua. 25 minute ya ${oneThing(practice)} se aaj shuru hoga.`;
const quoted = (q: { text: string; by: string }) => `“${q.text}” — ${q.by}`;

/**
 * The words of one reminder. `body` is the inbox's full text with the goals' names; `push`
 * is what a lock screen may show: times, counts, the streak and the quotation, never a title.
 */
export function reminderText(
  due: Due,
  ctx: {
    zone: string;
    now: Date;
    streak: ReminderStreak;
    quote: { text: string; by: string };
    /** This week's goals, for the day's plan. */
    week?: ReminderWeek | null;
    /** WI-164: off, the streak's words never name a problem. */
    practice?: boolean;
  },
) {
  const { zone, streak, quote } = ctx;
  const tail = `${streakWords(streak, ctx.practice)} ${quoted(quote)}`;
  if (due.kind === 'plan') {
    const list = due.blocks
      .map((b) => `${clockTime(b.plannedStart, zone)} ${b.title}`)
      .join(' · ');
    const n = due.blocks.length;
    const first = clockTime(due.first.plannedStart, zone);
    const week = weekWords(ctx.week ?? null);
    const counted = week ? ` ${week}` : '';
    return {
      title: 'Aaj ka plan',
      body: `Aaj ka plan: ${list}. Pehla goal ${first} par hai, ek ghante mein. Tayyar ho jao.${counted} ${tail}`,
      push: `Aaj ${n} ${n === 1 ? 'goal hai' : 'goals hain'}, pehla ${first} par. Tayyar ho jao.${counted} ${tail}`,
    };
  }
  const at = clockTime(due.block.plannedStart, zone);
  if (due.kind === 'soon') {
    const left = Math.max(
      1,
      Math.ceil((+due.block.plannedStart - +ctx.now) / MIN),
    );
    return {
      title: `${left} minute mein: ${due.block.title}`,
      body: `${due.block.title} ${at} par shuru hoga, ${left} minute mein. Jagah par baith jao aur Start dabao. ${tail}`,
      push: `${at} ka goal ${left} minute mein shuru hoga. Jagah par baith jao. ${tail}`,
    };
  }
  const late = Math.floor((+ctx.now - +due.block.plannedStart) / MIN);
  return {
    title: `Shuru nahi hua: ${due.block.title}`,
    body: `${due.block.title} ${at} par shuru hona tha. ${late} minute nikal gaye aur kuch record nahi hua. Abhi Start dabao, ya ise saaf-saaf aage badhao. ${tail}`,
    push: `${at} ka goal shuru nahi hua. ${late} minute nikal gaye. Abhi Start dabao. ${tail}`,
  };
}

/**
 * The four reminders (WI-153), each with its own switch: Plan (the day's plan an hour before
 * the first goal), Goal (before a goal and after a start that passed), Wrap (the evening
 * recovery), and Revision (the `TECHNICAL_REVIEW` and `DSA_REVISION` preference rows). Jobs'
 * two reminders follow the Jobs switch. Pure.
 */
export type ReminderSwitches = {
  remindPlan: boolean;
  remindGoal: boolean;
  remindWrap: boolean;
  practiceOn: boolean;
  jobsOn: boolean;
};
export type Moment = Due['kind'] | 'wrap';
/** Whether one of Rumi's moments is switched on: soon and late are both the Goal reminder. */
export const momentOn = (s: ReminderSwitches, kind: Moment) =>
  kind === 'plan'
    ? s.remindPlan
    : kind === 'wrap'
      ? s.remindWrap
      : s.remindGoal;
/** The three switches on the owner's row, by the Settings row that turns each. */
export const MOMENT_FIELD = {
  plan: 'remindPlan',
  goal: 'remindGoal',
  wrap: 'remindWrap',
} as const;
export const MOMENT_LABEL = {
  plan: 'Plan',
  goal: 'Goal',
  wrap: 'Wrap',
} as const;
/** Rumi's reminder job runs for an owner while any of its three moments is on. */
export const anyMoment = (s: ReminderSwitches) =>
  s.remindPlan || s.remindGoal || s.remindWrap;

/**
 * Whether a switched-on preference row still sends (WI-153). Revision's roadmap and topic
 * part always does; its Practice part only while Practice is on; Jobs' two only while Jobs is
 * on. The retired kinds (the daily review, the check-in, the older before and after reminders
 * and the weekly review) never do: their rows stay, nothing new is created for them.
 */
export function preferenceSends(type: string, s: ReminderSwitches) {
  switch (type) {
    case 'TECHNICAL_REVIEW':
      return true;
    case 'DSA_REVISION':
      return s.practiceOn;
    case 'JOB_FOLLOW_UP':
    case 'INTERVIEW':
      return s.jobsOn;
    default:
      return false;
  }
}
