import type { CalculationResult } from "@/lib/calc/types";
import type { NormalizedListing } from "@/lib/domain/schemas";

/** A deal-journal entry as the form holds it: what the report forecast is filled in, what really happened is left for the person. */
export interface JournalDraftFields {
  analysisId: string | null;
  vin: string | null;
  title: string;
  purchasedAt: string | null;
  soldAt: string | null;
  notes: string | null;
  estimatedRepair: number | null;
  estimatedProfit: number | null;
  estimatedResale: number | null;
  estimatedMaxBid: number | null;
  purchasePrice: number | null;
  auctionFeesActual: number | null;
  transportActual: number | null;
  partsActual: number | null;
  laborActual: number | null;
  otherCostsActual: number | null;
  salePrice: number | null;
}

/** The deal-journal form for one analysed auction: its vehicle, the report's forecast and the price the lot showed (what it sold for, once ended). */
export function draftFromAnalysis(a: { id: string; inputValue: string; listingSnapshot: unknown; calc: unknown }, now: Date = new Date()): JournalDraftFields {
  const l = a.listingSnapshot as NormalizedListing | null;
  const calc = a.calc as CalculationResult | null;
  return {
    analysisId: a.id,
    vin: l?.vin ?? null,
    title: (l ? [l.year, l.make, l.model].filter(Boolean).join(" ") : "") || a.inputValue.slice(0, 120),
    purchasedAt: now.toISOString(),
    soldAt: null,
    notes: null,
    estimatedRepair: calc?.scenarios.expected.repair ?? null,
    estimatedProfit: calc?.scenarios.expected.profitAtMaxBid ?? null,
    estimatedResale: calc?.scenarios.expected.resale ?? null,
    estimatedMaxBid: calc?.maxBid ?? null,
    purchasePrice: l?.currentBid ?? null,
    auctionFeesActual: null,
    transportActual: null,
    partsActual: null,
    laborActual: null,
    otherCostsActual: null,
    salePrice: null,
  };
}
