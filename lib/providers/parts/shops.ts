import "server-only";

import { z } from "zod";

import { generateStructured } from "@/lib/ai/client";
import { oneLine } from "@/lib/ai/guard";
import { env, features } from "@/lib/config/env";
import { log } from "@/lib/observability/log";
import { cacheGet, cacheSet, TTL } from "@/lib/pipeline/cache";
import { assertScrapeBudget } from "@/lib/security/spend";

import { toUsd, usdPerUnit, isFxCurrency } from "../fx";
import { assertPublicUrl, fetchWithTimeout } from "../http";
import { BOT_WALL } from "../listing/scrapingApi";
import type { PartListing, VehicleRef } from "./aggregate";
import { extractListings, fillTemplate, findSearchTemplate, pageToText, QUERY_TOKEN, type RawListing } from "./extract";
import { ltSearchQuery } from "./lt";
import { parseShops, type PartsShop } from "./shopConfig";

/**
 * Part prices from Lithuanian (and other Baltic) parts shops: rrr.lt, Xdalys.lt, WebAutoParts.lt and any the owner adds.
 * None of them publishes a price feed, so a search page is read the way a browser reads it:
 *   1. the search address comes from the shop's own search form (found once, remembered 7 days), or from the owner's setting;
 *   2. the page is fetched directly (free, polite: one request at a time per shop, 1.5 s apart); if the shop blocks that or the
 *      page is only a script shell, the paid page reader is used when one is set up;
 *   3. listings are read from the page's structured data, then from "link followed by a price" in the HTML, then (a few per
 *      analysis) by a language model reading the page text.
 * Everything here is best-effort: a shop that is down, blocks us or changes its pages yields no listings, and the part is priced
 * from the other sources or the reference table. Results are cached by the caller for 3 days.
 */
/** Pause between two requests to the same shop; after the deadline, how much longer a shop still being read is waited for (then the part is priced from the other sources). An object so a test can set them. */
export const timing = { gapMs: 1500, graceMs: 4000 };
const DIRECT_TIMEOUT_MS = 9000;
const READER_TIMEOUT_MS = 45_000;
const MAX_TEMPLATE_TRIES = 4;
const STRIKES_BEFORE_PAUSE = 6;
const PAUSE_MS = 30 * 60 * 1000;

const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "lt-LT,lt;q=0.9,en;q=0.7",
};

// Search addresses of common shop software, tried in this order when the home page has no readable search form.
const GUESSED_PATHS = [
  "/paieska?q=__Q__",
  "/search?q=__Q__",
  "/?s=__Q__&post_type=product",
  "/search?controller=search&s=__Q__",
  "/catalogsearch/result/?q=__Q__",
  "/index.php?route=product/search&search=__Q__",
];

export function enabledShops(): PartsShop[] {
  return parseShops(env().PARTS_SHOPS, env().PARTS_SHOPS_EXTRA);
}

export function shopsFor(countryCode: string | null | undefined): PartsShop[] {
  const cc = countryCode?.toUpperCase();
  return cc ? enabledShops().filter((s) => s.countries.includes(cc)) : [];
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
const sameSite = (a: string, b: string) => hostOf(a) === hostOf(b);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// One request at a time per shop host, timing.gapMs apart, however many parts are being priced at once.
const hostQueue = new Map<string, Promise<void>>();
function inTurn<T>(host: string, fn: () => Promise<T>): Promise<T> {
  const prev = hostQueue.get(host) ?? Promise.resolve();
  const run = prev.then(fn);
  hostQueue.set(
    host,
    run.then(
      () => sleep(timing.gapMs),
      () => sleep(timing.gapMs),
    ),
  );
  return run;
}

async function readDirect(start: URL, shopHome: string, timeoutMs: number): Promise<string> {
  let target = start;
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetchWithTimeout(target.toString(), { headers: BROWSER_HEADERS, redirect: "manual", timeoutMs });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      const next = await assertPublicUrl(new URL(location, target).toString());
      if (!sameSite(next.toString(), shopHome)) throw new Error("Redirected off the shop's site");
      target = next;
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = (await res.text()).slice(0, 1_500_000);
    if (BOT_WALL.test(html.slice(0, 30_000))) throw new Error("Blocked by the shop's bot protection");
    return html;
  }
  throw new Error("Too many redirects");
}

