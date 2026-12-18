import { describe, expect, it } from 'vitest';
import { buildNudgeMessage, decideNudge } from '../src/research/nudge';

describe('buildNudgeMessage', () => {
  it('formats counts and titles', () => {
    expect(buildNudgeMessage(['X', 'Y'])?.body).toBe('2 new reads: X, Y');
    expect(buildNudgeMessage(['X'])?.body).toBe('1 new read: X');
    expect(buildNudgeMessage(['A', 'B', 'C', 'D', 'E'])?.body).toBe('5 new reads: A, B, C, +2 more');
    expect(buildNudgeMessage(['', ' '])).toBeNull();
  });
});

describe('decideNudge', () => {
  const base = { localDate: '2026-12-18', hasPushToken: true };
  it('sends after evening, once per day', () => {
    expect(decideNudge({ ...base, state: {}, newTitles: ['X'], eveningReached: true })).toEqual({ action: 'send', titles: ['X'] });
    expect(decideNudge({ ...base, state: { lastNudgeDate: '2026-12-18' }, newTitles: ['X'], eveningReached: true })).toEqual({ action: 'defer', titles: ['X'] });
  });
  it('defers before evening and merges pending titles', () => {
    expect(decideNudge({ ...base, state: { pendingReadingNudge: ['A'] }, newTitles: ['B'], eveningReached: false })).toEqual({ action: 'defer', titles: ['A', 'B'] });
  });
  it('sends pending titles at evening with no new ones', () => {
    expect(decideNudge({ ...base, state: { pendingReadingNudge: ['A'] }, newTitles: [], eveningReached: true })).toEqual({ action: 'send', titles: ['A'] });
  });
  it('does nothing without titles or token', () => {
    expect(decideNudge({ ...base, state: {}, newTitles: [], eveningReached: true })).toEqual({ action: 'none' });
    expect(decideNudge({ ...base, hasPushToken: false, state: {}, newTitles: ['X'], eveningReached: true })).toEqual({ action: 'none' });
  });
});
