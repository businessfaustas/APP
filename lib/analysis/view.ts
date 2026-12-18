import "server-only";

import type { AnalysisBase } from "@/lib/calc/build";
import { pickCountryOptions, type CountryOption } from "@/lib/calc/countries";
import type { CalculationResult } from "@/lib/calc/types";
import { prisma } from "@/lib/db/prisma";
import type {
  DamageAssessment,
  DataSources,
  DestinationMarket,
  HistoryReport,
  LogisticsInfo,
  MarketValuation,
  NormalizedListing,
  RepairEstimate,
  RiskFlag,
  VehicleInfo,
} from "@/lib/domain/schemas";
import { InputPayloadSchema, STEP_LABELS, type ManualListing } from "@/lib/pipeline/types";
import { estimateDistance } from "@/lib/providers/geo/distance";
import type { SettingsSnapshot } from "@/lib/settings";

import { UserOverridesSchema, type UserOverrides } from "./overrides";
import { failStaleAnalyses, isStale } from "./stale";

export interface PhotoView {
  id: string;
  position: number;
  url: string;
}

function prefillFrom(raw: unknown): ManualListing | null {
  const p = InputPayloadSchema.safeParse(raw);
  if (!p.success || (!p.data.hints && !p.data.manual)) return null;
  const merged: ManualListing = { ...(p.data.hints ?? {}) };
  for (const [k, v] of Object.entries(p.data.manual ?? {})) if (v !== null && v !== undefined && v !== "") (merged as Record<string, unknown>)[k] = v;
  return merged;
}

function readDiagnosticFrom(raw: unknown): string | null {
  const p = InputPayloadSchema.safeParse(raw);
  return p.success ? (p.data.readDiagnostic ?? null) : null;
}

/** Everything the report UI needs, JSON-serializable. */
export interface AnalysisView {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  progress: number;
  currentStep: string | null;
  stepLabel: string;
  needsInput: boolean;
  /** Details already known when the analysis is waiting for input (from the link and earlier entries). */
  inputPrefill: ManualListing | null;
  /** Admins only: what each read of the lot page answered when the link could not be read. */
  readDiagnostic?: string | null;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
  inputType: string;
  inputValue: string;
  listing: NormalizedListing | null;
  vehicle: VehicleInfo | null;
  history: HistoryReport | null;
  damage: DamageAssessment | null;
  damageFromPhotos: boolean;
  repair: RepairEstimate | null;
  market: MarketValuation | null;
  /** The undamaged price in the export destination (EXPORT strategy only). */
  destinationMarket: DestinationMarket | null;
  logistics: LogisticsInfo | null;
  base: AnalysisBase | null;
  /** One import profile per export country, with the road miles from this lot to its port (for the country comparison). */
  exportOptions: CountryOption[];
  calc: CalculationResult | null;
  flags: RiskFlag[];
  checklist: string[];
  narrative: string | null;
  settings: SettingsSnapshot;
  overrides: UserOverrides;
  dataSources: DataSources;
  photos: PhotoView[];
  shareToken: string | null;
  watchlisted: boolean;
  isDemo: boolean;
  aiCostUsd: number | null;
  readOnly: boolean;
}

/**
 * The import profiles the report can compare: the shared ones (and, for the owner, the estimated profile they made for a country with
 * none), one per country, each with the distance from this lot to its port. A report that isn't finished has nothing to compare.
 */
export async function loadExportOptions(userId: string | null, listing: NormalizedListing | null, base: AnalysisBase | null): Promise<CountryOption[]> {
  if (!base || !listing) return [];
  const rows = await prisma.exportProfile.findMany({
    where: { OR: [{ ownerUserId: null }, ...(userId ? [{ ownerUserId: userId }] : []), ...(base.exportProfile ? [{ id: base.exportProfile.id }] : [])] },
    orderBy: { name: "asc" },
  });
  const miles = new Map<string, number>();
  const milesTo = (zip: string) => {
    let m = miles.get(zip);
    if (m === undefined) {
      m = estimateDistance({ zip: listing.location.zip, city: listing.location.city, state: listing.location.state }, zip).miles;
      miles.set(zip, m);
    }
    return m;
  };
  const all = rows.map((r) => ({
    shared: r.ownerUserId === null,
    milesToPort: milesTo(r.departurePortZip),
    profile: {
      id: r.id,
      name: r.name,
      countryCode: r.countryCode,
      currency: r.currency,
      departurePortZip: r.departurePortZip,
      inlandToPortCentsPerMile: r.inlandToPortCentsPerMile,
      portAndLoading: r.portAndLoading,
      oceanFreight: r.oceanFreight,
      marineInsuranceBps: r.marineInsuranceBps,
      destinationPortFees: r.destinationPortFees,
      customsBrokerFee: r.customsBrokerFee,
      dutyBps: r.dutyBps,
      vatBps: r.vatBps,
      vatRecoverableDefault: r.vatRecoverableDefault,
      registrationTax: r.registrationTax,
      complianceConversion: r.complianceConversion,
      deliveryFromPort: r.deliveryFromPort,
      isPlaceholder: r.isPlaceholder,
    },
  }));
  return pickCountryOptions(all, base.exportProfile?.id ?? null);
}

