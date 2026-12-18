import type { Idea, ResearchTiming, Topic } from '@shared/model';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { ref as storageRef, uploadBytes } from 'firebase/storage';

import { audioPathFor, buildIdea } from '@/logic/idea';
import { callables, storage } from './firebase';
import { refs } from './paths';

/** New Firestore id without a round trip. */
export function newIdeaId(uid: string): string {
  return doc(refs.ideas(uid)).id;
}

export interface SaveIdeaArgs {
  uid: string;
  text: string;
  url?: string;
  topicId?: string | null;
  timing: ResearchTiming;
  source: Idea['source'];
  /** Local file URI of a finished recording. */
  audioUri?: string | null;
}

/**
 * Optimistic save: the Firestore write lands in the local cache immediately
 * and syncs in the background, so this does not wait on the network. The
 * returned promise resolves when the server acknowledges (callers may ignore it).
 */
export function saveIdea(args: SaveIdeaArgs): { id: string; synced: Promise<void> } {
  const id = newIdeaId(args.uid);
  const audioPath = args.audioUri ? audioPathFor(args.uid, id) : undefined;
  const idea = buildIdea({
    id,
    text: args.text,
    url: args.url,
    topicId: args.topicId,
    timing: args.timing,
    source: args.audioUri ? 'voice' : args.source,
    audioPath,
    now: Date.now(),
  });
  const write = setDoc(refs.idea(args.uid, id), idea);
  const synced =
    args.audioUri && audioPath ? write.then(() => uploadAndTranscribe(args.audioUri as string, audioPath, id)) : write;
  synced.catch((e) => console.warn('[ideas] background save', e));
  return { id, synced };
}

async function uploadAndTranscribe(uri: string, path: string, ideaId: string): Promise<void> {
  const blob = await (await fetch(uri)).blob();
  await uploadBytes(storageRef(storage, path), blob, { contentType: 'audio/mp4' });
  await callables.transcribeIdea({ ideaId });
}

export function markIdeasRead(uid: string, ideaIds: string[]): void {
  const now = Date.now();
  for (const id of ideaIds) {
    updateDoc(refs.idea(uid, id), { researchStatus: 'read', updatedAt: now }).catch((e) =>
      console.warn('[ideas] mark read', e),
    );
  }
}

export function createTopic(uid: string, name: string): Topic {
  const ref = doc(refs.topics(uid));
  const topic: Topic = { id: ref.id, name: name.trim(), summary: '', openQuestions: [], createdAt: Date.now() };
  setDoc(ref, topic).catch((e) => console.warn('[topics] create', e));
  return topic;
}

export function setTopicDefaultTiming(uid: string, topicId: string, timing: ResearchTiming): void {
  updateDoc(refs.topic(uid, topicId), { defaultTiming: timing }).catch((e) =>
    console.warn('[topics] default timing', e),
  );
}
