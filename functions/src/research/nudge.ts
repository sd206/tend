/** Evening "new reads" push notification logic. Pure. */

export interface NudgeState {
  /** Titles waiting to be announced. */
  pendingReadingNudge?: string[];
  /** yyyy-mm-dd (user zone) of the last nudge sent. */
  lastNudgeDate?: string;
}

export interface NudgeMessage {
  title: string;
  body: string;
}

/** "2 new reads: X, Y" (lists at most 3 titles). */
export function buildNudgeMessage(titles: string[]): NudgeMessage | null {
  const clean = [...new Set(titles.map((t) => t.trim()).filter(Boolean))];
  if (clean.length === 0) return null;
  const shown = clean.slice(0, 3).join(', ');
  const more = clean.length > 3 ? `, +${clean.length - 3} more` : '';
  const n = clean.length;
  return { title: 'Tend', body: `${n} new read${n === 1 ? '' : 's'}: ${shown}${more}` };
}

export type NudgeDecision =
  | { action: 'send'; titles: string[] }
  | { action: 'defer'; titles: string[] }
  | { action: 'none' };

/**
 * Called when new results land (or on the hourly tick with no new titles).
 * - Sends at most once per local date.
 * - Sends right away only when it's at/after eveningTime (or in the nudge window); else defers.
 */
export function decideNudge(input: {
  state: NudgeState;
  newTitles: string[];
  localDate: string;
  eveningReached: boolean;
  hasPushToken: boolean;
}): NudgeDecision {
  const titles = [...(input.state.pendingReadingNudge ?? []), ...input.newTitles].filter(Boolean);
  if (titles.length === 0) return { action: 'none' };
  if (!input.hasPushToken) return { action: 'none' };
  const alreadyToday = input.state.lastNudgeDate === input.localDate;
  if (input.eveningReached && !alreadyToday) return { action: 'send', titles };
  return { action: 'defer', titles };
}
