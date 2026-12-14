import { describe, expect, it } from "vitest";

import { applyAssumptionPatch } from "@/lib/analysis/overrides";
import { findDemoFixtureById } from "@/lib/demo/fixtures";

import { assumptionsFromSettings, DEFAULT_SETTINGS, EXPORT_REBUILT_FACTOR_BPS, lockRebuiltFactor, runAnalysisCalc, type AnalysisBase } from "../build";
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
  it("is 100% for every export, whatever share was saved before", () => {
    expect(EXPORT_REBUILT_FACTOR_BPS).toBe(10_000);
    for (const saved of [5000, 7000, 8000, 9700]) {
      expect(assumptionsFromSettings({ ...DEFAULT_SETTINGS, exitStrategy: "EXPORT", rebuiltFactorBps: saved }).rebuiltFactorBps).toBe(10_000);
    }
  });

  it("stays the saved share for a resale in the US, where a rebuilt title is discounted", () => {
    expect(assumptionsFromSettings({ ...DEFAULT_SETTINGS, exitStrategy: "RETAIL_REBUILT", rebuiltFactorBps: 7000 }).rebuiltFactorBps).toBe(7000);
  });
});

describe("the rebuilt-title share is locked for an export", () => {
  const a = assumptionsFromSettings(DEFAULT_SETTINGS);

  it("forces 100% whatever a What-if override or an older report holds", () => {
    expect(lockRebuiltFactor({ ...a, exitStrategy: "EXPORT", rebuiltFactorBps: 5000 }).rebuiltFactorBps).toBe(10_000);
    expect(applyAssumptionPatch({ ...a, exitStrategy: "EXPORT" }, { rebuiltFactorBps: 9700 }).rebuiltFactorBps).toBe(10_000);
    // a report switched to an export in What if? is locked too; a US resale keeps the typed share
    expect(applyAssumptionPatch(a, { exitStrategy: "EXPORT", rebuiltFactorBps: 6000 }).rebuiltFactorBps).toBe(10_000);
    expect(applyAssumptionPatch(a, { rebuiltFactorBps: 6000 }).rebuiltFactorBps).toBe(6000);
  });

  it("is not part of an export's calculation: a lower share changes nothing", () => {
    const at100 = runAnalysisCalc(exportBase, { ...a, exitStrategy: "EXPORT", rebuiltFactorBps: 10_000 });
    const typed = runAnalysisCalc(exportBase, { ...a, exitStrategy: "EXPORT", rebuiltFactorBps: 5000 });
    expect(typed.maxBid).toBe(at100.maxBid);
    expect(typed.scenarios.expected.resale).toBe(at100.scenarios.expected.resale);
    // and the US resale still moves with it
    const us = (bps: number) => runAnalysisCalc({ ...exportBase, exportProfile: null }, { ...a, exitStrategy: "RETAIL_REBUILT", rebuiltFactorBps: bps });
    expect(us(5000).scenarios.expected.resale).toBeLessThan(us(10_000).scenarios.expected.resale);
  });
});
