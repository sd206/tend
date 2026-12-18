import { defaultTimingFor, initialStatusFor, TIMING_OPTIONS, timingLabel } from '../timing';

describe('timing', () => {
  it('defaults to end of day', () => {
    expect(defaultTimingFor(undefined)).toBe('endOfDay');
    expect(defaultTimingFor({})).toBe('endOfDay');
  });
  it("uses the topic's default when set", () => {
    expect(defaultTimingFor({ defaultTiming: 'now' })).toBe('now');
    expect(defaultTimingFor({ defaultTiming: 'none' })).toBe('none');
  });
  it('maps timing to initial status', () => {
    expect(initialStatusFor('none')).toBe('none');
    expect(initialStatusFor('now')).toBe('queued');
    expect(initialStatusFor('hours')).toBe('queued');
    expect(initialStatusFor('endOfDay')).toBe('queued');
  });
  it('has the four one-tap options in order', () => {
    expect(TIMING_OPTIONS.map((o) => o.value)).toEqual(['now', 'hours', 'endOfDay', 'none']);
    expect(timingLabel('none')).toBe('Skip');
  });
});
