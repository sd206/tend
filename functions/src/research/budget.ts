/** Budget decisions and monthly spend bookkeeping. Pure. */
import { RESEARCH_TIERS, type ResearchTiming, type UserProfile } from '../shared/model';

export type TierName = Exclude<ResearchTiming, 'none'>;

export interface TierConfig {
  model: string;
  maxSearches: number;
  maxTokens: number;
  batch: boolean;
}

/** Hard stop: above this multiple of the budget nothing runs. */
export const HARD_STOP_MULTIPLE = 1.2;

/** Downgraded tier used for hours/endOfDay once the monthly budget is reached. */
export const DOWNGRADED_MAX_SEARCHES = 2;

export type BudgetDecision =
  | { action: 'run'; tier: TierName; config: TierConfig; downgraded: boolean }
  | { action: 'skip'; error: 'budget' };

/** Current month's spend; 0 if the stored counter belongs to another month. */
export function effectiveMonthSpend(
  profile: Pick<UserProfile, 'monthSpendUsd' | 'spendMonth'>,
  currentMonth: string,
): number {
  if (profile.spendMonth !== currentMonth) return 0;
  return Number.isFinite(profile.monthSpendUsd) ? profile.monthSpendUsd : 0;
}

export function decideBudget(tier: TierName, monthSpendUsd: number, monthlyBudgetUsd: number): BudgetDecision {
  const base: TierConfig = { ...RESEARCH_TIERS[tier] };
  const budget = Number.isFinite(monthlyBudgetUsd) && monthlyBudgetUsd > 0 ? monthlyBudgetUsd : 0;
  if (monthSpendUsd >= budget * HARD_STOP_MULTIPLE) {
    return { action: 'skip', error: 'budget' };
  }
  if (monthSpendUsd >= budget) {
    if (tier === 'now') return { action: 'run', tier, config: base, downgraded: false };
    // Fall back to Haiku with fewer searches. endOfDay keeps the batch discount.
    return {
      action: 'run',
      tier,
      config: {
        model: RESEARCH_TIERS.now.model,
        maxSearches: Math.min(DOWNGRADED_MAX_SEARCHES, RESEARCH_TIERS.now.maxSearches),
        maxTokens: RESEARCH_TIERS.now.maxTokens,
        batch: base.batch,
      },
      downgraded: true,
    };
  }
  return { action: 'run', tier, config: base, downgraded: false };
}

/** New spend counter after adding `costUsd`, resetting when the month changed. */
export function applySpend(
  profile: Pick<UserProfile, 'monthSpendUsd' | 'spendMonth'>,
  costUsd: number,
  currentMonth: string,
): { monthSpendUsd: number; spendMonth: string } {
  const prev = effectiveMonthSpend(profile, currentMonth);
  const next = Math.round((prev + Math.max(0, costUsd)) * 10_000) / 10_000;
  return { monthSpendUsd: next, spendMonth: currentMonth };
}
