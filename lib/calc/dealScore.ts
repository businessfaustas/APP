import { PENALIZED_FLAG_CODES, VERDICT_WEIGHTS as W } from "@/lib/config/verdictWeights";

import { clamp } from "./money";
import type { VerdictSignals } from "./types";

export interface DealScoreArgs {
  maxBid: number | null;
  currentBid: number | null;
  headroomBps: number | null;
  signals: VerdictSignals;
  worstProfitAtMaxBid: number | null;
  expectedRoiAtMaxBidBps: number | null;
}

export interface ScorePart {
  key: "severity" | "frame" | "flood" | "airbags" | "confidence" | "headroom" | "worstCase" | "flags" | "roi";
  /** Points added to (positive) or taken off (negative) the starting 100. */
  points: number;
}

/** Every adjustment that makes up the score, in the order they are applied. Null when no bid reaches the target (the score is 0). */
export function dealScoreParts(a: DealScoreArgs): ScorePart[] | null {
  if (a.maxBid === null) return null;
  const s = a.signals;
  const parts: ScorePart[] = [{ key: "severity", points: -W.severityPerPoint * s.severity }];
  if (s.frameSuspected) parts.push({ key: "frame", points: -W.frame });
  if (s.floodSuspected) parts.push({ key: "flood", points: -W.flood });
  if (s.airbagsDeployed) parts.push({ key: "airbags", points: -W.airbags });
  if (s.overallConfidence < W.lowConfidenceThreshold) parts.push({ key: "confidence", points: -W.lowConfidence });
  if (a.currentBid !== null && a.headroomBps !== null && a.headroomBps < W.lowHeadroomBps) parts.push({ key: "headroom", points: -W.lowHeadroom });
  if (a.worstProfitAtMaxBid !== null && a.worstProfitAtMaxBid < 0) parts.push({ key: "worstCase", points: -W.worstCaseLoss });
  let flags = 0;
  for (const f of s.flags) {
    if (PENALIZED_FLAG_CODES.has(f.code)) continue;
    if (f.level === "HIGH") flags -= W.otherHighFlag;
    else if (f.level === "MEDIUM") flags -= W.mediumFlag;
  }
  if (flags !== 0) parts.push({ key: "flags", points: flags });
  if (a.expectedRoiAtMaxBidBps !== null && a.expectedRoiAtMaxBidBps >= W.roiBonusBps) parts.push({ key: "roi", points: W.roiBonus });
  return parts;
}

export function dealScore(a: DealScoreArgs): number {
  const parts = dealScoreParts(a);
  if (parts === null) return 0;
  return Math.round(clamp(100 + parts.reduce((sum, p) => sum + p.points, 0), 0, 100));
}
