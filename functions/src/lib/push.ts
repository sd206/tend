/** Expo push notifications via plain fetch. No Firebase imports. */
import type { NudgeMessage } from '../research/nudge';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

export function isExpoPushToken(token: string | undefined): token is string {
  return !!token && /^(Exponent|Expo)PushToken\[[^\]]+\]$/.test(token);
}

/** Returns true when Expo accepted the message. Never throws. */
export async function sendExpoPush(
  token: string,
  msg: NudgeMessage,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!isExpoPushToken(token)) return false;
  try {
    const res = await fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: token, title: msg.title, body: msg.body, sound: 'default', data: { type: 'reading' } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return false;
    const json = (await res.json().catch(() => null)) as { data?: { status?: string } } | null;
    return json?.data?.status !== 'error';
  } catch {
    return false;
  }
}
