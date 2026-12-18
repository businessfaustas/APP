/**
 * Read-only views over the engine's numbers, for the report's charts and the "why" tiles (pure, isomorphic: no I/O, no clock).
 * Nothing here changes what `calculate` returns; each helper reuses its pieces so the page and the engine cannot disagree.
 */
import { VERDICT_WEIGHTS as W } from "@/lib/config/verdictWeights";

import { acquisitionAt } from "./calculator";
import { dealScoreParts, type ScorePart } from "./dealScore";
import { ratioBps } from "./money";
import type { CalcInput, CalcSettings, CalculationResult, ScenarioKey } from "./types";
import { solveBid } from "./solver";
import { decideVerdict, worstCaseLossTooLarge } from "./verdict";

/** Net profit in one scenario if the hammer price is `bid` (the same sum `calculate` makes at the max bid). */
export function profitAtBid(input: CalcInput, s: CalcSettings, result: CalculationResult, key: ScenarioKey, bid: number): number {
  const sc = result.scenarios[key];
  return sc.resale - acquisitionAt(input, s, bid).total - sc.nonAcquisitionCosts;
}

/** All-in cost of one scenario at `bid`. */
export function totalCostAtBid(input: CalcInput, s: CalcSettings, result: CalculationResult, key: ScenarioKey, bid: number): number {
  return acquisitionAt(input, s, bid).total + result.scenarios[key].nonAcquisitionCosts;
}

/** The scenario table at a chosen hammer price (not only the max bid): what buying costs and what each scenario nets. */
export interface ScenariosAtBid {
  bid: number;
  /** Bid + auction fees + taxes: the same in every scenario. */
  acquisition: number;
  profit: Record<ScenarioKey, number>;
}

export function scenariosAtBid(input: CalcInput, s: CalcSettings, result: CalculationResult, bid: number): ScenariosAtBid {
  return {
    bid,
    acquisition: acquisitionAt(input, s, bid).total,
    profit: {
      best: profitAtBid(input, s, result, "best", bid),
      expected: profitAtBid(input, s, result, "expected", bid),
      worst: profitAtBid(input, s, result, "worst", bid),
    },
  };
}

export type RationalBasis = "target" | "breakEven" | "bestCase" | "none";

export interface RationalPrice {
  /**
   * Where the price comes from, strongest first: "target" the highest bid that still earns the profit asked for; "breakEven" no bid earns
   * that, but one breaks even in the expected case; "bestCase" only the best case (cheap repairs, top resale) breaks even, so it is a
   * ceiling and not a safe bid; "none" the car loses money even if it were free.
   */
  basis: RationalBasis;
  /** The price for that basis; null for "none". */
  bid: number | null;
  /** Expected-case profit if the car is bought at `bid` (null for "none"). Negative for "bestCase". */
  expectedProfit: number | null;
  /** How much the expected case loses at a $0 bid (0 when it does not): what repairs and costs would have to fall by before any price makes sense. */
  lossAtZero: number;
}

/**
 * The most it is rational to pay, always giving an answer: the max bid when there is one, else the break-even bid, else the best-case
 * break-even bid (labelled as such), else "no price". For a lot that already ended this is the answer to "what should it have gone for".
 */
export function rationalPrice(input: CalcInput, s: CalcSettings, result: CalculationResult): RationalPrice {
  const expected = result.scenarios.expected;
  const best = result.scenarios.best;
  const lossAtZero = Math.max(0, acquisitionAt(input, s, 0).total + expected.nonAcquisitionCosts - expected.resale);
  const at = (bid: number) => profitAtBid(input, s, result, "expected", bid);
  if (result.maxBid !== null) return { basis: "target", bid: result.maxBid, expectedProfit: at(result.maxBid), lossAtZero };
  if (result.breakEvenBid !== null) return { basis: "breakEven", bid: result.breakEvenBid, expectedProfit: at(result.breakEvenBid), lossAtZero };
  const acq = (bid: number) => acquisitionAt(input, s, bid).total;
  const bestCase = solveBid(best.resale - best.nonAcquisitionCosts, acq, s.bidIncrement, Math.max(0, best.resale));
  if (bestCase !== null) return { basis: "bestCase", bid: bestCase, expectedProfit: at(bestCase), lossAtZero };
  return { basis: "none", bid: null, expectedProfit: null, lossAtZero };
}

export interface GoBid {
  bid: number;
  expectedProfit: number;
}

/**
 * The highest bid at which the verdict would read GO, for a report that currently says "be cautious" or "walk away".
 * Null when the verdict is already GO or when no bid down to the current one gets there (a flood, a frame, low confidence
 * are about the car, not the price).
 */