/** The paid page reader (ScrapingBee), with the page's scripts run. Costs credits, so it is only the second choice. */
async function readWithReader(url: URL, timeoutMs: number): Promise<string> {
  const key = env().SCRAPINGBEE_API_KEY;
  if (!key) throw new Error("No page reader set up");
  await assertScrapeBudget("extra");
  const api = new URL("https://app.scrapingbee.com/api/v1/");
  api.searchParams.set("api_key", key);
  api.searchParams.set("url", url.toString());
  api.searchParams.set("render_js", "true");
  api.searchParams.set("wait", "2000");
  const res = await fetchWithTimeout(api.toString(), { timeoutMs });
  if (!res.ok) throw new Error(`Page reader returned HTTP ${res.status}`);
  const html = (await res.text()).slice(0, 1_500_000);
  if (html.length < 500) throw new Error("Page reader returned an empty page");
  return html;
}

interface Page {
  html: string;
  /** Read by the paid reader (so it was run as a browser would). */
  rendered: boolean;
}

/** Thrown for work that would start after the analysis's time for shops ran out. */
const OUT_OF_TIME = "Out of time for reading shops in this analysis";

async function readPage(shop: PartsShop, url: string, opts: { render?: boolean; deadline?: number } = {}): Promise<Page> {
  const target = await assertPublicUrl(url);
  if (!sameSite(target.toString(), shop.home)) throw new Error("Not the shop's own address");
  // Checked when the turn comes (other pages of the same shop may have queued up in front of this one) and capping each request
  // at what is left, so nothing started here can run on past the deadline by more than a moment.
  const left = () => (opts.deadline === undefined ? Infinity : opts.deadline - Date.now());
  return inTurn(target.hostname, async () => {
    if (left() <= 0) throw new Error(OUT_OF_TIME);
    if (!opts.render) {
      try {
        return { html: await readDirect(target, shop.home, Math.min(DIRECT_TIMEOUT_MS, Math.max(1000, left()))), rendered: false };
      } catch (err) {
        if (!env().SCRAPINGBEE_API_KEY || left() <= 0) throw err;
        log.info("parts.shop_direct_failed", { shop: shop.id, err: err instanceof Error ? err.message : String(err) });
      }
    }
    return { html: await readWithReader(target, Math.min(READER_TIMEOUT_MS, Math.max(2000, left()))), rendered: true };
  });
}

