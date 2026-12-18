/**
 * Capture as a modal, reached from the share sheet (see services/shareIntent)
 * or a deep link: tend://capture?url=https://...&text=...
 */
import { router, useLocalSearchParams } from 'expo-router';

import { CaptureForm } from '@/ui/CaptureForm';
import { Screen } from '@/ui/components';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default function CaptureModal() {
  const params = useLocalSearchParams<{ url?: string; text?: string }>();
  const url = first(params.url);
  return (
    <Screen>
      <CaptureForm
        initialUrl={url}
        initialText={first(params.text)}
        source={url ? 'share' : 'text'}
        onSaved={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </Screen>
  );
}
