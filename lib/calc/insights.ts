/**
 * Read-only views over the engine's numbers, for the report's charts and the "why" tiles (pure, isomorphic: no I/O, no clock).
 * Nothing here changes what `calculate` returns; each helper reuses its pieces so the page and the engine cannot disagree.
 */
import { VERDICT_WEIGHTS as W } from "@/lib/config/verdictWeights";

import { acquisitionAt } from "./calculator";
import { dealScoreParts, type ScorePart } from "./dealScore";
import { ratioBps } from "./money";
import type { CalcInput, CalcSettings, CalculationResult, ScenarioKey } from "./types";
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
