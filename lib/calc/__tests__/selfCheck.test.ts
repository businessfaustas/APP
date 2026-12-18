import { describe, expect, it } from "vitest";

import { DEMO_FIXTURES } from "@/lib/demo/fixtures";
import { runDemoFixtureOffline } from "@/lib/demo/offline";

import { assumptionsFromSettings, buildCalc, DEFAULT_SETTINGS } from "../build";
import { calculate } from "../calculator";
import { SELF_CHECK_KEYS, selfCheck, type SelfCheckKey } from "../selfCheck";
import type { CalcInput, CalculationResult, ScenarioResult } from "../types";
import { REFERENCE_SETTINGS, referenceInput } from "./fixtures";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Applies a tamper to a copy of the correct result and returns the keys of the checks that then fail. */
function failingAfter(tamper: (r: CalculationResult) => void, input: CalcInput = referenceInput()): SelfCheckKey[] {
  const r = clone(calculate(input, REFERENCE_SETTINGS));
  tamper(r);
  return selfCheck(input, REFERENCE_SETTINGS, r).failed.map((c) => c.key);
}

describe("selfCheck: a correct calculation reconciles", () => {
  it("runs every check on the Audi A3 reference case and all pass", () => {
    const input = referenceInput();
    const result = selfCheck(input, REFERENCE_SETTINGS, calculate(input, REFERENCE_SETTINGS));
    expect(result.ok).toBe(true);
    expect(result.failed).toEqual([]);
    expect(result.checks.map((c) => c.key)).toEqual([...SELF_CHECK_KEYS]);
  });

  it("leaves the reference numbers alone (it only reads)", () => {
    const input = referenceInput();
    const r = calculate(input, REFERENCE_SETTINGS);
    const before = JSON.stringify(r);
    selfCheck(input, REFERENCE_SETTINGS, r);
    expect(JSON.stringify(r)).toBe(before);
    expect([r.maxBid, r.comfortBid, r.breakEvenBid]).toEqual([3100, 2375, 5500]);
  });

  it("passes for every demo lot with the default settings", () => {
    for (const fx of DEMO_FIXTURES) {
      const { assembled, calc } = runDemoFixtureOffline(fx.id, new Date("2026-10-01T12:00:00Z"));
      const built = buildCalc(assembled.base, assumptionsFromSettings(DEFAULT_SETTINGS));
      const result = selfCheck(built.input, built.settings, calc);
      expect(result.failed, `${fx.id}: ${result.failed.map((f) => `${f.key} ${f.detail}`).join(" | ")}`).toEqual([]);
    }
  });

  it("passes when no bid reaches the target (nothing to buy)", () => {
    const input = referenceInput({
      scenarios: {
        ...referenceInput().scenarios,
        expected: { ...referenceInput().scenarios.expected, mvClean: 4000 },
        best: { ...referenceInput().scenarios.best, mvClean: 4500 },
        worst: { ...referenceInput().scenarios.worst, mvClean: 3500 },
      },
    });
    const r = calculate(input, REFERENCE_SETTINGS);
    expect(r.maxBid).toBeNull();
    expect(selfCheck(input, REFERENCE_SETTINGS, r).failed).toEqual([]);
  });

  it("passes across a seeded sweep of prices, repairs, taxes and increments", () => {
    let seed = 20261218;
    const rnd = (lo: number, hi: number) => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return lo + Math.floor((seed / 4294967296) * (hi - lo + 1));
    };
    const base = referenceInput();
    for (let i = 0; i < 300; i++) {
      const mv = rnd(4000, 60000);
      const parts = rnd(0, 9000);
      const input: CalcInput = {
        ...base,
        distanceMiles: rnd(20, 2500),
        currentBid: rnd(0, 3) === 0 ? null : rnd(0, 20000),
        extraFixedCosts: rnd(0, 1) ? [{ label: "Inspection", amount: rnd(0, 800) }] : [],
        scenarios: {
          best: { ...base.scenarios.best, mvClean: Math.round(mv * 1.08), repair: { ...base.scenarios.best.repair, partsCost: Math.round(parts * 0.8) } },
          expected: { ...base.scenarios.expected, mvClean: mv, repair: { ...base.scenarios.expected.repair, partsCost: parts } },
          worst: { ...base.scenarios.worst, mvClean: Math.round(mv * 0.92), repair: { ...base.scenarios.worst.repair, partsCost: Math.round(parts * 1.4) } },
        },
      };
      const settings = {
        ...REFERENCE_SETTINGS,
        bidIncrement: [25, 50, 100][rnd(0, 2)]!,
        salesTaxBps: rnd(0, 800),
        brokerFee: rnd(0, 400),
        partsDiscountBps: rnd(0, 2000),
        rebuiltFactorBps: rnd(5000, 10000),
        storageDays: rnd(0, 20),
        storagePerDay: rnd(0, 40),
      };
      const result = selfCheck(input, settings, calculate(input, settings));
      expect(result.failed, `run ${i}: ${result.failed.map((f) => `${f.key} ${f.detail}`).join(" | ")}`).toEqual([]);
    }
  });
});

