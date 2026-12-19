import { describe, expect, it } from "vitest";

import { applyAssumptionPatch } from "@/lib/analysis/overrides";
import { findDemoFixtureById } from "@/lib/demo/fixtures";

import { assumptionsFromSettings, DEFAULT_SETTINGS, DEFAULT_REBUILT_FACTOR_BPS, withExitStrategy, runAnalysisCalc, type AnalysisBase } from "../build";
import { placeholderFeeSchedule } from "../placeholderFees";

const audi = findDemoFixtureById("audi-a3")!;

const lt = {
  id: "lt",
  name: "Lithuania via Klaipėda (container)",
  countryCode: "LT",
  currency: "EUR",
  departurePortZip: "07114",
  inlandToPortCentsPerMile: 100,
  portAndLoading: 350,
  oceanFreight: 1450,
  marineInsuranceBps: 150,
  destinationPortFees: 450,
  customsBrokerFee: 250,
  dutyBps: 1000,
  vatBps: 2100,
  vatRecoverableDefault: false,
  registrationTax: 300,
  complianceConversion: 450,
  deliveryFromPort: 150,
  isPlaceholder: true,
};

const exportBase: AnalysisBase = {
  lineItems: audi.repair.lineItems,
  baseContingencyBps: audi.repair.baseContingencyBps,
  mvClean: audi.market.mvClean,
  destinationResale: null,
  destinationClean: { gross: { best: 30_000, expected: 28_000, worst: 25_000 }, vatBps: 2100 },
  distanceMiles: audi.distanceMiles,
  milesToPort: 300,
  currentBid: null,
  feeSchedules: {
    LICENSED_DEALER: placeholderFeeSchedule("COPART", "LICENSED_DEALER"),
    PUBLIC_VIA_BROKER: placeholderFeeSchedule("COPART", "PUBLIC_VIA_BROKER"),
  },
  exportProfile: lt,
  signals: { severity: 5, frameSuspected: false, floodSuspected: false, airbagsDeployed: false, overallConfidence: 0.8, flags: [] },
  extraFixedCosts: [],
};

describe("what a repaired car sells for next to an undamaged one", () => {
  const a = assumptionsFromSettings(DEFAULT_SETTINGS);

  it("starts at 100% of the clean market value, whichever way the car is resold", () => {
    expect(DEFAULT_REBUILT_FACTOR_BPS).toBe(10_000);
    expect(DEFAULT_SETTINGS.rebuiltFactorBps).toBe(10_000);
    expect(a.rebuiltFactorBps).toBe(10_000);
    expect(assumptionsFromSettings({ ...DEFAULT_SETTINGS, exitStrategy: "EXPORT" }).rebuiltFactorBps).toBe(10_000);
  });

  it("is whatever was saved, for an export too: it can be lowered in the settings, under What if? and in an older report", () => {
    expect(assumptionsFromSettings({ ...DEFAULT_SETTINGS, exitStrategy: "EXPORT", rebuiltFactorBps: 9000 }).rebuiltFactorBps).toBe(9000);
    expect(applyAssumptionPatch({ ...a, exitStrategy: "EXPORT", rebuiltFactorBps: 10_000 }, { rebuiltFactorBps: 9700 }).rebuiltFactorBps).toBe(9700);
    expect(applyAssumptionPatch(a, { rebuiltFactorBps: 6000 }).rebuiltFactorBps).toBe(6000);
  });

  it("stays where it is when the resale strategy changes: 100% for both, and a lowered one is kept", () => {
    expect(withExitStrategy(a, "EXPORT").rebuiltFactorBps).toBe(10_000);
    expect(withExitStrategy({ ...a, exitStrategy: "EXPORT" }, "RETAIL_REBUILT").rebuiltFactorBps).toBe(10_000);
    expect(withExitStrategy({ ...a, rebuiltFactorBps: 6500 }, "EXPORT").rebuiltFactorBps).toBe(6500);
    expect(withExitStrategy({ ...a, exitStrategy: "EXPORT", rebuiltFactorBps: 9000 }, "RETAIL_REBUILT").rebuiltFactorBps).toBe(9000);
    expect(withExitStrategy(a, "RETAIL_REBUILT")).toBe(a);
  });

  it("changes an export's resale and max bid: a lower share is a lower price", () => {
    const at = (bps: number) => runAnalysisCalc(exportBase, { ...a, exitStrategy: "EXPORT", rebuiltFactorBps: bps });
    expect(at(9000).scenarios.expected.resale).toBeLessThan(at(10_000).scenarios.expected.resale);
    expect(at(9000).maxBid ?? 0).toBeLessThan(at(10_000).maxBid ?? 0);
    // and at 100% an export is priced at the destination price itself
    expect(at(10_000).scenarios.expected.resale).toBe(28_000);
  });
});
