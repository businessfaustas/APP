import { describe, expect, it } from "vitest";

import { bpsToPercent, countryTaxDefaults, draftFor, estimatedProfileFields, percentToBps } from "../estimate";

describe("estimated export profiles", () => {
  it("knows the duty and VAT of EU member states and the UK, and nothing about other countries", () => {
    expect(countryTaxDefaults("ES")).toEqual({ dutyBps: 1000, vatBps: 2100, currency: "EUR" });
    expect(countryTaxDefaults("se")).toEqual({ dutyBps: 1000, vatBps: 2500, currency: "USD" });
    expect(countryTaxDefaults("GB")).toMatchObject({ dutyBps: 1000, vatBps: 2000, currency: "USD" });
    expect(countryTaxDefaults("PL")).toMatchObject({ vatBps: 2300, currency: "PLN" });
    // a figure we are not sure of is left for the buyer, never guessed
    expect(countryTaxDefaults("UA")).toEqual({ dutyBps: null, vatBps: null, currency: "USD" });
    expect(countryTaxDefaults("ZZ")).toEqual({ dutyBps: null, vatBps: null, currency: "USD" });
  });

  it("reads a typed percentage as basis points without float maths", () => {
    expect(percentToBps("10")).toBe(1000);
    expect(percentToBps(" 21,5 ")).toBe(2150);
    expect(percentToBps("7.25")).toBe(725);
    expect(percentToBps("0")).toBe(0);
    expect(percentToBps("100")).toBe(10_000);
    for (const bad of ["", "abc", "-5", "100.5", "101", "10%", "1.234", "1e2"]) expect(percentToBps(bad)).toBeNull();
  });

  it("writes basis points back as the text a buyer would type", () => {
    expect(bpsToPercent(1000)).toBe("10");
    expect(bpsToPercent(2550)).toBe("25.5");
    expect(bpsToPercent(725)).toBe("7.25");
    expect(bpsToPercent(0)).toBe("0");
    for (const bps of [0, 5, 725, 1000, 2150, 10_000]) expect(percentToBps(bpsToPercent(bps))).toBe(bps);
  });

  it("builds a placeholder profile around the buyer's own duty, VAT and freight", () => {
    const p = estimatedProfileFields({ countryCode: "ES", countryName: "Spain", dutyBps: 1000, vatBps: 2100, oceanFreight: 1700 });
    expect(p).toMatchObject({
      name: "Spain (estimated)",
      countryCode: "ES",
      currency: "EUR",
      dutyBps: 1000,
      vatBps: 2100,
      oceanFreight: 1700,
      isPlaceholder: true,
      vatRecoverableDefault: false,
    });
    for (const key of ["portAndLoading", "destinationPortFees", "customsBrokerFee", "registrationTax", "complianceConversion", "deliveryFromPort"] as const)
      expect(Number.isInteger(p[key])).toBe(true);
  });

  it("starts the inputs with what is known for the country", () => {
    expect(draftFor("ES")).toEqual({ country: "ES", duty: "10", vat: "21", freight: "1500" });
    expect(draftFor("UA")).toEqual({ country: "UA", duty: "", vat: "", freight: "1500" });
  });
});
