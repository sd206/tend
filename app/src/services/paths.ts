import { collection, doc } from 'firebase/firestore';
import { db } from './firebase';

/** Firestore refs matching the layout documented in shared/model.ts. */
export const refs = {
  user: (uid: string) => doc(db, 'users', uid),
  ideas: (uid: string) => collection(db, 'users', uid, 'ideas'),
  idea: (uid: string, id: string) => doc(db, 'users', uid, 'ideas', id),
  topics: (uid: string) => collection(db, 'users', uid, 'topics'),
  topic: (uid: string, id: string) => doc(db, 'users', uid, 'topics', id),
  journal: (uid: string) => collection(db, 'users', uid, 'journal'),
  research: (uid: string) => collection(db, 'users', uid, 'research'),
  run: (uid: string, id: string) => doc(db, 'users', uid, 'research', id),
};