/** A page that is mostly script: the results are drawn in the browser, so reading the HTML finds none. */
function looksLikeShell(html: string): boolean {
  const text = pageToText(html, "https://x.invalid/", 4000);
  return text.length < 800 || /id=["'](root|__next|app)["']/i.test(html);
}

const AiListingsSchema = z.object({
  listings: z
    .array(
      z.object({
        title: z.string().max(220),
        price_eur: z.number().min(0).max(200_000),
        url: z.string().nullable(),
        condition: z.enum(["NEW", "USED"]).nullable(),
      }),
    )
    .max(30),
});

/** Last resort: a language model reads the page's text. Capped per analysis, because every call costs tokens. */
async function listingsFromText(shop: PartsShop, pageUrl: string, html: string, analysisId: string | null): Promise<RawListing[]> {
  const text = pageToText(html, pageUrl);
  if ((text.match(/€|\beur\b/gi) ?? []).length < 3) return [];
  const r = await generateStructured({
    purpose: "PARTS_EXTRACT",
    kind: "text",
    schema: AiListingsSchema,
    schemaName: "shop_listings",
    instructions: `The text below is a search-results page of an auto parts web shop (${oneLine(shop.name, 40)}). List the products that are
the search results: the product title, the price in euros exactly as shown (the price a buyer pays, not a crossed-out old price), the
product's address copied from the [address] that follows its title, and "NEW" or "USED" only when the page says so, else null.
Skip menus, banners, "recommended" or "recently viewed" blocks and products with no price. Never invent a listing or a price.`,
    messages: [{ role: "user", content: text }],
    analysisId,
    maxOutputTokens: 3000,
  });
  const out: RawListing[] = [];
  for (const l of r.listings) {
    let url: string;
    try {
      url = new URL(l.url ?? "", pageUrl).toString();
    } catch {
      continue;
    }
    if (!l.title.trim() || l.price_eur <= 0 || !sameSite(url, shop.home)) continue;
    out.push({ title: l.title.trim(), price: l.price_eur, currency: "EUR", url, condition: l.condition });
  }
  return out;
}

const templateKey = (shop: PartsShop) => `parts:shop-url:v1:${shop.id}`;

/** The search addresses to try, best first: the one that worked before; the owner's; the shop's own form; common ones. */
async function candidateTemplates(shop: PartsShop, deadline?: number): Promise<{ templates: string[]; remembered: boolean }> {
  const known = await cacheGet<string>(templateKey(shop)).catch(() => null);
  if (known && known.includes(QUERY_TOKEN)) return { templates: [known], remembered: true };
  const out: string[] = [];
  if (shop.searchUrl) out.push(shop.searchUrl.replace("{q}", QUERY_TOKEN));
  else {
    try {
      const home = await readPage(shop, shop.home, { deadline });
      const form = findSearchTemplate(home.html, shop.home);
      if (form) out.push(form);
    } catch (err) {
      log.info("parts.shop_home_failed", { shop: shop.id, err: err instanceof Error ? err.message : String(err) });
    }
  }
  const origin = new URL(shop.home).origin;
  for (const p of GUESSED_PATHS) if (!out.includes(`${origin}${p}`)) out.push(`${origin}${p}`);
  return { templates: out.slice(0, MAX_TEMPLATE_TRIES), remembered: false };
}

export interface ShopSearch {
  listings: RawListing[];
  /** How the listings were read, for the admin check. */
  how: string;
  url: string | null;
}

/** Searches one shop. Throws when the shop could not be read at all (blocked, down, no usable search address). */
export async function searchShop(
  shop: PartsShop,
  query: string,
  opts: { analysisId: string | null; aiLeft: { n: number }; deadline?: number },
): Promise<ShopSearch> {
  const { templates, remembered } = await candidateTemplates(shop, opts.deadline);
  let lastError: unknown = null;
  let readAny = false;
  for (const tpl of templates) {
    const url = fillTemplate(tpl, query);
    let page: Page;
    try {
      page = await readPage(shop, url, { deadline: opts.deadline });
    } catch (err) {
      lastError = err;
      if (err instanceof Error && (/bot protection/i.test(err.message) || err.message === OUT_OF_TIME)) break; // the next address is blocked as well
      continue;
    }
    readAny = true;
    let { listings, method } = extractListings(page.html, url);
    let how: string = method === "json-ld" ? "structured data" : method === "anchors" ? "page links and prices" : "";
    // the results are drawn by script: read the page the way a browser would
    if (listings.length < 3 && !page.rendered && env().SCRAPINGBEE_API_KEY && looksLikeShell(page.html)) {
      try {
        page = await readPage(shop, url, { render: true, deadline: opts.deadline });
        ({ listings, method } = extractListings(page.html, url));
        how = `${method === "json-ld" ? "structured data" : "page links and prices"} (page reader)`;
      } catch (err) {
        lastError = err;
      }
    }
    if (listings.length < 3 && features.ai() && opts.aiLeft.n > 0 && (opts.deadline === undefined || Date.now() < opts.deadline)) {
      opts.aiLeft.n -= 1;
      try {
        const viaAi = await listingsFromText(shop, url, page.html, opts.analysisId);
        if (viaAi.length > listings.length) {
          listings = viaAi;
          how = "AI reading of the page";
        }
      } catch (err) {
        lastError = err;
      }
    }
    if (listings.length > 0) {
      if (!remembered) await cacheSet(templateKey(shop), tpl, TTL.days(7)).catch(() => undefined);
      return { listings, how, url };
    }
    if (remembered) break; // a known-good address that finds nothing: the search simply has no results
  }
  if (readAny || remembered) return { listings: [], how: "no listings on the page", url: null };
  throw lastError instanceof Error ? lastError : new Error("No usable search page");
}

// A shop that keeps failing is left alone for a while, so a changed or blocked site doesn't cost every analysis a few requests.
const health = new Map<string, { strikes: number; pausedUntil: number }>();
const isPaused = (id: string) => (health.get(id)?.pausedUntil ?? 0) > Date.now();
function strike(id: string, shopName: string, why: string) {
  const h = health.get(id) ?? { strikes: 0, pausedUntil: 0 };
  h.strikes += 1;
  if (h.strikes >= STRIKES_BEFORE_PAUSE) {
    h.strikes = 0;
    h.pausedUntil = Date.now() + PAUSE_MS;
    log.warn("parts.shop_paused", { shop: shopName, why });
  }
  health.set(id, h);
}
const ok = (id: string) => health.set(id, { strikes: 0, pausedUntil: 0 });

/** "naudotas" / "naujas" in a title, for a shop that sells both. */
function titleCondition(title: string): "NEW" | "USED" | null {
  if (/naudot|\bused\b|\bb\/u\b/i.test(title)) return "USED";
  if (/\bnauj|\bnew\b/i.test(title)) return "NEW";
  return null;
}

export function conditionFor(shop: PartsShop, l: RawListing): "NEW" | "USED" {
  if (shop.condition !== "MIXED") return shop.condition;
  return l.condition ?? titleCondition(l.title) ?? "USED";
}

/** The shop's listings as the estimator's: dollars at today's rate, the euro price kept in the title so the proof shows it. */
export async function toPartListings(shop: PartsShop, raw: RawListing[]): Promise<PartListing[]> {
  const rates = new Map<string, number>();
  const out: PartListing[] = [];
  for (const l of raw) {
    if (!isFxCurrency(l.currency)) continue;
    if (!rates.has(l.currency)) rates.set(l.currency, (await usdPerUnit(l.currency)).usdPerUnit);
    const price = toUsd(l.price, rates.get(l.currency)!);
    if (price <= 0) continue;
    const symbol = l.currency === "EUR" ? "€" : `${l.currency} `;
    out.push({
      title: `${l.title.slice(0, 150)} · ${symbol}${Math.round(l.price)}`,
      price,
      url: l.url,
      condition: conditionFor(shop, l),
      source: shop.name,
    });
  }
  return out;
}

export interface ShopsContext {
  vehicle: VehicleRef;
  partName: string;
  countryCode: string | null;
  analysisId: string | null;
  /** Epoch ms after which no further shop is read for this analysis. */
  deadline: number;
  /** How many more pages this analysis may have a language model read. */
  aiLeft: { n: number };
}

/** The listings every shop in the destination country has for a part, found in Lithuanian. Never throws, never outlasts the deadline by much. */
export async function searchPartsShops(ctx: ShopsContext): Promise<PartListing[]> {
  const shops = shopsFor(ctx.countryCode).filter((s) => !isPaused(s.id));
  const query = ltSearchQuery(ctx.vehicle.make, ctx.vehicle.model, ctx.partName);
  if (!query || shops.length === 0 || Date.now() > ctx.deadline) return [];
  const found: PartListing[][] = [];
  const work = Promise.all(
    shops.map(async (shop) => {
      try {
        const res = await searchShop(shop, query, { analysisId: ctx.analysisId, aiLeft: ctx.aiLeft, deadline: ctx.deadline });
        if (res.listings.length > 0) ok(shop.id);
        else strike(shop.id, shop.name, res.how);
        found.push(await toPartListings(shop, res.listings));
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        if (why === OUT_OF_TIME) return; // the analysis ran out of time, which says nothing about the shop
        strike(shop.id, shop.name, why);
        log.warn("parts.shop_failed", { shop: shop.name, query, err: why });
      }
    }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const giveUp = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.max(0, ctx.deadline - Date.now()) + timing.graceMs);
  });
  await Promise.race([work, giveUp]);
  clearTimeout(timer);
  return found.flat();
}

/** For Admin → integrations: reads one search on every shop that is switched on and says what came back. */
export async function checkPartsShops(): Promise<{ ok: boolean; lines: string[] }> {
  const shops = enabledShops();
  if (shops.length === 0) return { ok: false, lines: ["Parts shops are switched off (PARTS_SHOPS=off)."] };
  const query = "BMW M4 priekinis bamperis";
  const lines: string[] = [];
  let anyOk = false;
  for (const shop of shops) {
    try {
      const found = await searchShop(shop, query, { analysisId: null, aiLeft: { n: 0 } });
      if (found.listings.length > 0) {
        anyOk = true;
        const sample = found.listings[0]!;
        lines.push(
          `${shop.name}: ${found.listings.length} listings read from ${found.how} (e.g. "${oneLine(sample.title, 60)}" €${Math.round(sample.price)}).`,
        );
      } else {
        lines.push(
          `${shop.name}: reached, but no listings were recognised on its search page. Set PARTS_SHOPS_EXTRA with its exact search address ({q} for the words), or turn the AI page reader on.`,
        );
      }
    } catch (err) {
      lines.push(`${shop.name}: ${err instanceof Error ? err.message : "couldn't be read"}.`);
    }
  }
  return { ok: anyOk, lines };
}
