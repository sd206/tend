import { describe, expect, it } from 'vitest';
import { estimateCostUsd, MODEL_PRICES, WEB_SEARCH_USD_PER_SEARCH } from '../src/research/pricing';
import { RESEARCH_TIERS } from '../src/shared/model';

describe('estimateCostUsd', () => {
  it('has a price for every tier model', () => {
    for (const t of Object.values(RESEARCH_TIERS)) expect(MODEL_PRICES[t.model]).toBeDefined();
  });

  it('prices input, output, cache and searches', () => {
    const cost = estimateCostUsd({
      model: 'claude-sonnet-5-5',
      inputTokens: 1_000_000,
      outputTokens: 100_000,
      cacheReadTokens: 1_000_000,
      cacheWriteTokens: 0,
      searches: 3,
    });
    // 2 + 1 + 0.1 + 3 * 0.01
    expect(cost).toBeCloseTo(3.13, 4);
  });

  it('applies the batch discount to tokens but not searches', () => {
    const live = estimateCostUsd({ model: 'claude-opus-5-5', inputTokens: 1_000_000, outputTokens: 0, searches: 0 });
    const batch = estimateCostUsd({ model: 'claude-opus-5-5', inputTokens: 1_000_000, outputTokens: 0, searches: 2, batch: true });
    expect(live).toBe(4);
    expect(batch).toBeCloseTo(2 + 2 * WEB_SEARCH_USD_PER_SEARCH, 4);
  });

  it('never prices an unknown model at zero', () => {
    expect(estimateCostUsd({ model: 'mystery', inputTokens: 1000, outputTokens: 1000 })).toBeGreaterThan(0);
  });
});
