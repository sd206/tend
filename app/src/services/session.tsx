/**
 * Auth + profile + live user data, exposed through React context.
 * One subscription each for ideas, topics and research runs, shared by all screens.
 */
import type { Idea, ResearchRun, Topic, UserProfile } from '@shared/model';
import { getCalendars } from 'expo-localization';
import { onAuthStateChanged, signOut as fbSignOut, type User } from 'firebase/auth';
import { getDoc, limit, onSnapshot, orderBy, query, setDoc, updateDoc, type QuerySnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fallbackTimeZone } from '@/logic/dates';
import { defaultProfile, type ProfileSettingsPatch } from '@/logic/profile';
import { auth } from './firebase';
import { refs } from './paths';
import { registerForPushToken } from './push';

export function deviceTimeZone(): string {
  return fallbackTimeZone(getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
}

interface SessionValue {
  initializing: boolean;
  user: User | null;
  profile: UserProfile | null;
  timeZone: string;
  ideas: Idea[];
  ideasById: Map<string, Idea>;
  topics: Topic[];
  runs: ResearchRun[];
  updateProfile: (patch: ProfileSettingsPatch) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

function docsOf<T extends { id: string }>(snap: QuerySnapshot): T[] {
  return snap.docs.map((d) => ({ ...(d.data() as Omit<T, 'id'>), id: d.id }) as T);
}

/** Creates the profile on first sign-in, then keeps the push token fresh. */
async function ensureProfile(user: User): Promise<void> {
  const ref = refs.user(user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(
      ref,
      defaultProfile({
        uid: user.uid,
        timeZone: deviceTimeZone(),
        displayName: user.displayName,
        now: Date.now(),
      }),
    );
  }
  const token = await registerForPushToken();
  if (token && snap.data()?.expoPushToken !== token) {
    await updateDoc(ref, { expoPushToken: token });
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [runs, setRuns] = useState<ResearchRun[]>([]);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setInitializing(false);
        if (u) ensureProfile(u).catch((e) => console.warn('[session] profile setup', e));
      }),
    [],
  );

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setIdeas([]);
      setTopics([]);
      setRuns([]);
      return;
    }
    const uid = user.uid;
    const warn = (what: string) => (e: unknown) => console.warn(`[session] ${what}`, e);
    const unsubs = [
      onSnapshot(refs.user(uid), (s) => setProfile(s.exists() ? (s.data() as UserProfile) : null), warn('profile')),
      onSnapshot(
        query(refs.ideas(uid), orderBy('createdAt', 'desc'), limit(500)),
        (s) => setIdeas(docsOf<Idea>(s)),
        warn('ideas'),
      ),
      onSnapshot(refs.topics(uid), (s) => setTopics(docsOf<Topic>(s)), warn('topics')),
      onSnapshot(
        query(refs.research(uid), orderBy('createdAt', 'desc'), limit(200)),
        (s) => setRuns(docsOf<ResearchRun>(s)),
        warn('research'),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const value = useMemo<SessionValue>(
    () => ({
      initializing,
      user,
      profile,
      timeZone: profile?.timeZone ?? deviceTimeZone(),
      ideas,
      ideasById: new Map(ideas.map((i) => [i.id, i])),
      topics,
      runs,
      updateProfile: async (patch) => {
        if (!user) return;
        await updateDoc(refs.user(user.uid), patch);
      },
      signOut: () => fbSignOut(auth),
    }),
    [initializing, user, profile, ideas, topics, runs],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(SessionContext);
  if (!v) throw new Error('useSession must be used inside <SessionProvider>');
  return v;
}

/** For screens behind the auth gate. */
export function useUid(): string {
  const { user } = useSession();
  if (!user) throw new Error('useUid called while signed out');
  return user.uid;
}
