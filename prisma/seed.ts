/**
 * Seeds reference data (placeholder fee schedules, labor + parts references, export
 * profiles) and the demo user. Idempotent: safe to run repeatedly.
 */
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../lib/generated/prisma/client";
import { sameFeeTables } from "../lib/calc/feeTables";
import { placeholderFeeSchedule } from "../lib/calc/placeholderFees";
import { referenceFees } from "../lib/calc/referenceFees";
import type { FeeSchedule } from "../lib/calc/types";
import { VEHICLE_CLASSES, PART_SOURCES } from "../lib/domain/schemas";
import { LABOR_REFERENCE, placeholderPrice } from "../lib/estimate/referenceData";
import { trialHashes } from "../lib/auth/trialHash";
import { DEMO_USER } from "../lib/config/demo";
import { databaseUrl, demoModeEnabled, nodePgConfig } from "../lib/config/deployment";

const connectionString = databaseUrl() ?? "postgresql://postgres:postgres@localhost:5432/auctionpulse";
const prisma = new PrismaClient({ adapter: new PrismaPg(nodePgConfig(connectionString)) });

/**
 * The published fee tables we have figures for. Only outside demo mode, so the demo account, CI and the tests keep
 * the placeholder schedule that the Audi A3 reference case is built on.
 */
function realFees(source: string, buyerType: string) {
  return demoModeEnabled() ? null : referenceFees(source, buyerType);
}

async function seedFeeSchedules() {
  for (const source of ["COPART", "IAAI"] as const) {
    for (const buyerType of ["LICENSED_DEALER", "PUBLIC_VIA_BROKER"] as const) {
      const s = placeholderFeeSchedule(source, buyerType);
      const real = realFees(source, buyerType);
      const existing = await prisma.feeSchedule.findFirst({ where: { source, buyerType } });
      if (existing) {
        // Replace a schedule that still holds exactly the seeded placeholder; never one an admin has edited.
        const untouched = existing.isPlaceholder && sameFeeTables(existing as unknown as FeeSchedule, s);
        if (real && untouched) {
          await prisma.feeSchedule.update({
            where: { id: existing.id },
            data: {
              name: real.name,
              buyerFeeTiers: real.buyerFeeTiers as object[],
              onlineBidFeeTiers: real.onlineBidFeeTiers as object[],
              fixedFees: real.fixedFees,
              sourceUrl: real.sourceUrl,
              verifiedAt: real.verifiedAt ? new Date(real.verifiedAt) : null,
              // Still flagged: an admin checks the table against the auction's own page, sets the Verified
              // date and switches "Placeholder" off.
              isPlaceholder: true,
            },
          });
        }
        continue; // never overwrite an admin-edited schedule
      }
      await prisma.feeSchedule.create({
        data: {
          source,
          buyerType,
          name: real?.name ?? s.name,
          buyerFeeTiers: (real?.buyerFeeTiers ?? s.buyerFeeTiers) as object[],
          onlineBidFeeTiers: (real?.onlineBidFeeTiers ?? s.onlineBidFeeTiers) as object[],
          fixedFees: real?.fixedFees ?? s.fixedFees,
          sourceUrl: real?.sourceUrl ?? null,
          verifiedAt: real?.verifiedAt ? new Date(real.verifiedAt) : null,
          isPlaceholder: true,
          active: true,
        },
      });
    }
  }
}

async function seedReferences() {
  for (const ref of LABOR_REFERENCE) {
    await prisma.laborReference.upsert({
      where: { partKey: ref.partKey },
      update: {},
      create: {
        partKey: ref.partKey,
        displayName: ref.displayName,
        zone: ref.zone,
        category: ref.category,
        bodyHoursLow: ref.body[0],
        bodyHoursHigh: ref.body[1],
        paintHoursLow: ref.paint[0],
        paintHoursHigh: ref.paint[1],
        mechHoursLow: ref.mech[0],
        mechHoursHigh: ref.mech[1],
      },
    });
    const rows = [];
    for (const vehicleClass of VEHICLE_CLASSES) {
      for (const source of PART_SOURCES) {
        const price = placeholderPrice(ref, vehicleClass, source);
        if (!price) continue;
        rows.push({ partKey: ref.partKey, vehicleClass, source, priceLow: price.low, priceHigh: price.high, isPlaceholder: true });
      }
    }
    await prisma.partPriceReference.createMany({ data: rows, skipDuplicates: true });
  }
}

