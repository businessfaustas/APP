import "server-only";

import { createHash } from "node:crypto";

import { llmEstimatePartPrices } from "@/lib/ai/prompts/estimates";
import { valueDestinationMarket } from "@/lib/providers/market/destination";
import { vehicleDetails } from "@/lib/providers/market/details";
import { marketPartPrices } from "@/lib/providers/parts";
import { writeNarrative } from "@/lib/ai/prompts/narrative";
import { asLocale, languageCacheSuffix } from "@/lib/ai/language";
import { runVisionAudit, VISION_PROMPT_VERSION } from "@/lib/ai/prompts/vision";
import { analysisAiCost } from "@/lib/ai/usage";
import { modelId } from "@/lib/ai/client";
import { refundAnalysis } from "@/lib/billing/credits";
import { assumptionsFromSettings, runAnalysisCalc } from "@/lib/calc/build";
import { env, features } from "@/lib/config/env";
import { prisma } from "@/lib/db/prisma";
import { findDemoFixture, findDemoFixtureByVin } from "@/lib/demo/fixtures";
import type {
  DamageAssessment,
  DataSources,
  DestinationMarket,
  HistoryReport,
  LogisticsInfo,
  MarketValuation,
  NormalizedListing,
  PartSource,
  RepairEstimate,
  VehicleInfo,
} from "@/lib/domain/schemas";
import { NormalizedListingSchema } from "@/lib/domain/schemas";
import { normalizeTitle } from "@/lib/domain/titles";
import { heuristicDamage } from "@/lib/estimate/heuristicDamage";
import { buildRepairEstimate, type LaborRange, type PriceLookup } from "@/lib/estimate/repairEstimator";
import { templateNarrative } from "@/lib/flags/narrative";
import type { Prisma } from "@/lib/generated/prisma/client";
import { log } from "@/lib/observability/log";
import { estimateDistance } from "@/lib/providers/geo/distance";
import { vinAuditHistory } from "@/lib/providers/history/vinaudit";
import { fetchListing } from "@/lib/providers/listing";
import { valueMarket } from "@/lib/providers/market";
import { NeedsInputError } from "@/lib/providers/types";
import { buildVehicleInfo, nhtsaComplaints, nhtsaDecode, nhtsaRecalls, type DecodedVin } from "@/lib/providers/vin/nhtsa";
import { loadExportProfile, loadFeeSchedules, type SettingsSnapshot } from "@/lib/settings";
import { loadPhotosForVision, storeListingPhotos } from "@/lib/storage/photos";
import { llmClassifyTitle } from "@/lib/ai/prompts/extractListing";

import { assemble } from "./assemble";
import { runClock } from "./clock";
import { cached, cacheGet, cacheSet, TTL } from "./cache";
import { usableOdometer } from "./odometer";
import { InputPayloadSchema } from "./types";

export interface StepRunner {
  run<T>(name: string, fn: () => Promise<T>): Promise<T>;
}

export const inlineRunner: StepRunner = { run: (_name, fn) => fn() };

const json = (v: unknown) => v as Prisma.InputJsonValue;

/** The run was failed from outside (it had stopped moving, and its credit was returned): nothing may continue it. */
class RunStoppedError extends Error {
  constructor() {
    super("The analysis was stopped.");
  }
}

async function progress(id: string, step: string, pct: number): Promise<void> {
  const res = await prisma.analysis.updateMany({
    where: { id, status: { in: ["QUEUED", "RUNNING"] } },
    data: { status: "RUNNING", currentStep: step, progress: pct },
  });
  if (res.count === 0) throw new RunStoppedError();
}

function vehicleLabel(l: NormalizedListing): string {
  return [l.year, l.make, l.model, l.trim].filter(Boolean).join(" ") || "Vehicle";
}

/**
 * The analysis workflow. Every step's output is JSON so it works both in-process and as
 * memoized Inngest steps. Optional steps degrade to fallbacks instead of failing.
 */
/**
 * Market values are cached for a day per car, except the "nothing available", "auction's own
 * guess" and "AI estimate from memory" answers: those come from a missing key or a switched-off web
 * search, so they must not outlive turning it on.
 */
