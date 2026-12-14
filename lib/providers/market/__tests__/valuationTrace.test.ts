import { describe, expect, it } from "vitest";

import { findDemoFixtureById } from "@/lib/demo/fixtures";
import type { MarketValuation } from "@/lib/domain/schemas";

import { traceGapBps, valuationBasis, valuationTrace } from "../valuationTrace";

const audi = findDemoFixtureById("audi-a3")!;

function market(patch: Partial<MarketValuation>): MarketValuation {
  return { ...audi.market, ...patch };
}

describe("valuationBasis", () => {
  it("tells listings from estimates", () => {
    expect(valuationBasis({ provider: "Marketcheck", comps: audi.market.comps })).toBe("LISTINGS");
    expect(valuationBasis({ provider: "AI market research (web)", comps: audi.market.comps })).toBe("LISTINGS");
    expect(valuationBasis({ provider: "AI estimate — verify", comps: [] })).toBe("AI_MEMORY");
    expect(valuationBasis({ provider: "VinAudit market value", comps: [] })).toBe("VENDOR_MODEL");
    expect(valuationBasis({ provider: "Auction ACV × 0.85", comps: [] })).toBe("AUCTION_ACV");
    expect(valuationBasis({ provider: "NONE", comps: [] })).toBe("NONE");
  });
});

describe("valuationTrace", () => {
  it("reads the medians and the mileage effect off the stored comps", () => {
    const m = market({
      provider: "Marketcheck",
      compsCount: 3,
      comps: [
        { ...audi.market.comps[0]!, price: 10000, adjustedPrice: 9800 },
        { ...audi.market.comps[0]!, price: 12000, adjustedPrice: 11600 },
        { ...audi.market.comps[0]!, price: 14000, adjustedPrice: 13400 },
      ],
      mvClean: { best: 12900, expected: 11000, worst: 9500 },
    });
    const t = valuationTrace(m, 60000, 9600);
    expect(t.basis).toBe("LISTINGS");
    expect(t.medianAsking).toBe(12000);
    expect(t.medianAdjusted).toBe(11600);
    expect(t.mileageEffect).toBe(-400);
    expect(t.subjectMiles).toBe(60000);
    expect(t.listToSaleBps).toBe(9600);
    // 11,600 × 96% = 11,136 against the stored 11,000: within a couple of percent
    expect(Math.abs(traceGapBps(t) ?? 0)).toBeLessThan(200);
  });

  it("shows no steps when the value is not built from listings", () => {
    const t = valuationTrace(market({ provider: "AI estimate — verify", comps: [], compsCount: 0 }), null, 9600);
    expect(t.basis).toBe("AI_MEMORY");
    expect(t.medianAsking).toBeNull();
    expect(t.mileageEffect).toBeNull();
    expect(traceGapBps(t)).toBeNull();
  });
});
