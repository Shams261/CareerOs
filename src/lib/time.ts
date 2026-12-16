import { addDays, differenceInMinutes } from 'date-fns';
import {
  formatInTimeZone,
  fromZonedTime,
  getTimezoneOffset,
} from 'date-fns-tz';
import { checkDay } from './day';
/** "08:00" … "23:59". No Zod here: client code imports this module (WI-123). */
export const isLocalTime = (value: string) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
export const dayKey = (date: Date, zone: string) =>
  formatInTimeZone(date, zone, 'yyyy-MM-dd');
/** Whether a local wall time exists on that day (it does not inside a spring-forward gap). */
export function wallTimeExists(day: string, time: string, zone: string) {
  const result = fromZonedTime(`${day}T${time}:00`, zone);
  return (
    formatInTimeZone(result, zone, 'yyyy-MM-dd HH:mm') === `${day} ${time}`
  );
}
export function localInstant(day: string, time: string, zone: string) {
  checkDay(day);
  if (!isLocalTime(time)) throw new Error('Enter a time as HH:MM.');
  if (!isTimeZone(zone)) throw new Error('Use a valid IANA timezone');
  if (!wallTimeExists(day, time, zone))
    throw new Error('This local time does not exist during the DST transition');
  return fromZonedTime(`${day}T${time}:00`, zone);
}
/**
 * The moment a repeated local time is reached (a reminder's time, a day's midnight): inside a
 * spring-forward gap that is when the clock jumps past it (02:30 → 03:30 in Toronto), instead
 * of an error that stopped the whole reminder run (WI-145). A threshold only: plans never use
 * it, since ADR-003 never shifts a time into a plan (`routineOccurrence` skips such a day).
 */
export function repeatedInstant(day: string, time: string, zone: string) {
  checkDay(day);
  if (!isLocalTime(time)) throw new Error('Enter a time as HH:MM.');
  if (!isTimeZone(zone)) throw new Error('Use a valid IANA timezone');
  const result = fromZonedTime(`${day}T${time}:00`, zone);
  if (wallTimeExists(day, time, zone)) return result;
  const gap =
    getTimezoneOffset(zone, new Date(+result + 12 * 3600000)) -
    getTimezoneOffset(zone, new Date(+result - 12 * 3600000));
  return new Date(+result + Math.max(0, gap));
}
export function dayBounds(day: string, zone: string) {
  return {
    start: repeatedInstant(day, '00:00', zone),
    end: repeatedInstant(
      addDays(new Date(`${day}T12:00:00Z`), 1)
        .toISOString()
        .slice(0, 10),
      '00:00',
      zone,
    ),
  };
}
/** A DATE label ("2026-10-28") shown as "28 Oct"; never an instant, so no zone is involved. */
export const shortDate = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'd MMM');
/** A DATE label shown as "Thu 22 Oct". */
export const weekdayDate = (day: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', 'EEE d MMM');
/**
 * The Target's date (WI-088): since WI-167 (UX-12, T2-18) short like every other date,
 * "Fri 5 Feb", with the year when it is not this year's ("Thu 1 Jan 2099").
 */
export const longDate = (day: string, thisYear = new Date().getUTCFullYear()) =>
  formatInTimeZone(
    new Date(`${day}T12:00:00Z`),
    'UTC',
    Number(day.slice(0, 4)) === thisYear ? 'EEE d MMM' : 'EEE d MMM yyyy',
  );
/** A clock time as data, 24-hour ("21:30"): form values, comparisons and what Rumi is sent. */
export const hhmm = (date: Date, zone: string) =>
  formatInTimeZone(date, zone, 'HH:mm');
/**
 * A clock time as the screen shows it, 12-hour ("9:30 PM"): the owner's choice of 2026-12-14
 * (WI-178). Every time a person reads goes through here; `hhmm` stays for data.
 */
export const clockTime = (date: Date, zone: string) =>
  formatInTimeZone(date, zone, 'h:mm a');
/**
 * A goal's time as its start and end (WI-183, the owner's ask of 2026-12-16): "7:45 – 8:15 PM",
 * the AM or PM said once when both share it, "11:30 AM – 12:15 PM" when they do not.
 */
export function clockRange(start: Date, end: Date, zone: string) {
  const from = clockTime(start, zone);
  const to = clockTime(end, zone);
  if (+end <= +start) return from;
  return from.slice(-2) === to.slice(-2)
    ? `${from.slice(0, -3)} – ${to}`
    : `${from} – ${to}`;
}
export function minutes(start: Date, end: Date) {
  return Math.max(0, differenceInMinutes(end, start));
}
