import { describe, expect, it } from "vitest";

import { findDemoFixtureById } from "@/lib/demo/fixtures";

import { assumptionsFromSettings, DEFAULT_SETTINGS, runAnalysisCalc, type AnalysisBase, type ExportProfileData } from "../build";
import { compareCountries, pickCountryOptions, type CountryOption } from "../countries";
import { placeholderFeeSchedule } from "../placeholderFees";

const audi = findDemoFixtureById("audi-a3")!;

function profile(over: Partial<ExportProfileData>): ExportProfileData {
  return {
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
    ...over,
  };
}

const lt = profile({});
const de = profile({
  id: "de",
  name: "Germany via Bremerhaven",
  countryCode: "DE",
  oceanFreight: 1300,
  vatBps: 1900,
  registrationTax: 200,
  complianceConversion: 600,
});
const pl = profile({ id: "pl", name: "Poland via Gdańsk", countryCode: "PL", currency: "PLN", vatBps: 2300, registrationTax: 300 });

function base(extra: Partial<AnalysisBase> = {}): AnalysisBase {
  return {
    lineItems: audi.repair.lineItems,
    baseContingencyBps: audi.repair.baseContingencyBps,
    mvClean: audi.market.mvClean,
    destinationResale: null,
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
    ...extra,
  };
}

const a = { ...assumptionsFromSettings(DEFAULT_SETTINGS), exitStrategy: "EXPORT" as const, rebuiltFactorBps: 8000 };
const options: CountryOption[] = [lt, de, pl].map((p) => ({ profile: p, milesToPort: 300 }));
const clean = { gross: { best: 52_000, expected: 50_000, worst: 48_000 }, vatBps: 2100 };

describe("compareCountries", () => {
  it("adds up every cost line and orders the countries by landed cost", () => {
    const rows = compareCountries(base(), a, options, 3000);
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      const b = r.breakdown;
      expect(b.auction + b.freight + b.duty + b.vat + b.destination + b.repair + b.other).toBe(r.landedCost);
      expect(b.auction).toBeGreaterThan(3000);
    }
    expect(rows.map((r) => r.landedCost)).toEqual([...rows.map((r) => r.landedCost)].sort((x, y) => x - y));
    // Germany has the cheaper freight and lower VAT in these profiles, so it must not cost more than Lithuania here except by its dearer compliance
    const byCode = Object.fromEntries(rows.map((r) => [r.countryCode, r]));
    expect(byCode.DE!.breakdown.vat).toBeLessThan(byCode.LT!.breakdown.vat);
    expect(byCode.DE!.breakdown.freight).toBeLessThan(byCode.LT!.breakdown.freight);
  });

  it("agrees with the engine for the country the report was made for", () => {
    const b = base({ destinationClean: clean });
    const result = runAnalysisCalc(b, a);
    const maxBid = result.maxBid!;
    const sel = compareCountries(b, a, options, maxBid).find((r) => r.selected)!;
    expect(sel.countryCode).toBe("LT");
    // At the max bid the resale needed to meet the target is the resale the engine expects, give or take rounding.
    expect(Math.abs(sel.requiredResale! - result.scenarios.expected.resale)).toBeLessThanOrEqual(maxBid > 0 ? 25 : 0);
    expect(sel.landedCost + result.scenarios.expected.selling).toBe(result.scenarios.expected.resale - (result.scenarios.expected.profitAtMaxBid ?? 0));
  });

  it("works back from the resale to the advertised price of a clean car, with VAT for a VAT-registered buyer", () => {
    const plain = compareCountries(base(), { ...a, vatRecoverable: false }, options, 3000).find((r) => r.countryCode === "LT")!;
    const registered = compareCountries(base(), { ...a, vatRecoverable: true }, options, 3000).find((r) => r.countryCode === "LT")!;
    // 80% rebuilt value: the clean price must be a quarter higher than the resale needed
    expect(plain.requiredClean).toBe(Math.round(plain.requiredResale! * 1.25));
    expect(registered.vatRecoverable).toBe(true);
    // the VAT-registered buyer pays no import VAT, so lands cheaper
    expect(registered.landedCost).toBeLessThan(plain.landedCost);
    // and the advertised price it needs has the 21% VAT in it
    expect(registered.requiredClean!).toBeGreaterThan(Math.round(registered.requiredResale! * 1.25));
  });

  it("only compares a researched price for the country it was researched for", () => {
    const rows = compareCountries(base({ destinationClean: clean }), a, options, 3000);
    const lt = rows.find((r) => r.countryCode === "LT")!;
    expect(lt.researchedClean).toBe(50_000);
    expect(lt.marginBps).not.toBeNull();
    for (const r of rows.filter((x) => x.countryCode !== "LT")) {
      expect(r.researchedClean).toBeNull();
      expect(r.marginBps).toBeNull();
    }
  });

  it("does not change the report's own numbers (the reference case is untouched)", () => {
    const retail = runAnalysisCalc(base({ exportProfile: null }), assumptionsFromSettings(DEFAULT_SETTINGS));
    compareCountries(base({ exportProfile: null }), a, options, 3000);
    expect(runAnalysisCalc(base({ exportProfile: null }), assumptionsFromSettings(DEFAULT_SETTINGS))).toEqual(retail);
  });
});

describe("pickCountryOptions", () => {
  it("keeps one profile per country: shared over a buyer's own, the profile the report used over both", () => {
    const own = { profile: profile({ id: "lt-own", name: "My Lithuania" }), milesToPort: 300, shared: false };
    const shared = { profile: lt, milesToPort: 300, shared: true };
    const other = { profile: de, milesToPort: 300, shared: true };
    expect(
      pickCountryOptions([own, shared, other], null)
        .map((o) => o.profile.id)
        .sort(),
    ).toEqual(["de", "lt"]);
    expect(pickCountryOptions([own, shared, other], "lt-own").find((o) => o.profile.countryCode === "LT")!.profile.id).toBe("lt-own");
    expect(pickCountryOptions([shared, own], null).find((o) => o.profile.countryCode === "LT")!.profile.id).toBe("lt");
  });
});