async function seedExportProfiles() {
  const profiles = [
    {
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
      registrationTax: 300,
      complianceConversion: 450,
      deliveryFromPort: 150,
    },
    {
      name: "Germany via Bremerhaven (container)",
      countryCode: "DE",
      currency: "EUR",
      departurePortZip: "07114",
      inlandToPortCentsPerMile: 100,
      portAndLoading: 350,
      oceanFreight: 1300,
      marineInsuranceBps: 150,
      destinationPortFees: 500,
      customsBrokerFee: 300,
      dutyBps: 1000,
      vatBps: 1900,
      registrationTax: 200,
      complianceConversion: 600,
      deliveryFromPort: 200,
    },
    // Placeholders like the two above: the freight, port and registration figures are rough starting points to check with
    // a forwarder, and each country's own car taxes (e.g. Poland's excise, Latvia's and Estonia's registration fees) are not
    // modelled beyond the flat "registrationTax". VAT rates are the standard ones: LV 21%, EE 24% (since July 2025), PL 23%.
    {
      name: "Latvia via Riga (container)",
      countryCode: "LV",
      currency: "EUR",
      departurePortZip: "07114",
      inlandToPortCentsPerMile: 100,
      portAndLoading: 350,
      oceanFreight: 1500,
      marineInsuranceBps: 150,
      destinationPortFees: 450,
      customsBrokerFee: 250,
      dutyBps: 1000,
      vatBps: 2100,
      registrationTax: 250,
      complianceConversion: 450,
      deliveryFromPort: 150,
    },
    {
      name: "Estonia via Tallinn (container)",
      countryCode: "EE",
      currency: "EUR",
      departurePortZip: "07114",
      inlandToPortCentsPerMile: 100,
      portAndLoading: 350,
      oceanFreight: 1550,
      marineInsuranceBps: 150,
      destinationPortFees: 450,
      customsBrokerFee: 250,
      dutyBps: 1000,
      vatBps: 2400,
      registrationTax: 250,
      complianceConversion: 450,
      deliveryFromPort: 150,
    },
    {
      name: "Poland via Gdańsk (container)",
      countryCode: "PL",
      currency: "PLN",
      departurePortZip: "07114",
      inlandToPortCentsPerMile: 100,
      portAndLoading: 350,
      oceanFreight: 1400,
      marineInsuranceBps: 150,
      destinationPortFees: 450,
      customsBrokerFee: 250,
      dutyBps: 1000,
      vatBps: 2300,
      registrationTax: 300,
      complianceConversion: 450,
      deliveryFromPort: 200,
    },
  ];
  for (const p of profiles) {
    const existing = await prisma.exportProfile.findFirst({ where: { name: p.name } });
    if (!existing) await prisma.exportProfile.create({ data: { ...p, isPlaceholder: true } });
  }
}

async function seedDemoUser() {
  await prisma.user.upsert({
    where: { id: DEMO_USER.id },
    update: {},
    create: {
      id: DEMO_USER.id,
      email: DEMO_USER.email,
      name: DEMO_USER.name,
      role: "ADMIN",
      plan: "PRO",
      creditsRemaining: 500,
      settings: { create: { onboardedAt: new Date() } }, // the shared demo account is never sent through the setup
      ledger: { create: { delta: 500, reason: "SIGNUP" } },
    },
  });
  await prisma.userSettings.updateMany({ where: { userId: DEMO_USER.id, onboardedAt: null }, data: { onboardedAt: new Date() } });
}

/**
 * Accounts made before the free-trial guard existed have no claim for their phone number or email yet, so someone could sign up
 * again with them. Records the claims now (the first account to hold a number keeps it). Idempotent. Never changes an account.
 */
async function backfillTrialClaims() {
  const users = await prisma.user.findMany({ where: { id: { not: DEMO_USER.id }, trialStatus: "GRANTED" }, select: { id: true, email: true, phone: true } });
  let made = 0;
  for (const u of users) {
    const h = trialHashes(u.email, u.phone);
    const rows = [...(h.phone ? [{ kind: "PHONE" as const, hash: h.phone }] : []), ...(h.email ? [{ kind: "EMAIL" as const, hash: h.email }] : [])];
    if (rows.length) made += (await prisma.trialClaim.createMany({ data: rows.map((r) => ({ ...r, userId: u.id })), skipDuplicates: true })).count;
  }
  return made;
}

async function main() {
  await seedFeeSchedules();
  await seedReferences();
  await seedExportProfiles();
  await seedDemoUser();
  const claimed = await backfillTrialClaims();
  const counts = {
    feeSchedules: await prisma.feeSchedule.count(),
    laborReferences: await prisma.laborReference.count(),
    partPrices: await prisma.partPriceReference.count(),
    exportProfiles: await prisma.exportProfile.count(),
    users: await prisma.user.count(),
    newTrialClaims: claimed,
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
