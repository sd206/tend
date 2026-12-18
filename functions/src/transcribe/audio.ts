/** Pure helpers for audio transcription. */
export const TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe';
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

/** The audio must live under the caller's own users/{uid}/audio/ prefix. */
export function isOwnedAudioPath(path: string, uid: string): boolean {
  const prefix = `users/${uid}/audio/`;
  return path.startsWith(prefix) && path.length > prefix.length && !path.includes('..') && !path.slice(prefix.length).includes('//');
}
