/**
 * Native share sheet -> capture screen, via expo-share-intent (config plugin in
 * app.json; needs a development build, not Expo Go).
 */
import { router } from 'expo-router';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import { useEffect, type ReactNode } from 'react';

import { extractUrl } from '@/logic/url';

export function ShareProvider({ children }: { children: ReactNode }) {
  return <ShareIntentProvider options={{ resetOnBackground: true }}>{children}</ShareIntentProvider>;
}

/** Mount inside the signed-in area: routes an incoming share to /capture. */
export function ShareBridge() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  useEffect(() => {
    if (!hasShareIntent) return;
    const url = shareIntent.webUrl ?? extractUrl(shareIntent.text) ?? '';
    const title = shareIntent.meta?.title ?? '';
    const text = url && shareIntent.text?.trim() === url ? '' : (shareIntent.text ?? '');
    router.push({ pathname: '/capture', params: { url, text: text || title } });
    resetShareIntent();
  }, [hasShareIntent, shareIntent, resetShareIntent]);
  return null;
}
