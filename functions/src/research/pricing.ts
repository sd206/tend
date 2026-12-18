/**
 * Pricing table used to ESTIMATE research cost. Pure, no Firebase imports.
 *
 * Source: https://platform.claude.com/docs/en/about-claude/pricing
 * ESTIMATES TO VERIFY: copied by hand (Dec 2026). Check the pricing page before
 * relying on these numbers for anything beyond the in-app budget guard.
 *
 * All token prices are USD per 1M tokens. `usage.input_tokens` from the API
 * excludes cache reads/writes, so those are priced separately.
 */
export interface ModelPrice {
  input: number;
  output: number;
  /** 5-minute cache write (1.25x input). */
  cacheWrite: number;
  cacheRead: number;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  // Haiku 5.5: prompts up to 100K tokens; longer prompts cost more (not modelled).
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
};

/** Web search server tool, USD per search (estimate: $10 per 1,000 searches). */
export const WEB_SEARCH_USD_PER_SEARCH = 10 / 1000;

/** Message Batches API discount on token usage (estimate: 50%). */
export const BATCH_DISCOUNT = 0.5;

/** OpenAI gpt-4o-mini-transcribe, USD per audio minute (estimate, verify on OpenAI pricing). */
export const TRANSCRIBE_USD_PER_MINUTE = 0.003;

/** Fallback used for unknown models so spend is never under-counted to zero. */
const UNKNOWN_MODEL_PRICE: ModelPrice = MODEL_PRICES['claude-opus-5-5'];

export interface UsageForCost {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  searches?: number;
  batch?: boolean;
}

/** Estimated USD cost of one model call (or a sum of calls on one model). */
export function estimateCostUsd(u: UsageForCost): number {
  const p = MODEL_PRICES[u.model] ?? UNKNOWN_MODEL_PRICE;
  const perTok = (n: number | undefined, pricePerM: number) => ((n ?? 0) * pricePerM) / 1_000_000;
  let tokens =
    perTok(u.inputTokens, p.input) +
    perTok(u.outputTokens, p.output) +
    perTok(u.cacheReadTokens, p.cacheRead) +
    perTok(u.cacheWriteTokens, p.cacheWrite);
  if (u.batch) tokens *= 1 - BATCH_DISCOUNT;
  const searches = (u.searches ?? 0) * WEB_SEARCH_USD_PER_SEARCH;
  return roundUsd(tokens + searches);
}

/** Round to 1/10,000 of a dollar to keep Firestore values tidy. */
export function roundUsd(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
