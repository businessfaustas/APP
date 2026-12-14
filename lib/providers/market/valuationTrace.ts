/**
 * Where a market value comes from, in terms a buyer can check. Pure: the report's Market tab draws
 * it, and a test pins it. The valuation itself is made in `index.ts` / `stats.ts`; this only reads
 * what they left in the stored valuation and says what kind of evidence it is.
 */
import { applyBps, ratioBps } from "@/lib/calc/money";
import type { MarketValuation } from "@/lib/domain/schemas";

import { median } from "./stats";

/**
 * What the value rests on.
 *  - LISTINGS: real cars advertised for sale (asking prices). Never completed sales.
 *  - VENDOR_MODEL: a statistical value from a data vendor, with no individual cars to look at.
 *  - AI_MEMORY: the AI's recollection. No listings behind it.
 *  - AUCTION_ACV: the auction's own estimate of retail value, scaled down. Not market data.
 *  - NONE: nothing found.
 */
export type ValuationBasis = "LISTINGS" | "VENDOR_MODEL" | "AI_MEMORY" | "AUCTION_ACV" | "NONE";

export function valuationBasis(m: Pick<MarketValuation, "provider" | "comps">): ValuationBasis {
  const p = m.provider.toLowerCase();
  if (p === "none") return "NONE";
  if (p.startsWith("auction acv")) return "AUCTION_ACV";
  if (p.includes("ai estimate")) return "AI_MEMORY";
  if (p.includes("vinaudit")) return "VENDOR_MODEL";
  return m.comps.length > 0 ? "LISTINGS" : "VENDOR_MODEL";
}

export interface ValuationTrace {
  basis: ValuationBasis;
  /** Listings the figure is read from. */
  count: number;
  /** Median asking price of the listings, as advertised. */
  medianAsking: number | null;
  /** The same, after moving each listing to this car's mileage. Equals medianAsking when the mileage is unknown. */
  medianAdjusted: number | null;
  /** What the mileage adjustment added to (+) or took off (−) the median asking price. */
  mileageEffect: number | null;
  /** This car's odometer, miles, when known. */
  subjectMiles: number | null;
  /** The share of the asking price a car typically sells for, basis points. */
  listToSaleBps: number;
  /** Expected-case clean value the report starts from (before any override the buyer typed). */
  cleanExpected: number;
}

/**
 * The steps from asking prices to the clean-title value, for the report's "how this was built" list.
 * `listToSaleBps` is the buyer's setting at the time of the analysis.
 */
export function valuationTrace(m: MarketValuation, subjectMiles: number | null, listToSaleBps: number): ValuationTrace {
  const basis = valuationBasis(m);
  const askings = m.comps.map((c) => c.price);
  const adjusted = m.comps.map((c) => c.adjustedPrice);
  const medianAsking = basis === "LISTINGS" && askings.length > 0 ? Math.round(median(askings)) : null;
  const medianAdjusted = basis === "LISTINGS" && adjusted.length > 0 ? Math.round(median(adjusted)) : null;
  return {
    basis,
    count: m.compsCount,
    medianAsking,
    medianAdjusted,
    mileageEffect: medianAsking !== null && medianAdjusted !== null ? medianAdjusted - medianAsking : null,
    subjectMiles,
    listToSaleBps,
    cleanExpected: m.mvClean.expected,
  };
}

/** How far the stored clean value is from median-adjusted × list-to-sale, in basis points: a sanity check for the list. */
export function traceGapBps(t: ValuationTrace): number | null {
  if (t.medianAdjusted === null) return null;
  const rebuilt = applyBps(t.medianAdjusted, t.listToSaleBps);
  return ratioBps(t.cleanExpected - rebuilt, rebuilt);
}
