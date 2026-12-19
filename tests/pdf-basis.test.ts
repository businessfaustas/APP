import { describe, expect, it } from "vitest";

import { assumptionsFromSettings, buildCalc, DEFAULT_SETTINGS, runAnalysisCalc } from "@/lib/calc/build";
import { runDemoFixtureOffline } from "@/lib/demo/offline";
import { resaleBasis, resaleBasisText } from "@/lib/pdf/basis";

const NOW = new Date("2026-10-01T12:00:00Z");

function basisFor(patch: Partial<ReturnType<typeof assumptionsFromSettings>>) {
  const { assembled } = runDemoFixtureOffline("audi-a3", NOW);
  const a = { ...assumptionsFromSettings(DEFAULT_SETTINGS), ...patch };
  const built = buildCalc(assembled.base, a);
  const calc = runAnalysisCalc(assembled.base, a);
  return { calc, basis: resaleBasis(built, a, assembled.base.destinationClean, calc.scenarios.expected.resale) };
}

describe("the PDF's resale basis line", () => {
  it("says the clean-title market value times 100% when nothing was changed", () => {
    const { calc, basis } = basisFor({});
    expect(basis).toMatchObject({ kind: "clean", cleanValue: 17_700, cleanSetByBuyer: false, rebuiltBps: 10_000, resale: 17_700 });
    expect(calc.scenarios.expected.resale).toBe(17_700);
    expect(resaleBasisText(basis!)).toBe("Resale basis: clean-title market value $17,700 x 100% rebuilt-title value = $17,700 expected resale.");
  });

  it("shows the clean value the buyer typed, marked as theirs, and follows it into the resale", () => {
    const { calc, basis } = basisFor({ mvCleanOverride: 20_000 });
    expect(calc.scenarios.expected.resale).toBe(20_000);
    expect(resaleBasisText(basis!)).toBe("Resale basis: clean-title market value $20,000 (set by you) x 100% rebuilt-title value = $20,000 expected resale.");
  });

  it("shows a lowered percentage and the resale that comes from it", () => {
    const { calc, basis } = basisFor({ mvCleanOverride: 20_000, rebuiltFactorBps: 8000 });
    expect(calc.scenarios.expected.resale).toBe(16_000);
    expect(resaleBasisText(basis!)).toBe("Resale basis: clean-title market value $20,000 (set by you) x 80% rebuilt-title value = $16,000 expected resale.");
  });

  it("keeps a half percent readable", () => {
    expect(resaleBasisText({ kind: "clean", cleanValue: 10_000, cleanSetByBuyer: false, rebuiltBps: 8750, resale: 8750 })).toContain(
      "x 87.5% rebuilt-title value = $8,750",
    );
  });

  it("says nothing when there is no market value to base it on", () => {
    const { assembled } = runDemoFixtureOffline("audi-a3", NOW);
    const none = { ...assembled.base, mvClean: { best: 0, expected: 0, worst: 0 } };
    const a = assumptionsFromSettings(DEFAULT_SETTINGS);
    const built = buildCalc(none, a);
    expect(resaleBasis(built, a, null, 0)).toBeNull();
  });

  it("describes an export priced from the destination ads, and one the buyer set by hand", () => {
    const destination = { kind: "destination" as const, adGross: 24_000, vatRemoved: true, resaleSetByBuyer: false, rebuiltBps: 10_000, resale: 19_835 };
    expect(resaleBasisText(destination)).toBe(
      "Resale basis: clean-title ad price in the destination market $24,000 (VAT taken out) x 100% rebuilt-title value = $19,835 expected resale.",
    );
    expect(resaleBasisText({ ...destination, vatRemoved: false })).not.toContain("VAT");
    expect(resaleBasisText({ ...destination, resaleSetByBuyer: true, resale: 21_000 })).toMatch(/the destination-market resale you set, \$21,000/);
    expect(resaleBasisText({ ...destination, adGross: null })).toBe(
      "Resale basis: priced for the destination market, $19,835 expected resale (rebuilt-title value 100%).",
    );
  });
});
