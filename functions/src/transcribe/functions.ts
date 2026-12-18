/** Callable 'transcribeIdea': voice memo -> transcript (OpenAI) -> tags (Haiku). */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { toFile } from 'openai';
import { z } from 'zod';
import type { Idea } from '../shared/model';
import { bucket, db } from '../lib/admin';
import { ANTHROPIC_API_KEY, OPENAI_API_KEY, anthropicClient, openaiClient } from '../lib/secrets';
import { buildTagParams, parseTags, textOf } from '../tagging/tags';
import { ideaRef } from '../research/store';
import { MAX_AUDIO_BYTES, isOwnedAudioPath, TRANSCRIBE_MODEL } from './audio';

const input = z.object({ ideaId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/) });

export const transcribeIdea = onCall(
  { secrets: [OPENAI_API_KEY, ANTHROPIC_API_KEY], timeoutSeconds: 300, memory: '512MiB' },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
    const parsed = input.safeParse(request.data);
    if (!parsed.success) throw new HttpsError('invalid-argument', 'ideaId is required.');
    const ref = ideaRef(db(), uid, parsed.data.ideaId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('not-found', 'Idea not found.');
    const idea = snap.data() as Idea;
    if (!idea.audioPath || !isOwnedAudioPath(idea.audioPath, uid)) {
      throw new HttpsError('failed-precondition', 'Idea has no audio of yours.');
    }

    const file = bucket().file(idea.audioPath);
    const [meta] = await file.getMetadata().catch(() => {
      throw new HttpsError('not-found', 'Audio file not found.');
    });
    if (Number(meta.size ?? 0) > MAX_AUDIO_BYTES) throw new HttpsError('failed-precondition', 'Audio is larger than 25 MB.');
    const [buf] = await file.download();
    const name = idea.audioPath.split('/').pop() || 'audio.m4a';

    let transcript: string;
    try {
      const res = await openaiClient().audio.transcriptions.create({
        file: await toFile(buf, name, { type: String(meta.contentType ?? 'audio/m4a') }),
        model: TRANSCRIBE_MODEL,
        response_format: 'text',
      });
      transcript = (typeof res === 'string' ? res : (res as { text?: string }).text ?? '').trim();
    } catch (err) {
      logger.error('transcription failed', { uid, ideaId: parsed.data.ideaId, err: String(err) });
      throw new HttpsError('unavailable', 'Transcription failed. Try again later.');
    }

    const update: Partial<Idea> = { transcript, updatedAt: Date.now() };
    if (!idea.text?.trim() && transcript) update.text = transcript;
    let tags = idea.tags ?? [];
    if (tags.length === 0 && transcript) {
      try {
        const reply = await anthropicClient().messages.create(buildTagParams({ text: transcript, sourceUrl: idea.sourceUrl }));
        tags = parseTags(textOf(reply));
        if (tags.length) update.tags = tags;
      } catch (err) {
        logger.warn('tagging after transcription failed', { uid, err: String(err) });
      }
    }
    // One write: the idea trigger then sees text + tags together and won't re-tag.
    await ref.update(update);
    return { transcript, tags };
  },
);
