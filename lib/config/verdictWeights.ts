/**
 * Verdict and deal-score tuning. Pure data — safe in the browser.
 * Tune these from real outcomes in the deal journal.
 */
export const VERDICT_WEIGHTS = {
  // BE_CAUTIOUS triggers
  cautionSeverity: 8,
  cautionConfidence: 0.5,
  cautionHeadroomBps: 1500,
  /**
   * Worst-case loss at max bid larger than this share of worst-case total cost → caution.
   * 20%, not 10%: the worst case stacks every hidden repair, the high price of every part, a 10-point larger contingency and the
   * low resale at once, so with a normal repair range most salvage cars lose more than 10% in it. At 10% almost every lot was
   * "be cautious" and the verdict told the buyer nothing. The comfort bid on the report still shows where the worst case breaks even.
   */
  cautionWorstLossBps: 2000,
  cautionHighFlags: 2,

  // Deal score (start at 100)
  severityPerPoint: 3,
  frame: 20,
  flood: 25,
  airbags: 8,
  lowConfidence: 10,
  lowConfidenceThreshold: 0.6,
  lowHeadroom: 10,
  lowHeadroomBps: 1500,
  worstCaseLoss: 15,
  otherHighFlag: 5,
  mediumFlag: 2,
  roiBonus: 5,
  roiBonusBps: 2500,
} as const;

/** Flag codes whose effect is already counted by a dedicated deal-score penalty. */
export const PENALIZED_FLAG_CODES: ReadonlySet<string> = new Set(["FRAME_DAMAGE_SUSPECTED", "FLOOD_SUSPECTED", "AIRBAGS_DEPLOYED", "LOW_AI_CONFIDENCE"]);