/** The owner's home ZIP is a location; it never goes out on a shared link. */
export function redactSettings(settings: SettingsSnapshot, shared: boolean): SettingsSnapshot {
  return shared ? { ...settings, homeZip: "" } : settings;
}

export function redactLogistics(logistics: LogisticsInfo | null, shared: boolean): LogisticsInfo | null {
  return logistics && shared ? { ...logistics, userZip: null } : logistics;
}

export async function getAnalysisView(id: string, access: { userId: string; admin?: boolean } | { shareToken: string }): Promise<AnalysisView | null> {
  const where = "userId" in access ? { id, userId: access.userId } : { shareToken: access.shareToken };
  const load = () =>
    prisma.analysis.findFirst({
      where,
      include: { listing: { include: { photos: { orderBy: { position: "asc" } } } } },
    });
  let a = await load();
  if (!a) return null;
  // A run that stopped moving (the server cut it off) would say "Running" for ever: fail it and give the credit back.
  if ("userId" in access && isStale(a) && (await failStaleAnalyses({ id: a.id, userId: access.userId })) > 0) {
    a = (await load()) ?? a;
  }
  const shared = "shareToken" in access;
  const watch =
    !shared && a.listingId ? await prisma.watchlistItem.findUnique({ where: { userId_listingId: { userId: access.userId, listingId: a.listingId } } }) : null;
  const sources = (a.dataSources as DataSources | null) ?? {};
  const photos: PhotoView[] = (a.listing?.photos ?? [])
    .map((p) => ({
      id: p.id,
      position: p.position,
      url: p.originalUrl?.startsWith("/demo-photos/") ? p.originalUrl : p.storagePath ? `/api/photos/${p.id}` : "",
    }))
    .filter((p) => p.url && (!shared || p.url.startsWith("/demo-photos/")));
  const overrides = UserOverridesSchema.safeParse(a.userOverrides ?? {});
  const step = a.currentStep ?? a.status;
  const base = (a.calcInput as AnalysisBase | null) ?? null;
  const exportOptions =
    a.status === "COMPLETED" ? await loadExportOptions(shared ? null : access.userId, (a.listingSnapshot as NormalizedListing | null) ?? null, base) : [];
  return {
    id: a.id,
    status: a.status,
    progress: a.progress,
    currentStep: a.currentStep,
    stepLabel: STEP_LABELS[step] ?? step,
    needsInput: a.currentStep === "NEEDS_INPUT",
    // A shared link shows the report, not the owner: no pasted text, home ZIP or cost data.
    inputPrefill: shared ? null : prefillFrom(a.inputPayload),
    readDiagnostic: !shared && access.admin ? readDiagnosticFrom(a.inputPayload) : null,
    error: a.error,
    createdAt: a.createdAt.toISOString(),
    completedAt: a.completedAt?.toISOString() ?? null,
    inputType: a.inputType,
    inputValue: shared ? "" : a.inputValue,
    listing: (a.listingSnapshot as NormalizedListing | null) ?? null,
    vehicle: (a.vehicleInfo as VehicleInfo | null) ?? null,
    history: (a.history as HistoryReport | null) ?? null,
    damage: (a.damage as DamageAssessment | null) ?? null,
    damageFromPhotos: a.damageFromPhotos,
    repair: (a.repairEstimate as RepairEstimate | null) ?? null,
    market: (a.market as MarketValuation | null) ?? null,
    destinationMarket: (a.destinationMarket as DestinationMarket | null) ?? null,
    logistics: redactLogistics((a.logistics as LogisticsInfo | null) ?? null, shared),
    base,
    exportOptions,
    calc: (a.calc as CalculationResult | null) ?? null,
    flags: (a.flags as RiskFlag[] | null) ?? [],
    checklist: (a.checklist as string[] | null) ?? [],
    narrative: a.narrative,
    settings: redactSettings(a.settingsSnapshot as unknown as SettingsSnapshot, shared),
    overrides: overrides.success ? overrides.data : { assumptions: {}, lineItems: null },
    dataSources: sources,
    photos,
    shareToken: shared ? null : a.shareToken,
    watchlisted: Boolean(watch),
    isDemo: Object.values(sources).some((s) => s.isDemo),
    aiCostUsd: shared ? null : a.aiCostUsd,
    readOnly: shared,
  };
}