async function cachedMarket(key: string, fn: () => Promise<MarketValuation>): Promise<MarketValuation> {
  const weak = (m: MarketValuation) => m.provider === "NONE" || m.provider.startsWith("Auction ACV") || m.provider.startsWith("AI estimate");
  const hit = await cacheGet<MarketValuation>(key);
  if (hit && !weak(hit)) return hit;
  const fresh = await fn();
  if (!weak(fresh)) await cacheSet(key, fresh, TTL.hours(24));
  return fresh;
}

export async function runAnalysis(analysisId: string, runner: StepRunner, now: Date = new Date()): Promise<void> {
  // Timed inside the step, because the workflow runner replays finished steps instantly: this is how long the work itself took,
  // so a slow analysis can be traced to the step that caused it.
  const step: StepRunner = {
    run: (name, fn) =>
      runner.run(name, async () => {
        const started = Date.now();
        try {
          return await fn();
        } finally {
          log.info("analysis.step", { analysisId, step: name, ms: Date.now() - started });
        }
      }),
  };
  const clock = runClock();
  const a = await prisma.analysis.findUnique({ where: { id: analysisId } });
  if (!a || a.status === "COMPLETED" || a.status === "FAILED") return;

  try {
    const payload = InputPayloadSchema.parse(a.inputPayload);
    const snapshot = a.settingsSnapshot as unknown as SettingsSnapshot;
    // demo mode: a sample lot's link, or the VIN of one of the sample cars, runs the offline fixture
    const demoFixture = features.demoMode()
      ? (findDemoFixture(payload.parsed.source, payload.parsed.lotNumber) ??
        (payload.parsed.type === "VIN" && payload.parsed.vin ? findDemoFixtureByVin(payload.parsed.vin) : null))
      : null;
    const locale = asLocale(a.locale); // the AI writes its free text in the language the report was requested in
    const sources: DataSources = {};

    // ── 1. Listing ──────────────────────────────────────────────────────────
    const fetched = await step.run("fetch-listing", async () => {
      await progress(analysisId, "fetch-listing", 10);
      // reuse a fresh cached listing for the same lot
      if (payload.parsed.lotNumber && payload.parsed.source && !payload.text && !payload.manual && !payload.extension && payload.photos.length === 0) {
        const existing = await prisma.listing.findUnique({
          where: { source_lotNumber: { source: payload.parsed.source, lotNumber: payload.parsed.lotNumber } },
        });
        const fresh = existing && now.getTime() - existing.fetchedAt.getTime() < TTL.hours(6);
        const parsedRaw = existing ? NormalizedListingSchema.safeParse(existing.rawData) : null;
        // Listings can hold details a user typed in or captured with the extension, so only
        // the built-in samples are shared; anything else is reused for the same user only.
        const reusable =
          existing &&
          (existing.extractionMethod === "FIXTURE" ||
            Boolean(await prisma.analysis.findFirst({ where: { userId: a.userId, listingId: existing.id, id: { not: analysisId } }, select: { id: true } })));
        if (fresh && reusable && parsedRaw?.success && (!demoFixture || existing.extractionMethod === "FIXTURE")) {
          return {
            ok: true as const,
            listingId: existing.id,
            listing: parsedRaw.data,
            provider: "Cached listing",
            isDemo: existing.extractionMethod === "FIXTURE",
          };
        }
      }
      try {
        const res = await fetchListing(
          {
            type: payload.parsed.type,
            url: payload.parsed.url,
            source: payload.parsed.source,
            lotNumber: payload.parsed.lotNumber,
            vin: payload.parsed.vin,
            text: payload.text,
            manual: payload.manual,
            extension: payload.extension,
            uploadedPhotoUrls: payload.photos,
            analysisId,
          },
          now,
        );
        let listing = res.data;
        if (listing.titleRaw && listing.titleCategory === "UNKNOWN" && features.ai() && !normalizeTitle(listing.titleRaw)) {
          try {
            listing = { ...listing, titleCategory: await llmClassifyTitle(listing.titleRaw, analysisId) };
          } catch (err) {
            console.error("Title classification failed", err);
          }
        }
        if (listing.vin) {
          await prisma.vehicle.upsert({
            where: { vin: listing.vin },
            create: { vin: listing.vin, year: listing.year, make: listing.make, model: listing.model, trim: listing.trim },
            update: {},
          });
        }
        const data = {
          source: listing.source,
          sourceUrl: listing.sourceUrl,
          lotNumber: listing.lotNumber,
          vin: listing.vin,
          year: listing.year,
          make: listing.make,
          model: listing.model,
          trim: listing.trim,
          odometer: listing.odometer,
          odometerUnit: listing.odometerUnit,
          odometerBrand: listing.odometerBrand,
          titleCategory: listing.titleCategory,
          titleRaw: listing.titleRaw,
          titleState: listing.titleState,
          primaryDamage: listing.primaryDamage,
          secondaryDamage: listing.secondaryDamage,
          runCondition: listing.runCondition,
          hasKeys: listing.hasKeys,
          saleDate: listing.saleDate ? new Date(listing.saleDate) : null,
          saleStatus: listing.saleStatus,
          currentBid: listing.currentBid,
          buyNowPrice: listing.buyNowPrice,
          listedRetailValue: listing.listedRetailValue,
          yardName: listing.location.yardName,
          yardCity: listing.location.city,
          yardState: listing.location.state,
          yardZip: listing.location.zip,
          sellerType: listing.sellerType,
          extractionMethod: listing.extractionMethod,
          rawData: json(listing),
          fetchedAt: now,
        };
        const row =
          listing.lotNumber && listing.source !== "MANUAL"
            ? await prisma.listing.upsert({
                where: { source_lotNumber: { source: listing.source, lotNumber: listing.lotNumber } },
                create: data,
                update: data,
              })
            : await prisma.listing.create({ data });
        return { ok: true as const, listingId: row.id, listing, provider: res.provider, isDemo: res.isDemo };
      } catch (err) {
        if (err instanceof NeedsInputError) return { ok: false as const, message: err.message, prefill: err.prefill, diagnostic: err.diagnostic };
        throw err;
      }
    });

    if (!fetched.ok) {
      await prisma.analysis.update({
        where: { id: analysisId },
        data: {
          status: "RUNNING",
          currentStep: "NEEDS_INPUT",
          progress: 10,
          error: fetched.message,
          // Keep what the link told us so the form can prefill it.
          // And, for the owner only, what each read of the page answered.
          ...(fetched.prefill || fetched.diagnostic
            ? {
                inputPayload: json({
                  ...payload,
                  hints: fetched.prefill ? { ...fetched.prefill, ...(payload.hints ?? {}) } : payload.hints,
                  readDiagnostic: fetched.diagnostic ?? payload.readDiagnostic ?? null,
                }),
              }
            : {}),
        },
      });
      return;
    }
    const { listingId, listing } = fetched;
    sources.listing = { provider: fetched.provider, isDemo: fetched.isDemo, ok: true, note: null };
    await prisma.analysis.update({ where: { id: analysisId }, data: { listingId, listingSnapshot: json(listing), error: null } });

    // ── 2. Photos + vehicle data (parallel) ─────────────────────────────────
    const [photoResult, vehicleResult] = await Promise.all([
      step.run("store-photos", async () => {
        await progress(analysisId, "store-photos", 20);
        try {
          return { ok: true, ...(await storeListingPhotos(listingId, listing.photoUrls, env().AI_MAX_PHOTOS)) };
        } catch (err) {
          console.error("Photo storage failed", err);
          return { ok: false, stored: 0, failed: listing.photoUrls.length };
        }
      }),
      step.run("decode-and-check", async () =>
        decodeAndCheck(listing, demoFixture ? { vehicle: demoFixture.vehicle, history: demoFixture.history } : null, now),
      ),
    ]);
    sources.photos = {
      provider: "Photo store",
      isDemo: Boolean(demoFixture),
      ok: photoResult.ok,
      note: `${photoResult.stored} stored${photoResult.failed ? `, ${photoResult.failed} failed` : ""}`,
    };
    sources.vehicle = vehicleResult.vehicleSource;
    sources.history = vehicleResult.historySource;
    const vehicle: VehicleInfo = vehicleResult.vehicle;
    const history: HistoryReport | null = vehicleResult.history;
    await prisma.analysis.update({ where: { id: analysisId }, data: { vehicleInfo: json(vehicle), history: json(history), progress: 30 } });

    // ── 3. Vision audit + market + logistics ───────────────────────────
    const exportProfile = snapshot.exitStrategy === "EXPORT" ? await loadExportProfile(snapshot.exportProfileId) : null;
    // The market value depends on the mileage. When the listing gives none, the odometer the AI reads off the photos is
    // used, so the market step then waits for the photo audit; otherwise both run side by side.
    const runVision = () =>
      step.run("vision-audit", async () => {
        await progress(analysisId, "vision-audit", 40);
        if (demoFixture) return { damage: demoFixture.damage, fromPhotos: true, provider: "Demo fixture", isDemo: true, note: null as string | null };
        if (!features.ai()) {
          return {
            damage: heuristicDamage(listing, "AI isn't configured, so the photos weren't analyzed."),
            fromPhotos: false,
            provider: "Damage description",
            isDemo: false,
            note: "No AI key",
          };
        }
        const photos = await loadPhotosForVision(listingId, env().AI_MAX_PHOTOS);
        if (photos.length === 0) {
          return {
            damage: heuristicDamage(listing, "No photos were available."),
            fromPhotos: false,
            provider: "Damage description",
            isDemo: false,
            note: "No photos",
          };
        }
        try {
          const key = `vision:v${VISION_PROMPT_VERSION}:${modelId("vision")}:${createHash("sha256")
            .update(photos.map((p) => p.sha256).join(","))
            .digest("hex")}${languageCacheSuffix(locale)}`;
          const damage = await cached(key, TTL.days(30), () =>
            runVisionAudit({ listing, photos, analysisId, locale, budgetMs: clock.allow(230_000, 110_000, 60_000) }),
          );
          return { damage, fromPhotos: true, provider: `AI vision (${modelId("vision")})`, isDemo: false, note: `${photos.length} photos` };
        } catch (err) {
          console.error("Vision audit failed", err);
          return {
            damage: heuristicDamage(listing, "The photo analysis failed."),
            fromPhotos: false,
            provider: "Damage description",
            isDemo: false,
            note: "Vision failed",
          };
        }
      });
    const runMarket = (photoOdometer: number | null) =>
      step.run("market-valuation", async () => {
        await progress(analysisId, "market-valuation", 45);
        const mileage = listing.odometer || photoOdometer || null; // a listing odometer of 0 means "not given"
        const market: MarketValuation = demoFixture
          ? demoFixture.market
          : await cachedMarket(
              `market:v2:${[listing.make, listing.model, listing.year, listing.trim, snapshot.homeZip, Math.round((mileage ?? 0) / 5000), snapshot.listToSaleBps].join(":")}${languageCacheSuffix(locale)}`,
              () =>
                valueMarket({
                  vin: listing.vin,
                  year: listing.year,
                  make: listing.make,
                  model: listing.model,
                  trim: listing.trim,
                  mileage,
                  zip: snapshot.homeZip,
                  listToSaleBps: snapshot.listToSaleBps ?? 9600,
                  listedRetailValue: listing.listedRetailValue,
                  details: vehicleDetails(
                    !listing.odometer && mileage ? { ...listing, odometer: mileage, odometerUnit: "mi", odometerBrand: "ACTUAL" } : listing,
                    vehicle,
                  ),
                  analysisId,
                  locale,
                }),
            );
        const dist = demoFixture
          ? { miles: demoFixture.distanceMiles, method: "FIXTURE" as const }
          : estimateDistance({ zip: listing.location.zip, city: listing.location.city, state: listing.location.state }, snapshot.homeZip);
        const milesToPort = exportProfile
          ? estimateDistance({ zip: listing.location.zip, city: listing.location.city, state: listing.location.state }, exportProfile.departurePortZip).miles
          : null;
        const logistics: LogisticsInfo = {
          distanceMiles: dist.miles,
          method: dist.method,
          yardZip: listing.location.zip,
          userZip: snapshot.homeZip,
          milesToPort,
        };
        return { market, logistics };
      });
    let visionResult: Awaited<ReturnType<typeof runVision>>;
    let marketResult: Awaited<ReturnType<typeof runMarket>>;
    if (!demoFixture && !listing.odometer && features.ai()) {
      visionResult = await runVision();
      marketResult = await runMarket(usableOdometer(visionResult.damage.odometer_reading_visible));
    } else {
      [visionResult, marketResult] = await Promise.all([runVision(), runMarket(null)]);
    }
    const damage: DamageAssessment = visionResult.damage;
    sources.vision = { provider: visionResult.provider, isDemo: visionResult.isDemo, ok: visionResult.fromPhotos, note: visionResult.note };
    sources.market = { provider: marketResult.market.provider, isDemo: marketResult.market.isDemo, ok: marketResult.market.provider !== "NONE", note: null };
    sources.logistics = { provider: marketResult.logistics.method, isDemo: Boolean(demoFixture), ok: marketResult.logistics.method !== "DEFAULT", note: null };
    await prisma.analysis.update({
      where: { id: analysisId },
      data: {
        damage: json(damage),
        damageFromPhotos: visionResult.fromPhotos,
        market: json(marketResult.market),
        logistics: json(marketResult.logistics),
        progress: 60,
      },
    });

    // ── 3b. What the car sells for undamaged in the export destination (EXPORT strategy only) ─────
    // Started now and awaited after the repair estimate, so an export report costs no extra waiting.
    const destinationStarted = step.run("destination-market", async (): Promise<DestinationMarket | null> => {
      if (demoFixture || !exportProfile || !features.ai()) return null;
      const mileage = listing.odometer || usableOdometer(damage.odometer_reading_visible) || null;
      const key = `destination:v2:${exportProfile.countryCode}:${[listing.make, listing.model, listing.year, listing.trim, Math.round((mileage ?? 0) / 5000), snapshot.listToSaleBps ?? 9600].join(":")}${languageCacheSuffix(locale)}`;
      // Only a result backed by real listings is kept: an estimate from memory must not outlive switching web search on.
      const hit = await cacheGet<DestinationMarket>(key);
      // The prices are shared by country; the VAT rate is this buyer's profile (buyers can have their own estimate for a country).
      if (hit?.grounded) return { ...hit, vatBps: exportProfile.vatBps };
      const fresh = await valueDestinationMarket({
        profile: exportProfile,
        vehicle: vehicleLabel(listing),
        details: vehicleDetails(
          !listing.odometer && mileage ? { ...listing, odometer: mileage, odometerUnit: "mi", odometerBrand: "ACTUAL" } : listing,
          vehicle,
        ),
        mileageMiles: mileage,
        listToSaleBps: snapshot.listToSaleBps ?? 9600,
        analysisId,
        locale,
      });
      if (fresh?.grounded) await cacheSet(key, fresh, TTL.hours(24));
      return fresh;
    });

    // ── 4. Repair estimate ──────────────────────────────────────────────────
    const repair: RepairEstimate = await step.run("repair-estimate", async () => {
      await progress(analysisId, "repair-estimate", 65);
      if (demoFixture) return demoFixture.repair;
      const lookup = await dbPriceLookup(vehicle.vehicleClass);
      return buildRepairEstimate({
        damage,
        vehicle,
        listing,
        lookup,
        marketPrices: features.partsMarket()
          ? (parts) =>
              marketPartPrices({
                vehicle: { year: listing.year, make: listing.make, model: listing.model },
                parts,
                // the Baltic parts shops are read when the car is repaired there
                countryCode: exportProfile?.countryCode ?? null,
                analysisId,
                budgetMs: clock.allow(75_000, 60_000),
              })
          : null,
        aiPrices: features.ai()
          ? (parts) => llmEstimatePartPrices({ vehicle: vehicleLabel(listing), parts, analysisId, budgetMs: clock.allow(100_000, 30_000, 15_000) })
          : null,
      });
    });
    sources.repair = {
      provider: demoFixture
        ? "Demo fixture"
        : repair.lineItems.some((l) => l.priceOrigin === "MARKET")
          ? "Estimator (market part prices + reference table + rules)"
          : "Estimator (reference prices + rules)",
      isDemo: Boolean(demoFixture),
      ok: true,
      note: null,
    };

    const destinationMarket = await destinationStarted;

    // ── 5. Flags + calculation ──────────────────────────────────────────────
    const calcOut = await step.run("calculate", async () => {
      await progress(analysisId, "calculate", 85);
      const feeSchedules = await loadFeeSchedules(listing.source);
      const assembled = assemble({
        listing,
        vehicle,
        history,
        damage,
        damageFromPhotos: visionResult.fromPhotos,
        repair,
        market: marketResult.market,
        logistics: marketResult.logistics,
        feeSchedules,
        buyerType: snapshot.buyerType,
        exportProfile,
        destinationResale: null,
        destinationClean: destinationMarket ? { gross: destinationMarket.grossClean, vatBps: destinationMarket.vatBps } : null,
        now,
      });
      const calc = runAnalysisCalc(assembled.base, assumptionsFromSettings(snapshot));
      await prisma.analysis.update({
        where: { id: analysisId },
        data: {
          repairEstimate: json(repair),
          destinationMarket: destinationMarket ? json(destinationMarket) : undefined,
          calcInput: json(assembled.base),
          calc: json(calc),
          flags: json(assembled.flags),
          checklist: json(assembled.checklist),
          verdict: calc.verdict,
          maxBid: calc.maxBid,
          comfortBid: calc.comfortBid,
          breakEvenBid: calc.breakEvenBid,
          expectedProfit: calc.scenarios.expected.profitAtMaxBid,
          dealScore: calc.dealScore,
          progress: 90,
        },
      });
      return { calc, flags: assembled.flags, checklist: assembled.checklist };
    });

    // ── 6. Narrative ────────────────────────────────────────────────────────
    const narrative = await step.run("narrate", async () => {
      await progress(analysisId, "narrate", 95);
      const args = { calc: calcOut.calc, currentBid: listing.currentBid, flags: calcOut.flags, checklist: calcOut.checklist };
      // too little time left for the model to answer: the template text is always there
      if (demoFixture || !features.ai() || clock.left() < 30_000) return { text: templateNarrative(args), source: "TEMPLATE" as const };
      return writeNarrative({ ...args, vehicle: vehicleLabel(listing), analysisId, locale, timeoutMs: clock.allow(60_000, 10_000, 10_000) });
    });
    sources.narrative = { provider: narrative.source === "AI" ? "AI summary" : "Template", isDemo: Boolean(demoFixture), ok: true, note: null };

    // ── 7. Finalize ─────────────────────────────────────────────────────────
    await step.run("finalize", async () => {
      const cost = await analysisAiCost(analysisId);
      const done = await prisma.analysis.updateMany({
        where: { id: analysisId, status: { in: ["QUEUED", "RUNNING"] } }, // not one that was failed (and refunded) meanwhile
        data: {
          narrative: narrative.text,
          dataSources: json(sources),
          status: "COMPLETED",
          currentStep: "done",
          progress: 100,
          completedAt: new Date(),
          aiCostUsd: cost,
          aiModel: visionResult.fromPhotos && !demoFixture ? modelId("vision") : null,
        },
      });
      if (done.count === 0) throw new RunStoppedError();
      return true;
    });
  } catch (err) {
    if (err instanceof RunStoppedError) return; // it was failed from outside; it is not ours to fail again or to refund twice
    console.error(`Analysis ${analysisId} failed`, err);
    await prisma.analysis.update({
      where: { id: analysisId },
      data: { status: "FAILED", error: err instanceof Error ? err.message.slice(0, 500) : "Unknown error", currentStep: "failed" },
    });
    await refundAnalysis(analysisId);
  }
}

