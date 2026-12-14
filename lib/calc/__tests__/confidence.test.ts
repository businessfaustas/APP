import { describe, expect, it } from "vitest";

import { findDemoFixtureById } from "@/lib/demo/fixtures";
import type { RepairLineItem } from "@/lib/domain/schemas";

import { confidenceBand, repairReliability } from "../confidence";
import { DEFAULT_SETTINGS } from "../build";
import { aggregateRepair } from "../repair";

const audi = findDemoFixtureById("audi-a3")!;
const rates = {
  partsSourcePreference: "AFTERMARKET" as const,
  partsDiscountBps: DEFAULT_SETTINGS.partsDiscountBps,
  laborRate: DEFAULT_SETTINGS.laborRate,
  paintMaterialsPerHour: DEFAULT_SETTINGS.paintMaterialsPerHour,
};

function line(patch: Partial<RepairLineItem>): RepairLineItem {
  return { ...audi.repair.lineItems[0]!, ...patch };
}

describe("confidenceBand", () => {
  it("follows the AI's own confidence for damage it can see", () => {
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.92, probability: 1, priceOrigin: "REFERENCE" })).toBe("high");
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.8, probability: 1, priceOrigin: "MARKET" })).toBe("high");
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.7, probability: 1, priceOrigin: "MARKET" })).toBe("medium");
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.4, probability: 1, priceOrigin: "MARKET" })).toBe("low");
  });

  it("never rates damage nobody has seen as high", () => {
    expect(confidenceBand({ origin: "HIDDEN_LIKELY", confidence: 0.95, probability: 0.9, priceOrigin: "REFERENCE" })).toBe("medium");
    expect(confidenceBand({ origin: "HIDDEN_LIKELY", confidence: 0.95, probability: 0.55, priceOrigin: "REFERENCE" })).toBe("low");
  });

  it("treats a rule's allowance as medium", () => {
    expect(confidenceBand({ origin: "RULE", confidence: 1, probability: 1, priceOrigin: "REFERENCE" })).toBe("medium");
  });

  it("lowers the band one step when the price is an AI guess", () => {
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.95, probability: 1, priceOrigin: "AI_ESTIMATE" })).toBe("medium");
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.7, probability: 1, priceOrigin: "AI_ESTIMATE" })).toBe("low");
    expect(confidenceBand({ origin: "VISIBLE", confidence: 0.3, probability: 1, priceOrigin: "AI_ESTIMATE" })).toBe("low");
  });
});

describe("repairReliability", () => {
  it("splits the expected repair cost over the bands and adds up to the engine's line total", () => {
    const items = audi.repair.lineItems;
    const r = repairReliability(items, rates);
    expect(r.byBand.high + r.byBand.medium + r.byBand.low).toBe(r.total);
    expect(r.total).toBeGreaterThan(0);
    const shares = [r.shareBps.high, r.shareBps.medium, r.shareBps.low].reduce<number>((a, b) => a + (b ?? 0), 0);
    expect(Math.abs(shares - 10000)).toBeLessThanOrEqual(2);
    // The parts and labor the engine uses, before contingency.
    const inputs = aggregateRepair(items, "expected", { partsSourcePreference: "AFTERMARKET", contingencyOverrideBps: null }, 1500);
    expect(inputs.partsCost + inputs.subletCost).toBeGreaterThan(0);
  });

  it("counts only likely-hidden lines as unseen, and keeps worst-case-only lines out of the expected split", () => {
    const visible = line({ id: "v", origin: "VISIBLE", confidence: 0.9, probability: 1, priceOrigin: "REFERENCE", included: true });
    const hiddenLikely = line({ id: "h1", origin: "HIDDEN_LIKELY", probability: 0.6, priceOrigin: "REFERENCE", included: true });
    const hiddenUnlikely = line({ id: "h2", origin: "HIDDEN_LIKELY", probability: 0.3, priceOrigin: "REFERENCE", included: true });
    const r = repairReliability([visible, hiddenLikely, hiddenUnlikely], rates);
    expect(r.hidden).toBeGreaterThan(0);
    expect(r.byBand.high).toBeGreaterThan(0);
    expect(r.byBand.low).toBe(r.hidden);
    expect(r.worstCaseOnly).toBeGreaterThan(0);
    expect(r.lines).toBe(2);
    expect(r.highLines).toBe(1);
  });

  it("has nothing to share when no line counts", () => {
    const r = repairReliability([line({ included: false })], rates);
    expect(r.total).toBe(0);
    expect(r.shareBps.high).toBeNull();
  });
});
