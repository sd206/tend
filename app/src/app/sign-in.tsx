import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { GoogleAuthProvider, signInAnonymously, signInWithCredential } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { GOOGLE_SCOPES, googleClientIds, isFirebaseConfigured, USE_EMULATORS } from '@/config';
import { auth } from '@/services/firebase';
import { Button, Muted, Screen, styles } from '@/ui/components';
import { space } from '@/ui/theme';

WebBrowser.maybeCompleteAuthSession();

const platformClientId =
  Platform.OS === 'ios'
    ? googleClientIds.iosClientId
    : Platform.OS === 'android'
      ? googleClientIds.androidClientId
      : googleClientIds.webClientId;

function GoogleButton({ onError }: { onError: (m: string) => void }) {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    ...googleClientIds,
    scopes: GOOGLE_SCOPES,
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (response?.type !== 'success') {
      if (response) setBusy(false);
      return;
    }
    const idToken = response.params.id_token ?? response.authentication?.idToken;
    if (!idToken) {
      onError('Google did not return a sign-in token. Please try again.');
      setBusy(false);
      return;
    }
    signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
      .catch((e) => onError(`Sign-in didn't finish: ${String(e?.message ?? e)}`))
      .finally(() => setBusy(false));
  }, [response, onError]);

  return (
    <Button
      label="Continue with Google"
      disabled={!request}
      busy={busy}
      onPress={() => {
        setBusy(true);
        promptAsync().catch(() => setBusy(false));
      }}
    />
  );
}

export default function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const [devBusy, setDevBusy] = useState(false);

  return (
    <Screen>
      <View style={{ marginTop: 96, gap: space.md }}>
        <Text style={[styles.title, { fontSize: 34 }]}>Tend</Text>
        <Text style={styles.body}>A quiet place to catch ideas, look into them, and close the day.</Text>
      </View>
      <View style={{ marginTop: space.xl, gap: space.md }}>
        {platformClientId ? (
          <GoogleButton onError={setError} />
        ) : (
          <Muted>Google sign-in needs its client id for this platform (see .env.example).</Muted>
        )}
        {USE_EMULATORS ? (
          <Button
            kind="secondary"
            label="Use without account (dev)"
            busy={devBusy}
            onPress={() => {
              setDevBusy(true);
              signInAnonymously(auth)
                .catch((e) => setError(`Emulator sign-in failed: ${String(e?.message ?? e)}`))
                .finally(() => setDevBusy(false));
            }}
          />
        ) : null}
        {!isFirebaseConfigured() ? <Muted>Firebase isn't configured yet. Copy .env.example to .env.</Muted> : null}
        {error ? <Muted>{error}</Muted> : null}
      </View>
    </Screen>
  );
}
