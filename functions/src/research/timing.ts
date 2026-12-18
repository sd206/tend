/**
 * Time-zone aware timing windows. Pure, no Firebase imports.
 * The scheduled functions run hourly at UTC :00; every window here is 60 minutes
 * wide so exactly one hourly tick lands in it for any zone (incl. :30/:45 offsets).
 */
import { DEFAULT_EVENING_TIME, HOURS_TIER_DELAY_H } from '../shared/model';

const MIN_PER_DAY = 24 * 60;

export interface LocalTime {
  /** yyyy-mm-dd in the zone. */
  date: string;
  /** yyyy-mm in the zone. */
  month: string;
  /** Minutes since local midnight, 0..1439. */
  minutes: number;
}

/** Local calendar date and minute-of-day for an instant in an IANA zone. Falls back to UTC on a bad zone. */
export function localTime(nowMs: number, timeZone: string): LocalTime {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  }
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(nowMs))) parts[p.type] = p.value;
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    month: `${parts.year}-${parts.month}`,
    minutes: hour * 60 + minute,
  };
}

/** Parses "HH:mm" to minutes since midnight; invalid input falls back to DEFAULT_EVENING_TIME. */
export function parseHHmm(value: string | undefined): number {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((value ?? '').trim());
  if (!m) return parseHHmm(DEFAULT_EVENING_TIME);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minutes from `from` forward to `to` on a 24h clock (0..1439). */
function forwardDiff(from: number, to: number): number {
  return (((to - from) % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
}

/**
 * True when local time is in the endOfDay submit window: (lead-1h, lead] before eveningTime.
 * With the default lead of 3h and evening 20:30 that is 17:30 <= t < 18:30, i.e. the one
 * hourly tick that lands 2-3 hours before evening, leaving the batch time to finish.
 */
export function inEndOfDaySubmitWindow(
  nowMs: number,
  timeZone: string,
  eveningTime: string | undefined,
  leadHours = 3,
): boolean {
  const { minutes } = localTime(nowMs, timeZone);
  const untilEvening = forwardDiff(minutes, parseHHmm(eveningTime));
  return untilEvening > (leadHours - 1) * 60 && untilEvening <= leadHours * 60;
}

/** True during the first hour starting at eveningTime (when a pending nudge is sent). */
export function inEveningNudgeWindow(nowMs: number, timeZone: string, eveningTime: string | undefined): boolean {
  const { minutes } = localTime(nowMs, timeZone);
  return forwardDiff(parseHHmm(eveningTime), minutes) < 60;
}

/** True when local time today is at or after eveningTime (results landing now can nudge immediately). */
export function isAtOrAfterEvening(nowMs: number, timeZone: string, eveningTime: string | undefined): boolean {
  return localTime(nowMs, timeZone).minutes >= parseHHmm(eveningTime);
}

/** createdAt cutoff: 'hours' ideas created at or before this are eligible. */
export function hoursTierCutoff(nowMs: number, delayH = HOURS_TIER_DELAY_H): number {
  return nowMs - delayH * 60 * 60 * 1000;
}
