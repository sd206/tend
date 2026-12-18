import { describe, expect, it } from 'vitest';
import {
  hoursTierCutoff,
  inEndOfDaySubmitWindow,
  inEveningNudgeWindow,
  isAtOrAfterEvening,
  localTime,
  parseHHmm,
} from '../src/research/timing';

const at = (iso: string) => Date.parse(iso);

describe('localTime', () => {
  it('converts to the user zone (Chicago is UTC-6 in December)', () => {
    expect(localTime(at('2026-12-18T02:15:00Z'), 'America/Chicago')).toEqual({ date: '2026-12-17', month: '2026-12', minutes: 20 * 60 + 15 });
  });
  it('falls back to UTC for an invalid zone', () => {
    expect(localTime(at('2026-12-18T02:15:00Z'), 'Not/AZone').minutes).toBe(2 * 60 + 15);
  });
});

describe('parseHHmm', () => {
  it('parses and falls back to the default evening time', () => {
    expect(parseHHmm('07:05')).toBe(425);
    expect(parseHHmm('nope')).toBe(20 * 60 + 30);
  });
});

describe('inEndOfDaySubmitWindow', () => {
  // Evening 20:30 in Chicago (UTC-6). Hourly ticks at UTC :00 = local :00.
  const ticks = Array.from({ length: 24 }, (_, h) => at(`2026-12-18T${String(h).padStart(2, '0')}:00:00Z`));

  it('matches exactly one hourly tick per day, ~2.5h before evening', () => {
    const hits = ticks.filter((t) => inEndOfDaySubmitWindow(t, 'America/Chicago', '20:30'));
    expect(hits).toHaveLength(1);
    expect(localTime(hits[0], 'America/Chicago').minutes).toBe(18 * 60);
  });

  it('matches exactly one tick for a :30 offset zone (India) and midnight-crossing evening', () => {
    expect(ticks.filter((t) => inEndOfDaySubmitWindow(t, 'Asia/Kolkata', '21:00'))).toHaveLength(1);
    expect(ticks.filter((t) => inEndOfDaySubmitWindow(t, 'UTC', '01:00'))).toHaveLength(1);
    expect(inEndOfDaySubmitWindow(at('2026-12-18T22:00:00Z'), 'UTC', '01:00')).toBe(true);
  });
});

describe('evening checks', () => {
  it('nudge window is the hour starting at eveningTime', () => {
    expect(inEveningNudgeWindow(at('2026-12-18T20:30:00Z'), 'UTC', '20:30')).toBe(true);
    expect(inEveningNudgeWindow(at('2026-12-18T21:29:00Z'), 'UTC', '20:30')).toBe(true);
    expect(inEveningNudgeWindow(at('2026-12-18T21:30:00Z'), 'UTC', '20:30')).toBe(false);
    expect(inEveningNudgeWindow(at('2026-12-18T20:00:00Z'), 'UTC', '20:30')).toBe(false);
  });
  it('isAtOrAfterEvening', () => {
    expect(isAtOrAfterEvening(at('2026-12-18T19:00:00Z'), 'UTC', '20:30')).toBe(false);
    expect(isAtOrAfterEvening(at('2026-12-18T23:00:00Z'), 'UTC', '20:30')).toBe(true);
  });
  it('hours cutoff is HOURS_TIER_DELAY_H back', () => {
    expect(hoursTierCutoff(10 * 3600_000, 3)).toBe(7 * 3600_000);
  });
});
