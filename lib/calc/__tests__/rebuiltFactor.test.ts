import { describe, expect, it } from "vitest";

import { assumptionsFromSettings, DEFAULT_SETTINGS, EXPORT_REBUILT_FACTOR_BPS } from "../build";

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
