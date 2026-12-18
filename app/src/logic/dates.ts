/** Date helpers that work in the user's IANA time zone (pure, no SDKs). */

const partsFmtCache = new Map<string, Intl.DateTimeFormat>();

function fmt(timeZone: string): Intl.DateTimeFormat {
  let f = partsFmtCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    partsFmtCache.set(timeZone, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function zonedParts(ms: number, timeZone: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of fmt(timeZone).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year ?? 0,
    month: out.month ?? 0,
    day: out.day ?? 0,
    hour: (out.hour ?? 0) % 24,
    minute: out.minute ?? 0,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** yyyy-mm-dd for the instant `ms` as seen in `timeZone`. Journal doc ids use this. */
export function dateKey(ms: number, timeZone: string): string {
  const p = zonedParts(ms, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** yyyy-mm, matching UserProfile.spendMonth. */
export function monthKey(ms: number, timeZone: string): string {
  return dateKey(ms, timeZone).slice(0, 7);
}

/** Valid local "HH:mm" (00:00..23:59). */
export function isValidHHmm(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** Accepts "8:30", "0830", "20:30" and returns "HH:mm", or null if not a time. */
export function normalizeHHmm(input: string): string | null {
  const s = input.trim();
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** True once local time in `timeZone` has reached the evening "HH:mm". */
export function isEveningNow(ms: number, timeZone: string, eveningTime: string): boolean {
  if (!isValidHHmm(eveningTime)) return false;
  const p = zonedParts(ms, timeZone);
  const [h, m] = eveningTime.split(':').map(Number) as [number, number];
  return p.hour * 60 + p.minute >= h * 60 + m;
}

/** Friendly label for a date key relative to today ("Today", "Yesterday", or "Mon, Dec 15"). */
export function dayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return 'Today';
  const [y, mo, d] = key.split('-').map(Number) as [number, number, number];
  const [ty, tmo, td] = todayKey.split('-').map(Number) as [number, number, number];
  const diffDays = Math.round((Date.UTC(ty, tmo - 1, td) - Date.UTC(y, mo - 1, d)) / 86_400_000);
  if (diffDays === 1) return 'Yesterday';
  return new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** Device time zone with a safe fallback. */
export function fallbackTimeZone(candidate: string | null | undefined): string {
  if (candidate) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate });
      return candidate;
    } catch {
      // fall through
    }
  }
  return 'UTC';
}
