import type { ResearchStatus, ResearchTiming, Topic } from '@shared/model';

export interface TimingOption {
  value: ResearchTiming;
  label: string;
  hint: string;
}

/** The one-tap research timing row, in display order. */
export const TIMING_OPTIONS: readonly TimingOption[] = [
  { value: 'now', label: 'Now', hint: 'Quick look in a minute or two' },
  { value: 'hours', label: 'In a few hours', hint: 'A deeper look later today' },
  { value: 'endOfDay', label: 'End of day', hint: 'Thorough, ready for your evening' },
  { value: 'none', label: 'Skip', hint: 'Just keep the note' },
] as const;

export const DEFAULT_TIMING: ResearchTiming = 'endOfDay';

/** Preselected timing: the topic's default if it has one, else End of day. */
export function defaultTimingFor(topic: Pick<Topic, 'defaultTiming'> | null | undefined): ResearchTiming {
  return topic?.defaultTiming ?? DEFAULT_TIMING;
}

/** Initial research status for a fresh capture. */
export function initialStatusFor(timing: ResearchTiming): ResearchStatus {
  return timing === 'none' ? 'none' : 'queued';
}

export function timingLabel(t: ResearchTiming): string {
  return TIMING_OPTIONS.find((o) => o.value === t)?.label ?? t;
}
