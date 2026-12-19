import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS } from "@/lib/calc/build";
import type { SettingsSnapshot } from "@/lib/settings";

import { applyMarketCountry, profileForCountry, type MarketProfile } from "../marketCountry";

const base: SettingsSnapshot = { ...DEFAULT_SETTINGS, listToSaleBps: 9600, homeZip: "77002", currency: "USD", exportProfileId: null };
const lt: MarketProfile = { id: "p-lt", countryCode: "LT", vatRecoverableDefault: false, ownerUserId: null };
const ltOwn: MarketProfile = { id: "p-lt-own", countryCode: "LT", vatRecoverableDefault: true, ownerUserId: "u1" };
const fr: MarketProfile = { id: "p-fr", countryCode: "FR", vatRecoverableDefault: true, ownerUserId: "u1" };

describe("applyMarketCountry", () => {
  it("prices a US resale buyer's report for Lithuania as an export, with the rebuilt-title percentage the buyer has", () => {
    const us = { ...base, exitStrategy: "RETAIL_REBUILT" as const, rebuiltFactorBps: 7000, vatRecoverable: false };
    const out = applyMarketCountry(us, "LT", [lt, fr]);
    expect(out).toMatchObject({ exitStrategy: "EXPORT", exportProfileId: "p-lt", rebuiltFactorBps: 7000, vatRecoverable: false });
    // everything else the buyer saved stays as it was
    expect(out?.laborRate).toBe(us.laborRate);
    expect(out?.homeZip).toBe("77002");
  });

  it("starts at 100% and never changes the percentage when the country changes", () => {
    expect(base.rebuiltFactorBps).toBe(10_000);
    expect(applyMarketCountry(base, "FR", [fr])?.rebuiltFactorBps).toBe(10_000);
    const exporter = { ...base, exitStrategy: "EXPORT" as const, exportProfileId: "p-lt", rebuiltFactorBps: 9000 };
    expect(applyMarketCountry(exporter, "FR", [fr])?.rebuiltFactorBps).toBe(9000);
    expect(applyMarketCountry({ ...base, exitStrategy: "RETAIL_REBUILT", rebuiltFactorBps: 6500 }, "FR", [fr])?.rebuiltFactorBps).toBe(6500);
  });

  it("uses the country's usual VAT answer for a buyer who did not export, and keeps the buyer's own answer for one who did", () => {
    expect(applyMarketCountry(base, "FR", [fr])?.vatRecoverable).toBe(true);
    const exporter = { ...base, exitStrategy: "EXPORT" as const, exportProfileId: "p-lt", vatRecoverable: false };
    expect(applyMarketCountry(exporter, "FR", [fr])?.vatRecoverable).toBe(false);
  });

  it("switches an export buyer to the US market without touching the rebuilt-title percentage", () => {
    const exporter = { ...base, exitStrategy: "EXPORT" as const, exportProfileId: "p-lt", vatRecoverable: true, rebuiltFactorBps: 10_000 };
    expect(applyMarketCountry(exporter, "US", [])).toMatchObject({
      exitStrategy: "RETAIL_REBUILT",
      exportProfileId: null,
      vatRecoverable: false,
      rebuiltFactorBps: 10_000,
    });
    const retail = { ...base, exitStrategy: "RETAIL_REBUILT" as const, rebuiltFactorBps: 6500 };
    expect(applyMarketCountry(retail, "US", [])?.rebuiltFactorBps).toBe(6500);
  });

  it("returns null for a country without an import profile", () => {
    expect(applyMarketCountry(base, "JP", [lt, fr])).toBeNull();
  });
});

describe("profileForCountry", () => {
  it("keeps the profile the buyer already uses, else prefers the shared one", () => {
    expect(profileForCountry("LT", [lt, ltOwn], "p-lt-own")?.id).toBe("p-lt-own");
    expect(profileForCountry("LT", [ltOwn, lt], null)?.id).toBe("p-lt");
    expect(profileForCountry("LT", [ltOwn], null)?.id).toBe("p-lt-own");
    expect(profileForCountry("DE", [lt], null)).toBeNull();
  });
});
