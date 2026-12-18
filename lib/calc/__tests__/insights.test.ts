import { describe, expect, it } from "vitest";

import { calculate } from "../calculator";
import { dealScoreParts } from "../dealScore";
import { goBid, profitAtBid, rationalPrice, scenariosAtBid, scoreBreakdown, totalCostAtBid, verdictChecks } from "../insights";
import { REFERENCE_SETTINGS, referenceInput } from "./fixtures";

describe("report insights (read-only views over the engine)", () => {
  const input = referenceInput();
  const r = calculate(input, REFERENCE_SETTINGS);

  it("profit at the max bid is what the engine reports, and one bid higher costs more", () => {
    for (const k of ["best", "expected", "worst"] as const) {
      expect(profitAtBid(input, REFERENCE_SETTINGS, r, k, r.maxBid!)).toBe(r.scenarios[k].profitAtMaxBid);
      expect(totalCostAtBid(input, REFERENCE_SETTINGS, r, k, r.maxBid!)).toBe(r.scenarios[k].totalCostAtMaxBid);
      expect(profitAtBid(input, REFERENCE_SETTINGS, r, k, r.maxBid! + 100)).toBeLessThan(r.scenarios[k].profitAtMaxBid!);
    }
  });

  it("the scenario table at a chosen price matches the engine at the max bid and is the same sum elsewhere", () => {
    const at = scenariosAtBid(input, REFERENCE_SETTINGS, r, r.maxBid!);
    expect(at.bid).toBe(r.maxBid);
    for (const k of ["best", "expected", "worst"] as const) {
      expect(at.profit[k]).toBe(r.scenarios[k].profitAtMaxBid);
      // what buying costs is the same in every scenario: total cost minus the costs that are not the car itself
      expect(at.acquisition).toBe(r.scenarios[k].totalCostAtMaxBid! - r.scenarios[k].nonAcquisitionCosts);
    }
    const higher = scenariosAtBid(input, REFERENCE_SETTINGS, r, r.maxBid! + 500);
    expect(higher.acquisition).toBeGreaterThan(at.acquisition);
    expect(higher.profit.expected).toBeLessThan(at.profit.expected);
  });

  it("profit is zero in the expected case at the break-even bid (give or take one increment)", () => {
    const at = profitAtBid(input, REFERENCE_SETTINGS, r, "expected", r.breakEvenBid!);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(200);
  });

  it("a suggested Go bid is never above the max bid and never below the current one", () => {
    const g = goBid(input, REFERENCE_SETTINGS, r);
    if (g) {
      expect(g.bid).toBeLessThanOrEqual(r.maxBid!);
      expect(g.bid).toBeGreaterThanOrEqual(input.currentBid!);
    }
  });

  it("suggests a Go bid when only the worst-case loss makes the verdict cautious", () => {
    const heavy = referenceInput({
      currentBid: null,
      signals: { severity: 4, frameSuspected: false, floodSuspected: false, airbagsDeployed: false, overallConfidence: 0.8, flags: [] },
      scenarios: {
        ...referenceInput().scenarios,
        worst: {
          ...referenceInput().scenarios.worst,
          repair: { partsCost: 4000, bodyHours: 24, paintHours: 9, mechHours: 3, subletCost: 700, contingencyBps: 2500 },
        },
      },
    });
    const res = calculate(heavy, REFERENCE_SETTINGS);
    expect(res.verdict).toBe("BE_CAUTIOUS");
    const g = goBid(heavy, REFERENCE_SETTINGS, res);
    expect(g).not.toBeNull();
    expect(g!.bid).toBeLessThan(res.maxBid!);
    // at that bid the same rules really say GO
    const acq = totalCostAtBid(heavy, REFERENCE_SETTINGS, res, "worst", g!.bid);
    expect(profitAtBid(heavy, REFERENCE_SETTINGS, res, "worst", g!.bid) * 10000).toBeGreaterThanOrEqual(-2000 * acq);
  });

  it("returns no Go bid for a car that is already Go", () => {
    const easy = referenceInput({
      currentBid: null,
      signals: { severity: 2, frameSuspected: false, floodSuspected: false, airbagsDeployed: false, overallConfidence: 0.9, flags: [] },
    });
    const res = calculate(easy, REFERENCE_SETTINGS);
    if (res.verdict === "GO") expect(goBid(easy, REFERENCE_SETTINGS, res)).toBeNull();
  });

  it("lists the nine verdict checks, and they agree with the verdict", () => {
    const checks = verdictChecks(input, r);
    expect(checks).toHaveLength(9);
    const failing = checks.filter((c) => !c.ok);
    if (r.verdict === "GO") expect(failing).toEqual([]);
    else expect(failing.length).toBeGreaterThan(0);
  });

  it("the score breakdown adds up to the engine's deal score", () => {
    const parts = scoreBreakdown(input, r);
    const sum = parts.reduce((s, p) => s + p.points, 0);
    expect(Math.round(Math.min(100, Math.max(0, 100 + sum)))).toBe(r.dealScore);
    expect(
      dealScoreParts({ maxBid: null, currentBid: null, headroomBps: null, signals: input.signals, worstProfitAtMaxBid: null, expectedRoiAtMaxBidBps: null }),
    ).toBeNull();
  });

  describe("the rational price (always an answer)", () => {
    const withRepair = (expectedParts: number, bestParts: number, worstParts: number) => {
      const base = referenceInput({ currentBid: null }).scenarios;
      return referenceInput({
        currentBid: null,
        scenarios: {
          best: { ...base.best, repair: { ...base.best.repair, partsCost: bestParts } },
          expected: { ...base.expected, repair: { ...base.expected.repair, partsCost: expectedParts } },
          worst: { ...base.worst, repair: { ...base.worst.repair, partsCost: worstParts } },
        },
      });
    };

    it("is the max bid when a bid reaches the profit target", () => {
      const p = rationalPrice(input, REFERENCE_SETTINGS, r);
      expect(p.basis).toBe("target");
      expect(p.bid).toBe(r.maxBid);
      expect(p.expectedProfit).toBeGreaterThanOrEqual(r.targetProfit);
      expect(p.lossAtZero).toBe(0);
    });

    it("falls back to the break-even bid when no bid reaches the target but one breaks even", () => {
      // Repairs that leave a little over zero, but less than the profit asked for.
      let found = false;
      for (let parts = 3000; parts <= 9000 && !found; parts += 50) {
        const i = withRepair(parts, parts - 800, parts + 1500);
        const res = calculate(i, REFERENCE_SETTINGS);
        if (res.maxBid === null && res.breakEvenBid !== null) {
          found = true;
          const p = rationalPrice(i, REFERENCE_SETTINGS, res);
          expect(p.basis).toBe("breakEven");
          expect(p.bid).toBe(res.breakEvenBid);
          expect(p.expectedProfit).toBeGreaterThanOrEqual(0);
        }
      }
      expect(found).toBe(true);
    });

    it("gives the best-case break-even as a labelled ceiling when only the best case breaks even", () => {
      let found = false;
      for (let parts = 3000; parts <= 14000 && !found; parts += 50) {
        const i = withRepair(parts, 1700, parts + 1500);
        const res = calculate(i, REFERENCE_SETTINGS);
        if (res.maxBid === null && res.breakEvenBid === null) {
          const p = rationalPrice(i, REFERENCE_SETTINGS, res);
          if (p.basis !== "bestCase") continue;
          found = true;
          expect(p.bid).not.toBeNull();
          expect(p.expectedProfit!).toBeLessThan(0);
          expect(p.lossAtZero).toBeGreaterThan(0);
          // at that price the best case is at (or just above) zero, one step higher it is below
          expect(profitAtBid(i, REFERENCE_SETTINGS, res, "best", p.bid!)).toBeGreaterThanOrEqual(0);
          expect(profitAtBid(i, REFERENCE_SETTINGS, res, "best", p.bid! + REFERENCE_SETTINGS.bidIncrement)).toBeLessThan(0);
        }
      }
      expect(found).toBe(true);
    });

    it("says there is no price when even the best case loses on a free car, and by how much the expected case loses", () => {
      const i = withRepair(30000, 28000, 32000);
      const res = calculate(i, REFERENCE_SETTINGS);
      expect(res.maxBid).toBeNull();
      const p = rationalPrice(i, REFERENCE_SETTINGS, res);
      expect(p.basis).toBe("none");
      expect(p.bid).toBeNull();
      expect(p.expectedProfit).toBeNull();
      expect(p.lossAtZero).toBeGreaterThan(5000);
    });
  });
});
