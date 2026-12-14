import "server-only";

import { log } from "@/lib/observability/log";
import { cached, TTL } from "@/lib/pipeline/cache";

import { summarizeListings, searchQuery, type MarketPartPrice, type PartListing, type VehicleRef } from "./aggregate";
import { ebayConfigured, searchEbayParts } from "./ebay";
import { enabledShops, searchPartsShops, type ShopsContext } from "./shops";

export type { MarketPartPrice, VehicleRef } from "./aggregate";

export interface PartsMarketDeps {
  /** eBay: active fixed-price listings; none (not an error) when no eBay keyset is set up. */
  search: (query: string, condition: "NEW" | "USED") => Promise<PartListing[]>;
  /** The parts shops of the destination country (rrr.lt, Xdalys.lt, WebAutoParts.lt…). Omitted: only eBay. Should not throw. */
  shops?: (ctx: ShopsContext) => Promise<PartListing[]>;
  /** Changes when the set of sources does, so listings cached from fewer sources are not reused after a source is switched on. */
  sourcesKey?: string;
  /** Overrides the time the whole lookup may take (tests). */
  budgetMs?: number;
  /** Cache of raw listings (shared across users: it is public market data about a part). */
  cache: <T>(key: string, ttlMs: number, fn: () => Promise<T>) => Promise<T>;
  now: () => Date;
}

function defaultDeps(): PartsMarketDeps {
  const ebay = ebayConfigured();
  return {
    search: (query, condition) => (ebay ? searchEbayParts(query, condition) : Promise.resolve([])),
    shops: searchPartsShops,
    sourcesKey: `${ebay ? "e" : "-"}:${enabledShops()
      .map((s) => s.id)
      .sort()
      .join(",")}`,
    cache: cached,
    now: () => new Date(),
  };
}

const slug = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
const POOL = 4;
/** Shops are read for the first parts only (the order is the estimator's): each one is a page fetch, and a rate-limited one. */
const SHOP_PARTS = 8;
/** All the shop reading of one analysis has to be over by then; whatever isn't read is priced from the other sources. */
const SHOP_BUDGET_MS = 40_000;
/** The whole price lookup (eBay and shops, every part) is over by then: a part not priced by then is priced from the reference table. */
const TOTAL_BUDGET_MS = 75_000;
/** Pages a language model may read per analysis when a shop's page can't be read otherwise. */
const SHOP_AI_PAGES = 6;

/**
 * Reads live new and used listings for each part and summarizes them into price ranges.
 * Sources: eBay, and (when the car is repaired in LT / LV / EE) the Baltic parts shops, each failing on its own.
 * A part whose lookup fails or finds too few listings is simply left out; the caller falls
 * back to its reference prices for that one.
 */
export async function marketPartPrices(
  args: {
    vehicle: VehicleRef;
    parts: { index: number; name: string }[];
    countryCode?: string | null;
    analysisId?: string | null;
    /** Overrides how long the whole lookup may take (the analysis passes what its time limit leaves). */
    budgetMs?: number;
  },
  deps: PartsMarketDeps = defaultDeps(),
): Promise<(MarketPartPrice & { index: number })[]> {
  const retrievedAt = deps.now().toISOString();
  const results: (MarketPartPrice & { index: number })[] = [];
  const queue = [...args.parts];
  const country = args.countryCode?.toUpperCase() ?? null;
  const budgetMs = args.budgetMs ?? deps.budgetMs ?? TOTAL_BUDGET_MS;
  if (budgetMs < 5_000 && args.budgetMs !== undefined) return []; // no time left to read anything: every part is priced from the reference table
  const deadline = Date.now() + Math.min(SHOP_BUDGET_MS, budgetMs);
  const aiLeft = { n: SHOP_AI_PAGES };
  const shopParts = new Set(args.parts.slice(0, SHOP_PARTS).map((p) => p.index));

  async function one(part: { index: number; name: string }): Promise<void> {
    const query = searchQuery(args.vehicle, part.name);
    const withShops = Boolean(deps.shops && country && shopParts.has(part.index));
    const key = `parts:v2:${withShops ? country : "-"}:${deps.sourcesKey ?? ""}:${slug(args.vehicle.make)}:${slug(args.vehicle.model)}:${args.vehicle.year ?? ""}:${slug(part.name)}`;
    try {
      const listings = await deps.cache(key, TTL.days(3), async () => {
        const calls: Promise<PartListing[]>[] = [deps.search(query, "NEW"), deps.search(query, "USED")];
        if (withShops && deps.shops) {
          calls.push(deps.shops({ vehicle: args.vehicle, partName: part.name, countryCode: country, analysisId: args.analysisId ?? null, deadline, aiLeft }));
        }
        const settled = await Promise.allSettled(calls);
        const found = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        if (found.length === 0) throw (settled[0] as PromiseRejectedResult).reason; // every source failed: don't cache that
        for (const r of settled) if (r.status === "rejected") log.warn("parts.source_failed", { part: part.name, err: r.reason });
        return found.flat();
      });
      const summary = summarizeListings(listings, args.vehicle, retrievedAt);
      if (summary.evidence.length > 0) results.push({ index: part.index, ...summary });
    } catch (err) {
      console.error(`Market price lookup failed for "${part.name}"`, err);
    }
  }

  const hardDeadline = Date.now() + budgetMs;
  const workers = Promise.all(
    Array.from({ length: Math.min(POOL, queue.length) }, async () => {
      for (let p = queue.shift(); p && Date.now() < hardDeadline; p = queue.shift()) await one(p);
    }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const giveUp = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, budgetMs);
  });
  await Promise.race([workers, giveUp]);
  clearTimeout(timer);
  // A lookup still running goes on in the background and caches what it finds for the next analysis.
  return [...results];
}
