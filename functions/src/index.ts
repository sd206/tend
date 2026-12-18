/** Tend Cloud Functions (phase 1). */
import { setGlobalOptions } from 'firebase-functions/v2';

setGlobalOptions({ maxInstances: 10, region: 'us-central1' });

export { onIdeaWritten, researchHoursSweep, researchHourly, researchBatchPoll } from './research/functions';
export { transcribeIdea } from './transcribe/functions';
export { writeJournalEntry } from './journal/functions';
