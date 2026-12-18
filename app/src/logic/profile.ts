import { DEFAULT_EVENING_TIME, DEFAULT_MONTHLY_BUDGET_USD, type UserProfile } from '@shared/model';
import { isValidHHmm, monthKey } from './dates';
import { stripUndefined } from './idea';

export function defaultProfile(args: {
  uid: string;
  timeZone: string;
  displayName?: string | null;
  now: number;
}): UserProfile {
  return stripUndefined<UserProfile>({
    uid: args.uid,
    displayName: args.displayName ?? undefined,
    timeZone: args.timeZone,
    eveningTime: DEFAULT_EVENING_TIME,
    monthlyBudgetUsd: DEFAULT_MONTHLY_BUDGET_USD,
    monthSpendUsd: 0,
    spendMonth: monthKey(args.now, args.timeZone),
    createdAt: args.now,
  });
}

/** Fields the client may change from Settings (never spend counters). */
export type ProfileSettingsPatch = Partial<
  Pick<UserProfile, 'eveningTime' | 'timeZone' | 'monthlyBudgetUsd' | 'about' | 'displayName' | 'expoPushToken'>
>;

export interface SettingsForm {
  eveningTime: string;
  timeZone: string;
  monthlyBudget: string;
  about: string;
}

/** Validates the settings form; returns a patch or a gentle message. */
export function settingsPatch(
  form: SettingsForm,
): { ok: true; patch: ProfileSettingsPatch } | { ok: false; message: string } {
  if (!isValidHHmm(form.eveningTime)) {
    return { ok: false, message: 'Evening time looks like 20:30 (24-hour).' };
  }
  const budget = Number(form.monthlyBudget);
  if (!Number.isFinite(budget) || budget < 0 || budget > 1000) {
    return { ok: false, message: 'Budget should be a number between 0 and 1000.' };
  }
  return {
    ok: true,
    patch: {
      eveningTime: form.eveningTime,
      timeZone: form.timeZone,
      monthlyBudgetUsd: Math.round(budget * 100) / 100,
      about: form.about.trim().slice(0, 1000),
    },
  };
}
