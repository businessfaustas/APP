import { describe, expect, it } from "vitest";

import { draftFromAnalysis } from "@/lib/analysis/journalDraft";

/** Logging a deal from an analysed auction: the report's vehicle and forecast come into the form, what really happened is left empty. */
describe("deal journal draft from an analysis", () => {
  const calc = { maxBid: 3100, scenarios: { expected: { repair: 4865, resale: 12000, profitAtMaxBid: 2518 } } };
  const listing = { year: 2017, make: "Audi", model: "A3", vin: "WAUAAAAAAAAAAAAAA", currentBid: 1450 };
  const now = new Date("2026-06-01T10:00:00.000Z");

  it("fills the vehicle, the forecast and the price the lot showed", () => {
    const d = draftFromAnalysis({ id: "an1", inputValue: "https://www.copart.com/lot/1", listingSnapshot: listing, calc }, now);
    expect(d).toMatchObject({
      analysisId: "an1",
      title: "2017 Audi A3",
      vin: "WAUAAAAAAAAAAAAAA",
      estimatedMaxBid: 3100,
      estimatedResale: 12000,
      estimatedRepair: 4865,
      estimatedProfit: 2518,
      purchasePrice: 1450,
      purchasedAt: "2026-06-01T10:00:00.000Z",
    });
  });

  it("leaves everything that happened for the person to fill in", () => {
    const d = draftFromAnalysis({ id: "an1", inputValue: "x", listingSnapshot: listing, calc }, now);
    for (const k of ["salePrice", "soldAt", "notes", "auctionFeesActual", "transportActual", "partsActual", "laborActual", "otherCostsActual"] as const) {
      expect(d[k]).toBeNull();
    }
  });

  it("still works when the listing or the numbers are missing (a report that never finished reading)", () => {
    const d = draftFromAnalysis({ id: "an2", inputValue: "2016 BMW 228i pasted text that goes on and on", listingSnapshot: null, calc: null }, now);
    expect(d.title).toBe("2016 BMW 228i pasted text that goes on and on");
    expect(d.vin).toBeNull();
    expect(d.estimatedMaxBid).toBeNull();
    expect(d.estimatedProfit).toBeNull();
    expect(d.purchasePrice).toBeNull();
  });

  it("keeps a long pasted text from becoming a long title", () => {
    const d = draftFromAnalysis({ id: "an3", inputValue: "x".repeat(500), listingSnapshot: null, calc: null }, now);
    expect(d.title.length).toBe(120);
  });

  it("keeps a missing max bid (no bid reaches the profit target) as unknown, not as zero", () => {
    const d = draftFromAnalysis({ id: "an4", inputValue: "x", listingSnapshot: listing, calc: { ...calc, maxBid: null } }, now);
    expect(d.estimatedMaxBid).toBeNull();
  });
});
