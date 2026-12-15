import "server-only";

import { EXPORT_COUNTRIES, normalizeCountry } from "@/lib/geo/countries";
import { prisma } from "@/lib/db/prisma";
import type { SettingsSnapshot } from "@/lib/settings";
import { EXPORT_REBUILT_FACTOR_BPS, US_REBUILT_FACTOR_BPS } from "@/lib/calc/build";

/** The home market: US dealer prices, the car repaired and resold in America. */
export const US_MARKET = "US";

/** What a market choice needs to know about an import profile. */
export interface MarketProfile {
  id: string;
  countryCode: string;
  vatRecoverableDefault: boolean;
  /** null: a shared profile managed by admins; set: an estimate this buyer made in the setup. */
  ownerUserId: string | null;
}

/** The profile priced for a country: the one the buyer already uses if it is that country's, else a shared one, else their own estimate. */
export function profileForCountry(country: string, profiles: readonly MarketProfile[], currentId: string | null): MarketProfile | null {
  const here = profiles.filter((p) => p.countryCode === country);
  return here.find((p) => p.id === currentId) ?? here.find((p) => p.ownerUserId === null) ?? here[0] ?? null;
}

/**
 * The saved settings this one report is priced with when the buyer says where they sell the car: "US" is the American retail
 * market, any other ISO code is an export to that country (its profile gives the duty, VAT and freight). Pure: the caller
 * loads the profiles. Null when the country has no profile, so the caller can send the buyer to the setup.
 */
export function applyMarketCountry(snapshot: SettingsSnapshot, country: string, profiles: readonly MarketProfile[]): SettingsSnapshot | null {
  if (country === US_MARKET) {
    return {
      ...snapshot,
      exitStrategy: "RETAIL_REBUILT",
      exportProfileId: null,
      vatRecoverable: false,
      // a retail buyer's own share stays; one coming from an export starts at the US default
      rebuiltFactorBps: snapshot.exitStrategy === "RETAIL_REBUILT" ? snapshot.rebuiltFactorBps : US_REBUILT_FACTOR_BPS,
    };
  }
  const profile = profileForCountry(country, profiles, snapshot.exportProfileId);
  if (!profile) return null;
  return {
    ...snapshot,
    exitStrategy: "EXPORT",
    exportProfileId: profile.id,
    // the VAT number is the buyer's own: keep their answer when they already export, else the country's usual
    vatRecoverable: snapshot.exitStrategy === "EXPORT" ? snapshot.vatRecoverable : profile.vatRecoverableDefault,
    // 100% to start with; a share the buyer already lowered for their exports stays
    rebuiltFactorBps: snapshot.exitStrategy === "EXPORT" ? snapshot.rebuiltFactorBps : EXPORT_REBUILT_FACTOR_BPS,
  };
}

async function loadProfiles(userId: string): Promise<MarketProfile[]> {
  return prisma.exportProfile.findMany({
    where: { OR: [{ ownerUserId: null }, { ownerUserId: userId }] },
    select: { id: true, countryCode: true, vatRecoverableDefault: true, ownerUserId: true },
  });
}

/** The countries a buyer can price a car for: the USA first, then the five we have data on, then any country they set up themselves. */
export async function marketChoices(userId: string): Promise<string[]> {
  const codes = new Set((await loadProfiles(userId)).map((p) => p.countryCode));
  const known = (EXPORT_COUNTRIES as readonly string[]).filter((c) => codes.has(c));
  const own = [...codes].filter((c) => c !== US_MARKET && !known.includes(c)).sort();
  return [US_MARKET, ...known, ...own];
}

/** The settings snapshot for a report priced for `country`, or null when that country has no import profile yet. */
export async function settingsForMarket(userId: string, snapshot: SettingsSnapshot, country: string): Promise<SettingsSnapshot | null> {
  return applyMarketCountry(snapshot, country, country === US_MARKET ? [] : await loadProfiles(userId));
}

/**
 * The country a new analysis is priced for unless the buyer picks another: where their saved settings resell, else (before the
 * setup is done) the country they gave at sign-up when we can price it, else the USA.
 */
export async function defaultMarket(userId: string, choices: readonly string[]): Promise<string> {
  const row = await prisma.userSettings.findUnique({ where: { userId }, select: { exitStrategy: true, exportProfileId: true, onboardedAt: true } });
  if (row?.exitStrategy === "EXPORT" && row.exportProfileId) {
    const p = await prisma.exportProfile.findUnique({ where: { id: row.exportProfileId }, select: { countryCode: true } });
    if (p && choices.includes(p.countryCode)) return p.countryCode;
  }
  if (row?.onboardedAt == null) {
    const account = await prisma.user.findUnique({ where: { id: userId }, select: { country: true } });
    const code = normalizeCountry(account?.country);
    if (code && choices.includes(code)) return code;
  }
  return US_MARKET;
}
