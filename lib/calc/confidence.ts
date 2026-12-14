/**
 * How far each repair line can be trusted, and how much of the repair estimate rests on lines that
 * can't be trusted much. Pure and isomorphic, like the rest of lib/calc: the report's repair tab and
 * the server read the same numbers.
 *
 * A line's reliability depends on two things:
 *  - Is the damage real and correctly sized? A part the AI sees in a photo is far safer than one it
 *    only suspects behind a panel (a "likely hidden" line carries the chance it exists) or that a rule
 *    adds as an allowance.
 *  - Is the price real? A price read from live listings or reference data is firmer than a figure
 *    the AI made up from memory.
 */
import type { RepairLineItem } from "@/lib/domain/schemas";

import { ratioBps } from "./money";
import { lineCost, type LineCostSettings } from "./repair";

export type ConfidenceBand = "high" | "medium" | "low";

export const BAND_ORDER: readonly ConfidenceBand[] = ["high", "medium", "low"] as const;

type BandInput = Pick<RepairLineItem, "origin" | "confidence" | "probability" | "priceOrigin">;

function down(band: ConfidenceBand): ConfidenceBand {
  return band === "high" ? "medium" : "low";
}

/**
 * High / medium / low for one repair line.
 *  - Visible damage: the AI's own confidence (80% and over is high, 55% and over medium).
 *  - Likely hidden damage: never high, since nobody has seen it. Medium only when it is more likely than not (70% and over).
 *  - A rule's allowance (frame measurement, ADAS calibration…): medium, a standard cost rather than an observation.
 *  - A price the AI estimated without listings or reference data lowers the band by one step.
 */
export function confidenceBand(line: BandInput): ConfidenceBand {
  let band: ConfidenceBand;
  if (line.origin === "HIDDEN_LIKELY") {
    band = line.probability >= 0.7 ? "medium" : "low";
  } else if (line.origin === "RULE") {
    band = "medium";
  } else {
    band = line.confidence >= 0.8 ? "high" : line.confidence >= 0.55 ? "medium" : "low";
  }
  if (line.priceOrigin === "AI_ESTIMATE") band = down(band);
  return band;
}

export interface RepairReliability {
  /** Expected-case repair lines, before contingency, in whole dollars. */
  total: number;
  byBand: Record<ConfidenceBand, number>;
  /** Each band's share of the total, basis points (null when there is nothing to share). */
  shareBps: Record<ConfidenceBand, number | null>;
  /** Expected-case cost of lines nobody has seen: likely-hidden damage. */
  hidden: number;
  /** Extra cost that only appears in the worst case: hidden damage below the expected-case threshold. */
  worstCaseOnly: number;
  /** How many lines count in the expected case, and how many of them are high confidence. */
  lines: number;
  highLines: number;
}

export function repairReliability(lines: readonly RepairLineItem[], rates: LineCostSettings): RepairReliability {
  const byBand: Record<ConfidenceBand, number> = { high: 0, medium: 0, low: 0 };
  let total = 0;
  let hidden = 0;
  let worstCaseOnly = 0;
  let counted = 0;
  let highLines = 0;
  for (const line of lines) {
    const expected = lineCost(line, "expected", rates);
    if (expected > 0) {
      const band = confidenceBand(line);
      byBand[band] += expected;
      total += expected;
      counted += 1;
      if (band === "high") highLines += 1;
      if (line.origin === "HIDDEN_LIKELY") hidden += expected;
    } else {
      const worst = lineCost(line, "worst", rates);
      if (worst > 0) worstCaseOnly += worst;
    }
  }
  return {
    total,
    byBand,
    shareBps: {
      high: ratioBps(byBand.high, total),
      medium: ratioBps(byBand.medium, total),
      low: ratioBps(byBand.low, total),
    },
    hidden,
    worstCaseOnly,
    lines: counted,
    highLines,
  };
}
