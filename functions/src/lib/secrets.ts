/** Secrets and API clients. Keys come only from Secret Manager (or .secret.local in the emulator). */
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { defineSecret } from 'firebase-functions/params';

export const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
export const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

export function anthropicClient(): Anthropic {
  return new Anthropic({ apiKey: ANTHROPIC_API_KEY.value(), maxRetries: 2 });
}

export function openaiClient(): OpenAI {
  return new OpenAI({ apiKey: OPENAI_API_KEY.value() });
}
