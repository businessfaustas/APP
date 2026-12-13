/**
 * Starting figures for exporting to a country that has no shared export profile (isomorphic, no I/O). The setup uses them to
 * make an estimated profile for one buyer: the duty and VAT are filled in where we are sure of them (EU member states and the
 * UK) and left for the buyer to type everywhere else. The shipping and port figures are one rough template, like the seeded
 * placeholder profiles, to be checked with a forwarder. Money is whole dollars, percentages are basis points.
 */
import { normalizeCountry } from "./countries";

/** Standard VAT rates (basis points) of the EU member states and the UK, 2026. Poland, Germany and the Baltics are seeded profiles. */
const VAT_BPS: Record<string, number> = {
  AT: 2000,
  BE: 2100,
  BG: 2000,
  HR: 2500,
  CY: 1900,
  CZ: 2100,
  DK: 2500,
  FI: 2550,
  FR: 2000,
  GR: 2400,
  HU: 2700,
  IE: 2300,
  IT: 2200,
  LU: 1700,
  MT: 1800,
  NL: 2100,
  PT: 2300,
  RO: 2100,
  SK: 2300,
  SI: 2200,
  ES: 2100,
  SE: 2500,
  GB: 2000,
  // the seeded export countries, so a profile made for one of them (a database without the seed) is still right
  LT: 2100,
  LV: 2100,
  EE: 2400,
  PL: 2300,
  DE: 1900,
};

/** Customs duty on a passenger car from the USA: the EU's common tariff and the UK's are both 10%. */
const DUTY_BPS = 1000;

/** Countries that use the euro. Everywhere else the profile is kept in dollars: the AI converts local prices, so no exchange rate beyond USD/EUR/PLN is needed. */
const EURO = new Set("AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES".split(" "));

export interface CountryTaxDefaults {
  /** Null when we don't have a figure we trust for this country: the buyer types it. */
  dutyBps: number | null;
  vatBps: number | null;
  currency: "EUR" | "PLN" | "USD";
}

/** What we know about a country's car import taxes, or nothing (nulls) when it isn't an EU member state or the UK. */
export function countryTaxDefaults(code: string): CountryTaxDefaults {
  const country = normalizeCountry(code) ?? "";
  const vatBps = VAT_BPS[country] ?? null;
  return {
    dutyBps: vatBps === null ? null : DUTY_BPS, // the same set of countries: EU member states and the UK
    vatBps,
    currency: country === "PL" ? "PLN" : EURO.has(country) ? "EUR" : "USD",
  };
}

/** The ocean freight (dollars) a new estimated profile starts with, to a European port. The buyer can change it. */
export const DEFAULT_FREIGHT = 1500;
export const FREIGHT_MAX = 20_000;

/** The rest of an estimated profile: the same rough template as the seeded placeholders, apart from the buyer's own figures. */
export function estimatedProfileFields(input: { countryCode: string; countryName: string; dutyBps: number; vatBps: number; oceanFreight: number }) {
  const defaults = countryTaxDefaults(input.countryCode);
  return {
    name: `${input.countryName} (estimated)`,
    countryCode: input.countryCode,
    currency: defaults.currency,
    departurePortZip: "07114",
    inlandToPortCentsPerMile: 100,
    portAndLoading: 350,
    oceanFreight: input.oceanFreight,
    marineInsuranceBps: 150,
    destinationPortFees: 450,
    customsBrokerFee: 250,
    dutyBps: input.dutyBps,
    vatBps: input.vatBps,
    vatRecoverableDefault: false,
    registrationTax: 300,
    complianceConversion: 450,
    deliveryFromPort: 150,
    isPlaceholder: true,
  };
}

/**
 * A percentage the buyer typed ("10", "21,5", " 7.25 ") as basis points, or null when it isn't a plain number from 0 to 100.
 * Parsed from the text, so nothing is multiplied as a float.
 */
export function percentToBps(text: string): number | null {
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const bps = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
  return bps <= 10_000 ? bps : null;
}

/** Basis points as the text the buyer would type ("1000" → "10", "2550" → "25.5"). */
export function bpsToPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = String(bps % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

/** The figures of an estimated profile, as the text in the setup's inputs. */
export interface OtherCountryDraft {
  country: string;
  duty: string;
  vat: string;
  freight: string;
}

/** What to start the inputs with for a country: the usual duty and VAT where we know them, empty where the buyer must type. */
export function draftFor(country: string): OtherCountryDraft {
  const d = countryTaxDefaults(country);
  return {
    country,
    duty: d.dutyBps === null ? "" : bpsToPercent(d.dutyBps),
    vat: d.vatBps === null ? "" : bpsToPercent(d.vatBps),
    freight: String(DEFAULT_FREIGHT),
  };
}
