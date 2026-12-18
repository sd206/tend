/**
 * Firebase singletons (Auth, Firestore, Storage, Functions) for app/ only.
 * Emulators are used when EXPO_PUBLIC_USE_EMULATORS=1.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  type Auth,
  type Persistence,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';
import { Platform } from 'react-native';

import { EMULATOR_HOST, EMULATOR_PORTS, firebaseConfig, FUNCTIONS_REGION, USE_EMULATORS } from '@/config';

function nativePersistence(): Persistence {
  // getReactNativePersistence only exists in firebase/auth's react-native
  // build (Metro picks it via the "react-native" export condition); the
  // default TS types don't declare it, hence the typed require.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rnAuth = require('firebase/auth') as {
    getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
  };
  return rnAuth.getReactNativePersistence(AsyncStorage);
}

function init(): { app: FirebaseApp; auth: Auth; db: Firestore; storage: FirebaseStorage; functions: Functions } {
  // getApps() guards against double init on Fast Refresh.
  const reused = getApps().length > 0;
  const app = reused ? getApp() : initializeApp(firebaseConfig);
  const auth = reused
    ? getAuth(app)
    : initializeAuth(app, {
        persistence: Platform.OS === 'web' ? browserLocalPersistence : nativePersistence(),
      });
  const db = reused
    ? getFirestore(app)
    : initializeFirestore(app, {
        ignoreUndefinedProperties: true,
        // Web: IndexedDB cache survives reloads. Native: the JS SDK has no disk
        // cache on React Native, so writes are optimistic in memory and sync when
        // online (pending writes are lost if the app is killed while offline).
        localCache:
          Platform.OS === 'web'
            ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            : memoryLocalCache(),
      });
  const storage = getStorage(app);
  const functions = getFunctions(app, FUNCTIONS_REGION);

  if (USE_EMULATORS && !reused) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
    connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
    connectStorageEmulator(storage, EMULATOR_HOST, EMULATOR_PORTS.storage);
    connectFunctionsEmulator(functions, EMULATOR_HOST, EMULATOR_PORTS.functions);
  }
  return { app, auth, db, storage, functions };
}

export const { app, auth, db, storage, functions } = init();

/** Typed callables implemented in functions/. */
export const callables = {
  transcribeIdea: httpsCallable<{ ideaId: string }, unknown>(functions, 'transcribeIdea'),
  writeJournalEntry: httpsCallable<
    { date: string; rawAnswer: string; mood?: 1 | 2 | 3 | 4 | 5; doneToday: string[] },
    unknown
  >(functions, 'writeJournalEntry'),
};
