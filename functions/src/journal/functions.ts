/** Callable 'writeJournalEntry': raw check-in answer -> short first-person entry (Haiku). */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import type { JournalEntry } from '../shared/model';
import { db } from '../lib/admin';
import { ANTHROPIC_API_KEY, anthropicClient } from '../lib/secrets';
import { textOf } from '../tagging/tags';
import { buildJournalParams, cleanEntry, writeJournalInput } from './journal';

export const writeJournalEntry = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120 }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const parsed = writeJournalInput.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  }
  const input = parsed.data;

  let entryText: string;
  try {
    const reply = await anthropicClient().messages.create(buildJournalParams(input));
    entryText = cleanEntry(textOf(reply), input.rawAnswer);
  } catch (err) {
    logger.error('journal model call failed', { uid, err: String(err) });
    throw new HttpsError('unavailable', 'Could not write the entry. Try again later.');
  }

  const ref = db().doc(`users/${uid}/journal/${input.date}`);
  const now = Date.now();
  const entry = await db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const doc: JournalEntry = {
      date: input.date,
      entry: entryText,
      rawAnswer: input.rawAnswer,
      doneToday: input.doneToday ?? [],
      mood: input.mood,
      private: true,
      createdAt: (existing.data() as JournalEntry | undefined)?.createdAt ?? now,
      updatedAt: now,
    };
    tx.set(ref, doc);
    return doc;
  });
  return { entry: entry.entry, date: entry.date };
});
