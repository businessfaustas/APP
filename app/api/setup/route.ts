import { z } from "zod";

import { errorResponse, handleApiError, json, limited, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { countryName, normalizeCountry } from "@/lib/geo/countries";
import { countryTaxDefaults, DEFAULT_FREIGHT, estimatedProfileFields, FREIGHT_MAX } from "@/lib/geo/estimate";
import { deriveSettings, BROKER_FEE_MAX } from "@/lib/setup/derive";

/** A buyer's own estimated profiles: one per country, and no more than this many. */
const MAX_OWN_PROFILES = 10;

const bps = z.number().int().min(0).max(10_000);

const Body = z.object({
  resale: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("US"), homeZip: z.string().regex(/^\d{5}$/, "Enter a 5-digit US ZIP") }),
    // a country that has a shared export profile
    z.object({ kind: z.literal("EXPORT"), country: z.string().min(2).max(2) }),
    // "Don't see your country?": any other country, priced from an estimated profile that is this buyer's alone
    z.object({
      kind: z.literal("CUSTOM"),
      country: z.string().min(2).max(2),
      dutyBps: bps.optional(),
      vatBps: bps.optional(),
      freight: z.number().int().min(0).max(FREIGHT_MAX).optional(),
    }),
  ]),
  hasVatNumber: z.boolean().default(false),
  hasLicence: z.boolean(),
  brokerFee: z.number().int().min(0).max(BROKER_FEE_MAX).optional(),
});

/** The one-time setup: three answers become the buyer's starting settings, and the setup is marked done. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const blocked = await limited(req, "setup", 30, 3600, user.id);
  if (blocked) return blocked;
  try {
    const answers = Body.parse(await req.json());
    const resale = answers.resale;
    let country: string | null = null;
    if (resale.kind !== "US") {
      country = normalizeCountry(resale.country);
      if (country === null || country === "US") return errorResponse("Choose a country.", 400);
    }

    // Shared profiles (managed by admins) come first: a country that has one is always priced from it.
    const shared = await prisma.exportProfile.findMany({ where: { ownerUserId: null }, select: { id: true, countryCode: true } });
    let profiles = shared;
    if (resale.kind === "CUSTOM" && country !== null && !shared.some((p) => p.countryCode === country)) {
      const defaults = countryTaxDefaults(country);
      const dutyBps = resale.dutyBps ?? defaults.dutyBps;
      const vatBps = resale.vatBps ?? defaults.vatBps;
      if (dutyBps === null || vatBps === null) return errorResponse("Enter the import duty and the VAT for that country.", 400);
      const fields = estimatedProfileFields({
        countryCode: country,
        countryName: countryName(country, "en"),
        dutyBps,
        vatBps,
        oceanFreight: resale.freight ?? DEFAULT_FREIGHT,
      });
      const own = await prisma.exportProfile.findFirst({ where: { ownerUserId: user.id, countryCode: country }, select: { id: true } });
      if (!own && (await prisma.exportProfile.count({ where: { ownerUserId: user.id } })) >= MAX_OWN_PROFILES) {
        return errorResponse("You already have too many estimated countries. Pick one of them, or the USA.", 400);
      }
      const saved = own
        ? await prisma.exportProfile.update({ where: { id: own.id }, data: fields, select: { id: true, countryCode: true } })
        : await prisma.exportProfile.create({ data: { ...fields, ownerUserId: user.id }, select: { id: true, countryCode: true } });
      profiles = [...shared, saved];
    }

    const derived = deriveSettings(
      { ...answers, resale: resale.kind === "US" ? resale : { kind: "EXPORT", country: country ?? "" } },
      profiles,
    );
    if ("error" in derived) return errorResponse("That country can't be priced yet. Choose another, or the USA.", 400);
    const settings = await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...derived, onboardedAt: new Date() },
      update: { ...derived, onboardedAt: new Date() },
    });
    return json({ ok: true, settings });
  } catch (err) {
    return handleApiError(err);
  }
}
