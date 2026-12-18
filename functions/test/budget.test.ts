import { describe, expect, it } from 'vitest';
import { applySpend, decideBudget, effectiveMonthSpend } from '../src/research/budget';
import { RESEARCH_TIERS } from '../src/shared/model';

describe('decideBudget', () => {
  it('runs the normal tier under budget', () => {
    const d = decideBudget('endOfDay', 2, 10);
    expect(d).toMatchObject({ action: 'run', downgraded: false, config: { model: RESEARCH_TIERS.endOfDay.model, batch: true } });
  });

  it('downgrades hours/endOfDay to Haiku with fewer searches at budget', () => {
    for (const tier of ['hours', 'endOfDay'] as const) {
      const d = decideBudget(tier, 10, 10);
      expect(d.action).toBe('run');
      if (d.action !== 'run') continue;
      expect(d.downgraded).toBe(true);
      expect(d.config.model).toBe(RESEARCH_TIERS.now.model);
      expect(d.config.maxSearches).toBeLessThan(RESEARCH_TIERS[tier].maxSearches);
      expect(d.config.batch).toBe(RESEARCH_TIERS[tier].batch);
    }
  });

  it('keeps now as-is between 100% and 120%', () => {
    expect(decideBudget('now', 11, 10)).toMatchObject({ action: 'run', downgraded: false });
  });

  it('skips everything at or above 120% of budget', () => {
    for (const tier of ['now', 'hours', 'endOfDay'] as const) {
      expect(decideBudget(tier, 12, 10)).toEqual({ action: 'skip', error: 'budget' });
    }
  });

  it('treats a zero/invalid budget as exhausted', () => {
    expect(decideBudget('hours', 0, 0)).toEqual({ action: 'skip', error: 'budget' });
  });
});

describe('spend counter', () => {
  it('resets when the month changes', () => {
    expect(effectiveMonthSpend({ monthSpendUsd: 9, spendMonth: '2026-11' }, '2026-12')).toBe(0);
    expect(applySpend({ monthSpendUsd: 9, spendMonth: '2026-11' }, 0.5, '2026-12')).toEqual({ monthSpendUsd: 0.5, spendMonth: '2026-12' });
  });

  it('accumulates within a month', () => {
    expect(applySpend({ monthSpendUsd: 1.25, spendMonth: '2026-12' }, 0.5, '2026-12')).toEqual({ monthSpendUsd: 1.75, spendMonth: '2026-12' });
  });
});