describe("selfCheck: a wrong number is caught, and by the right check", () => {
  const exp = (r: CalculationResult): ScenarioResult => r.scenarios.expected;

  it("a profit that is one dollar off", () => {
    expect(failingAfter((r) => void (exp(r).profitAtMaxBid = exp(r).profitAtMaxBid! + 1))).toContain("profit");
  });

  it("a fee counted twice", () => {
    const keys = failingAfter((r) => {
      const a = r.acquisitionAtMaxBid!;
      a.fees.lines.push({ ...a.fees.lines[0]! });
      a.fees.total += a.fees.lines[0]!.amount;
    });
    expect(keys).toContain("feesOnce");
  });

  it("a fee total that does not match its lines", () => {
    expect(failingAfter((r) => void (r.acquisitionAtMaxBid!.fees.total += 10))).toContain("feesOnce");
  });

  it("a purchase total that is not the sum of its parts", () => {
    expect(failingAfter((r) => void (r.acquisitionAtMaxBid!.total += 100))).toContain("acquisitionSum");
  });

  it("a contingency that is counted twice", () => {
    const keys = failingAfter((r) => {
      const s = exp(r);
      s.repairBreakdown.contingency *= 2;
    });
    expect(keys).toEqual(expect.arrayContaining(["repairParts", "contingencyOnce"]));
  });

  it("a repair total that hides cost outside its breakdown", () => {
    expect(failingAfter((r) => void (exp(r).repair += 50))).toContain("repairParts");
  });

  it("a max bid one increment too high", () => {
    expect(failingAfter((r) => void (r.maxBid = r.maxBid! + 25))).toContain("maxBid");
  });

  it("a max bid one increment too low", () => {
    expect(failingAfter((r) => void (r.maxBid = r.maxBid! - 25))).toContain("maxBid");
  });

  it("a comfort bid above what the worst case can afford", () => {
    expect(failingAfter((r) => void (r.comfortBid = r.comfortBid! + 100))).toContain("comfortBid");
  });

  it("a break-even bid that stops short", () => {
    expect(failingAfter((r) => void (r.breakEvenBid = r.breakEvenBid! - 100))).toContain("breakEvenBid");
  });

  it("a max bid above the break-even bid", () => {
    expect(failingAfter((r) => void (r.maxBid = r.breakEvenBid! + 25))).toContain("bidOrder");
  });

  it("an ROI worked on the bid instead of the whole investment", () => {
    const keys = failingAfter((r) => {
      const s = exp(r);
      s.roiAtMaxBidBps = Math.round((s.profitAtMaxBid! * 10000) / r.maxBid!);
    });
    expect(keys).toContain("roi");
  });

  it("a total investment that forgets a cost", () => {
    const keys = failingAfter((r) => void (exp(r).totalCostAtMaxBid! -= 300));
    expect(keys).toContain("investmentSum");
  });

  it("a non-acquisition total that does not add up", () => {
    expect(failingAfter((r) => void (exp(r).nonAcquisitionCosts += 1))).toContain("costsSum");
  });

  it("a transport or holding cost that does not follow the rules", () => {
    expect(failingAfter((r) => void (exp(r).logistics += 40))).toContain("costRules");
    expect(failingAfter((r) => void (exp(r).holding += 8))).toContain("costRules");
  });

  it("sales tax that is not the configured percentage of the bid", () => {
    expect(failingAfter((r) => void (r.acquisitionAtMaxBid!.salesTax += 5))).toContain("salesTax");
  });

  it("a cents value where whole dollars are expected", () => {
    expect(failingAfter((r) => void (exp(r).resale += 0.5))).toContain("wholeDollars");
    expect(failingAfter((r) => void (exp(r).resale = Number.NaN))).toContain("wholeDollars");
  });

  it("a waterfall that does not end at the expected profit", () => {
    expect(failingAfter((r) => void (r.waterfall[r.waterfall.length - 1]!.amount += 10))).toContain("waterfall");
  });

  it("scenarios in the wrong order", () => {
    expect(failingAfter((r) => void (r.scenarios.best.resale = r.scenarios.worst.resale - 1))).toContain("scenarioOrder");
  });

  it("reports a plain-words detail for each failed check", () => {
    const input = referenceInput();
    const r = clone(calculate(input, REFERENCE_SETTINGS));
    r.maxBid = r.maxBid! + 25;
    const out = selfCheck(input, REFERENCE_SETTINGS, r);
    expect(out.ok).toBe(false);
    expect(out.failed[0]!.detail).toMatch(/max bid/);
  });
});
