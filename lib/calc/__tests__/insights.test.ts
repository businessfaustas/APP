import { describe, expect, it } from "vitest";

import { calculate } from "../calculator";
import { dealScoreParts } from "../dealScore";
import { goBid, profitAtBid, scoreBreakdown, totalCostAtBid, verdictChecks } from "../insights";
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
});
