/**
 * All runtime configuration, read from EXPO_PUBLIC_* env vars (see .env.example).
 * Expo inlines `process.env.EXPO_PUBLIC_X` at build time, so each var must be
 * referenced literally (no dynamic lookups).
 */

const env = (v: string | undefined, fallback = ''): string => (v && v.trim() ? v.trim() : fallback);

export const USE_EMULATORS = env(process.env.EXPO_PUBLIC_USE_EMULATORS) === '1';

export const firebaseConfig = {
  apiKey: env(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, USE_EMULATORS ? 'demo-api-key' : ''),
  authDomain: env(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN),
  // "demo-" project ids make the emulators run without a real project.
  projectId: env(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, USE_EMULATORS ? 'demo-tend' : ''),
  storageBucket: env(process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET, USE_EMULATORS ? 'demo-tend.appspot.com' : ''),
  messagingSenderId: env(process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  appId: env(process.env.EXPO_PUBLIC_FIREBASE_APP_ID),
};

export const FUNCTIONS_REGION = env(process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION, 'us-central1');

export const EMULATOR_HOST = env(process.env.EXPO_PUBLIC_EMULATOR_HOST, 'localhost');
export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, storage: 9199, functions: 5001 } as const;

export const googleClientIds = {
  webClientId: env(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
  iosClientId: env(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID),
  androidClientId: env(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID),
};

/**
 * Google OAuth scopes. Phase 1 only needs sign-in (openid/profile/email are
 * added by the provider). The rest are listed for later phases (calendar
 * context, Google Tasks sync, a per-topic Drive doc) and are NOT requested yet:
 * asking early would scare people off at sign-in. Flip REQUEST_EXTRA_SCOPES
 * when a phase needs them.
 */
export const GOOGLE_FUTURE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/drive.file',
] as const;
export const REQUEST_EXTRA_SCOPES = false;
export const GOOGLE_SCOPES: string[] = [
  'openid',
  'profile',
  'email',
  ...(REQUEST_EXTRA_SCOPES ? GOOGLE_FUTURE_SCOPES : []),
];

export const EAS_PROJECT_ID = env(process.env.EXPO_PUBLIC_EAS_PROJECT_ID);

/** True when enough config exists to talk to a real Firebase project. */
export const isFirebaseConfigured = (): boolean =>
  USE_EMULATORS || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