export function goBid(input: CalcInput, s: CalcSettings, result: CalculationResult): GoBid | null {
  if (result.verdict === "GO" || result.maxBid === null) return null;
  const floor = Math.max(0, input.currentBid ?? 0);
  const step = Math.max(1, s.bidIncrement, Math.ceil((result.maxBid - floor) / 1500));
  for (let bid = result.maxBid; bid >= floor; bid -= step) {
    const acq = acquisitionAt(input, s, bid).total;
    const worst = result.scenarios.worst;
    const expected = result.scenarios.expected;
    const worstProfit = worst.resale - acq - worst.nonAcquisitionCosts;
    const expectedTotal = acq + expected.nonAcquisitionCosts;
    const expectedProfit = expected.resale - expectedTotal;
    const headroomBps = input.currentBid !== null && bid > 0 ? ratioBps(bid - input.currentBid, bid) : null;
    const { verdict } = decideVerdict({
      maxBid: bid,
      currentBid: input.currentBid,
      headroomBps,
      signals: input.signals,
      worstProfitAtMaxBid: worstProfit,
      worstTotalCostAtMaxBid: acq + worst.nonAcquisitionCosts,
      expectedProfitAtMaxBid: expectedProfit,
      expectedRoiAtMaxBidBps: ratioBps(expectedProfit, expectedTotal),
    });
    if (verdict === "GO") return { bid, expectedProfit };
  }
  return null;
}

export type CheckKey = "hardStops" | "reachesTarget" | "belowMax" | "severity" | "frameFlood" | "confidence" | "headroom" | "highFlags" | "worstLoss";

export interface VerdictCheck {
  key: CheckKey;
  /** False when this rule is what pushes the verdict towards caution or walk-away. */
  ok: boolean;
  /** What was measured (dollars, a count, or a percent), null when there is nothing to measure yet. */
  value: number | null;
  /** The limit it is held to, in the same unit. */
  limit: number | null;
}

/** The nine rules the verdict applies, each with what was measured. Mirrors `decideVerdict` (which stays the source of truth). */
export function verdictChecks(input: CalcInput, result: CalculationResult): VerdictCheck[] {
  const sig = input.signals;
  const worst = result.scenarios.worst;
  const hard = sig.flags.filter((f) => f.level === "HARD_STOP").length;
  const high = sig.flags.filter((f) => f.level === "HIGH").length;
  const loss = worst.profitAtMaxBid !== null && worst.profitAtMaxBid < 0 ? -worst.profitAtMaxBid : 0;
  const lossPct = worst.totalCostAtMaxBid ? (loss / worst.totalCostAtMaxBid) * 100 : 0;
  const cur = input.currentBid;
  return [
    { key: "hardStops", ok: hard === 0, value: hard, limit: 0 },
    { key: "reachesTarget", ok: result.maxBid !== null, value: result.maxBid, limit: null },
    { key: "belowMax", ok: !(cur !== null && result.maxBid !== null && cur > result.maxBid), value: cur, limit: result.maxBid },
    { key: "severity", ok: sig.severity < W.cautionSeverity, value: sig.severity, limit: W.cautionSeverity },
    { key: "frameFlood", ok: !sig.frameSuspected && !sig.floodSuspected, value: sig.frameSuspected || sig.floodSuspected ? 1 : 0, limit: 0 },
    {
      key: "confidence",
      ok: sig.overallConfidence >= W.cautionConfidence,
      value: Math.round(sig.overallConfidence * 100),
      limit: Math.round(W.cautionConfidence * 100),
    },
    {
      key: "headroom",
      ok: !(cur !== null && result.headroomBps !== null && result.headroomBps < W.cautionHeadroomBps),
      value: result.headroomBps === null ? null : Math.round(result.headroomBps / 100),
      limit: W.cautionHeadroomBps / 100,
    },
    { key: "highFlags", ok: high < W.cautionHighFlags, value: high, limit: W.cautionHighFlags },
    {
      key: "worstLoss",
      ok: !worstCaseLossTooLarge(worst.profitAtMaxBid, worst.totalCostAtMaxBid),
      value: Math.round(lossPct * 10) / 10,
      limit: W.cautionWorstLossBps / 100,
    },
  ];
}

/** How the deal score was built: what is taken off 100 and why. Empty when no bid reaches the target (the score is 0). */
export function scoreBreakdown(input: CalcInput, result: CalculationResult): ScorePart[] {
  return (
    dealScoreParts({
      maxBid: result.maxBid,
      currentBid: input.currentBid,
      headroomBps: result.headroomBps,
      signals: input.signals,
      worstProfitAtMaxBid: result.scenarios.worst.profitAtMaxBid,
      expectedRoiAtMaxBidBps: result.scenarios.expected.roiAtMaxBidBps,
    }) ?? []
  );
}