async function decodeAndCheck(
  listing: NormalizedListing,
  demo: { vehicle: VehicleInfo; history: HistoryReport } | null,
  now: Date,
): Promise<{
  vehicle: VehicleInfo;
  history: HistoryReport | null;
  vehicleSource: DataSources[string];
  historySource: DataSources[string];
}> {
  if (demo) {
    return {
      vehicle: demo.vehicle,
      history: demo.history,
      vehicleSource: { provider: "Demo fixture", isDemo: true, ok: true, note: null },
      historySource: { provider: "Demo history", isDemo: true, ok: true, note: null },
    };
  }
  const vin = listing.vin;
  let decoded: DecodedVin | null = null;
  let decodeNote: string | null = null;
  const row = vin ? await prisma.vehicle.findUnique({ where: { vin } }) : null;
  if (vin) {
    if (row?.decoded && row.decodedAt) {
      decoded = row.decoded as unknown as DecodedVin;
    } else {
      try {
        decoded = await nhtsaDecode(vin);
        await prisma.vehicle.update({
          where: { vin },
          data: {
            decoded: json(decoded),
            decodedAt: now,
            year: decoded.year ?? undefined,
            make: decoded.make ?? undefined,
            model: decoded.model ?? undefined,
            trim: decoded.trim ?? undefined,
            bodyClass: decoded.bodyClass,
            driveType: decoded.driveType,
            engine: decoded.engine,
            fuelType: decoded.fuelType,
            transmission: decoded.transmission,
          },
        });
      } catch (err) {
        console.error("NHTSA decode failed", err);
        decodeNote = "NHTSA decode unavailable — using listing data";
      }
    }
  }

  const make = decoded?.make ?? listing.make;
  const model = decoded?.model ?? listing.model;
  const year = decoded?.year ?? listing.year;
  let recalls: VehicleInfo["recalls"] = [];
  let complaints: VehicleInfo["complaints"] = [];
  if (make && model && year) {
    const fresh = row?.checksFetchedAt && now.getTime() - row.checksFetchedAt.getTime() < TTL.days(7);
    if (fresh && row?.recalls) {
      recalls = row.recalls as VehicleInfo["recalls"];
      complaints = (row.complaintsSummary as VehicleInfo["complaints"]) ?? [];
    } else {
      try {
        [recalls, complaints] = await Promise.all([nhtsaRecalls(make, model, year), nhtsaComplaints(make, model, year)]);
        if (vin) await prisma.vehicle.update({ where: { vin }, data: { recalls: json(recalls), complaintsSummary: json(complaints), checksFetchedAt: now } });
      } catch (err) {
        console.error("NHTSA recalls/complaints failed", err);
      }
    }
  }
  const vehicle = buildVehicleInfo({
    vin,
    decoded,
    listing,
    recalls,
    complaints,
    decodeSource: decoded ? "NHTSA vPIC" : "Listing data",
  });
  if (vin) await prisma.vehicle.update({ where: { vin }, data: { vehicleClass: vehicle.vehicleClass } }).catch(() => undefined);

  let history: HistoryReport | null = null;
  let historyNote: string | null = null;
  if (vin && features.history()) {
    if (row?.history && row.historyFetchedAt && now.getTime() - row.historyFetchedAt.getTime() < TTL.days(30)) {
      history = row.history as unknown as HistoryReport;
    } else {
      try {
        history = await vinAuditHistory(vin);
        await prisma.vehicle.update({ where: { vin }, data: { history: json(history), historyProvider: history.provider, historyFetchedAt: now } });
      } catch (err) {
        console.error("History lookup failed", err);
        historyNote = "History provider unavailable";
      }
    }
  }
  return {
    vehicle,
    history,
    vehicleSource: { provider: vehicle.decodeSource, isDemo: false, ok: Boolean(decoded), note: decodeNote },
    historySource: { provider: history?.provider ?? "Not configured", isDemo: false, ok: Boolean(history), note: historyNote },
  };
}

async function dbPriceLookup(vehicleClass: string): Promise<PriceLookup> {
  const [prices, labor] = await Promise.all([prisma.partPriceReference.findMany({ where: { vehicleClass } }), prisma.laborReference.findMany()]);
  const priceMap = new Map(prices.map((p) => [`${p.partKey}:${p.source}`, { low: p.priceLow, high: p.priceHigh }]));
  const laborMap = new Map<string, LaborRange>(
    labor.map((l) => [
      l.partKey,
      {
        bodyLow: l.bodyHoursLow,
        bodyHigh: l.bodyHoursHigh,
        paintLow: l.paintHoursLow,
        paintHigh: l.paintHoursHigh,
        mechLow: l.mechHoursLow,
        mechHigh: l.mechHoursHigh,
      },
    ]),
  );
  return {
    reference: (partKey: string, source: PartSource) => priceMap.get(`${partKey}:${source}`) ?? null,
    labor: (partKey: string) => laborMap.get(partKey) ?? null,
  };
}
