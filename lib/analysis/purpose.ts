/**
 * Why the buyer wants the car, which decides the margin one report prices in. Pure and isomorphic (the analysis bar, the Settings
 * form, the server and the report all read it).
 *
 *  - RESELL: the buyer's own profit target (the percentage and the minimum in their settings), as before.
 *  - PERSONAL: the car is kept, so there is no profit to chase. The report asks only for a small saving against a clean car of the
 *    same kind, which makes the max bid a fair price rather than a bargain one.
 *  - CUSTOM: a margin typed for this one report in the analysis bar.
 */
export const BUY_PURPOSES = ["RESELL", "PERSONAL", "CUSTOM"] as const;
export type BuyPurpose = (typeof BUY_PURPOSES)[number];

/** The purposes that can be saved as the starting choice in Settings (a custom margin is typed per report). */
export const SAVED_PURPOSES = ["RESELL", "PERSONAL"] as const;
export type SavedPurpose = (typeof SAVED_PURPOSES)[number];

/** The saving asked for when the car is kept: 5% of its value, with no minimum in dollars. Basis points. */
export const PERSONAL_MARGIN_BPS = 500;

/** The largest margin that can be typed for one report: the same ceiling as the What-if slider. Basis points. */
export const MAX_CUSTOM_MARGIN_BPS = 4000;

export interface MarginSettings {
  targetProfitBps: number;
  targetProfitMin: number;
}

export function isBuyPurpose(v: unknown): v is BuyPurpose {
  return typeof v === "string" && (BUY_PURPOSES as readonly string[]).includes(v);
}

/** The margin this purpose prices in: the buyer's saved target for a resale, the preset for a car kept, the typed one otherwise. */
export function marginFor(purpose: BuyPurpose, saved: MarginSettings, customBps?: number | null): MarginSettings {
  if (purpose === "PERSONAL") return { targetProfitBps: PERSONAL_MARGIN_BPS, targetProfitMin: 0 };
  if (purpose === "CUSTOM") {
    const bps = Math.min(MAX_CUSTOM_MARGIN_BPS, Math.max(0, Math.round(customBps ?? saved.targetProfitBps)));
    return { targetProfitBps: bps, targetProfitMin: 0 };
  }
  return { targetProfitBps: saved.targetProfitBps, targetProfitMin: saved.targetProfitMin };
}

/** The settings with this purpose's margin in place; everything else is untouched. */
export function applyPurpose<T extends MarginSettings>(settings: T, purpose: BuyPurpose, customBps?: number | null): T & { buyPurpose: BuyPurpose } {
  return { ...settings, ...marginFor(purpose, settings, customBps), buyPurpose: purpose };
}
