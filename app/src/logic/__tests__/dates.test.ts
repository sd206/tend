import { dateKey, dayLabel, isEveningNow, isValidHHmm, monthKey, normalizeHHmm, fallbackTimeZone } from '../dates';

// 2026-12-18T04:30:00Z: still Dec 17 in Chicago (UTC-6), Dec 18 in Tokyo.
const T = Date.UTC(2026, 11, 18, 4, 30);

describe('dateKey', () => {
  it('uses the user time zone, not UTC', () => {
    expect(dateKey(T, 'UTC')).toBe('2026-12-18');
    expect(dateKey(T, 'America/Chicago')).toBe('2026-12-17');
    expect(dateKey(T, 'Asia/Tokyo')).toBe('2026-12-18');
  });
  it('handles DST boundaries', () => {
    // 2026-03-08 07:59Z is 01:59 CST, still Mar 8 local
    expect(dateKey(Date.UTC(2026, 2, 8, 7, 59), 'America/Chicago')).toBe('2026-03-08');
    // 2026-03-09 04:59Z is 23:59 CDT Mar 8
    expect(dateKey(Date.UTC(2026, 2, 9, 4, 59), 'America/Chicago')).toBe('2026-03-08');
  });
  it('monthKey', () => {
    expect(monthKey(Date.UTC(2027, 0, 1, 3), 'America/Los_Angeles')).toBe('2026-12');
  });
});

describe('times', () => {
  it('validates HH:mm', () => {
    expect(isValidHHmm('20:30')).toBe(true);
    expect(isValidHHmm('24:00')).toBe(false);
    expect(isValidHHmm('8:30')).toBe(false);
  });
  it('normalizes loose input', () => {
    expect(normalizeHHmm('8:30')).toBe('08:30');
    expect(normalizeHHmm('2030')).toBe('20:30');
    expect(normalizeHHmm('25:00')).toBeNull();
    expect(normalizeHHmm('soon')).toBeNull();
  });
  it('isEveningNow compares in local time', () => {
    // 04:30Z = 22:30 Chicago (prev day)
    expect(isEveningNow(T, 'America/Chicago', '20:30')).toBe(true);
    expect(isEveningNow(T, 'UTC', '20:30')).toBe(false);
  });
});

describe('dayLabel', () => {
  it('labels today, yesterday, else a date', () => {
    expect(dayLabel('2026-12-18', '2026-12-18')).toBe('Today');
    expect(dayLabel('2026-12-17', '2026-12-18')).toBe('Yesterday');
    expect(dayLabel('2026-12-01', '2026-12-18')).toMatch(/Dec 1/);
    expect(dayLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });
});

describe('fallbackTimeZone', () => {
  it('keeps valid zones and falls back to UTC', () => {
    expect(fallbackTimeZone('America/Chicago')).toBe('America/Chicago');
    expect(fallbackTimeZone('Not/AZone')).toBe('UTC');
    expect(fallbackTimeZone(null)).toBe('UTC');
  });
});
