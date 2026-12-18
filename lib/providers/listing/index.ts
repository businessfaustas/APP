import "server-only";

import { llmExtractListing } from "@/lib/ai/prompts/extractListing";
import { env, features } from "@/lib/config/env";
import { findDemoFixture, findDemoFixtureByVin } from "@/lib/demo/fixtures";
import type { AuctionSource, NormalizedListing } from "@/lib/domain/schemas";
import { describeHints, hintsFromAuctionUrl, hintsIdentifyVehicle, type UrlHints } from "@/lib/input/urlHints";
import { detectAuctionUrl, sourceLabel } from "@/lib/input/urls";
import { log } from "@/lib/observability/log";
import { ScrapeCapError, stealthEnabled } from "@/lib/security/spend";

import { NeedsInputError, type ProviderResult } from "../types";
import { extractionScore, heuristicExtract } from "./heuristicExtract";
import { extractFromHtml } from "./htmlExtract";
import { finalizeListing, hasVehicleIdentity, mergeRaw, type RawListing } from "./normalize";
import { fetchListingPage, fetchListingPageDirect } from "./scrapingApi";
import { lookupByVin } from "./vinLookup";

export interface ManualListingInput {
  vin?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  trim?: string | null;
  odometer?: number | null;
  titleRaw?: string | null;
  primaryDamage?: string | null;
  secondaryDamage?: string | null;
  runCondition?: string | null;
  hasKeys?: boolean | null;
  currentBid?: number | null;
  auctionEnded?: boolean | null;
  listedRetailValue?: number | null;
  zip?: string | null;
  state?: string | null;
  city?: string | null;
  saleDate?: string | null;
}

export interface ExtensionCapture {
  url: string;
  pageText: string;
  html?: string | null;
  jsonLd?: string[];
  imageUrls: string[];
}

export interface ListingRequest {
  type: "URL" | "VIN" | "TEXT" | "MANUAL" | "EXTENSION";
  url?: string | null;
  source?: AuctionSource | null;
  lotNumber?: string | null;
  vin?: string | null;
  text?: string | null;
  manual?: ManualListingInput | null;
  extension?: ExtensionCapture | null;
  uploadedPhotoUrls?: string[];
  analysisId: string;
}

function fromManual(m: ManualListingInput | null | undefined): RawListing | null {
  if (!m) return null;
  return {
    vin: m.vin ?? null,
    year: m.year ?? null,
    make: m.make ?? null,
    model: m.model ?? null,
    trim: m.trim ?? null,
    odometer: m.odometer ?? null,
    titleRaw: m.titleRaw ?? null,
    primaryDamage: m.primaryDamage ?? null,
    secondaryDamage: m.secondaryDamage ?? null,
    runConditionRaw: m.runCondition ?? null,
    hasKeys: m.hasKeys ?? null,
    currentBid: m.currentBid ?? null,
    auctionEnded: m.auctionEnded ?? null,
    listedRetailValue: m.listedRetailValue ?? null,
    saleDate: m.saleDate ?? null,
    location: { zip: m.zip ?? null, state: m.state ?? null, city: m.city ?? null, yardName: null },
  };
}

/** Text → listing: heuristic first, LLM when the heuristic result is thin and AI is configured. */
async function extractText(text: string, analysisId: string): Promise<{ raw: RawListing; method: NormalizedListing["extractionMethod"]; provider: string }> {
  const heuristic = heuristicExtract(text);
  if (features.ai() && extractionScore(heuristic) < 0.8) {
    try {
      const llm = await llmExtractListing(text, analysisId);
      return { raw: mergeRaw(llm, heuristic), method: "LLM", provider: "AI extraction" };
    } catch (err) {
      console.error("LLM extraction failed, using heuristic result", err);
    }
  }
  return { raw: heuristic, method: "PARSER", provider: "Text parser" };
}

function rawFromHints(h: UrlHints): RawListing {
  return {
    vin: h.vin,
    year: h.year,
    make: h.make,
    model: h.model,
    trim: h.trim,
    titleRaw: h.titleRaw,
    location: { zip: null, state: h.state, city: h.city, yardName: null },
  };
}

/** The lot's own link names its vehicle; that beats guessing from page text. */
function identityFromHints(h: UrlHints): RawListing | null {
  if (!hintsIdentifyVehicle(h)) return null;
  return { vin: h.vin, year: h.year, make: h.make, model: h.model, trim: h.trim };
}

/** Link details as form prefill, clipped to the form's limits. */
function prefillFromHints(hints: UrlHints) {
  const clip = (v: string | null, n: number) => (v ? v.slice(0, n) : null);
  return {
    vin: clip(hints.vin, 17),
    year: hints.year,
    make: clip(hints.make, 40),
    model: clip(hints.model, 60),
    trim: clip(hints.trim, 80),
    titleRaw: clip(hints.titleRaw, 80),
    state: clip(hints.state, 2),
    city: clip(hints.city, 60),
  };
}

/**
 * Whether the stealth retry is worth its price: the paid reader is ScrapingBee and was tried and failed for a reason a different proxy
 * could fix (not an empty budget, a bad key or no credits), the link is on a known auction site, and the owner hasn't turned it off.
 */
function stealthWorthTrying(url: string, readerError: string | null, readerCapped: boolean, siteNotFound = false): boolean {
  // The site said "not found" itself: a dearer proxy gets the same answer.
  if (!env().SCRAPINGBEE_API_KEY || !stealthEnabled() || readerError === null || readerCapped || siteNotFound) return false;
  if (/HTTP (401|402|429)\b/.test(readerError)) return false;
  // detectAuctionUrl gives any link a source; only the named auction sites (Copart, IAAI, ...) are worth the dearer read.
  const source = detectAuctionUrl(url)?.source;
  return source !== undefined && source !== "OTHER" && source !== "MANUAL";
}

/** Why the page couldn't be read, what we already know, and what the user should add. */
function needsDetails(
  source: AuctionSource | null | undefined,
  hints: UrlHints,
  fetchConfigured: boolean,
  diagnostic: string | null,
  notFound = false,
): NeedsInputError {
  const site = source && source !== "OTHER" && source !== "MANUAL" ? sourceLabel(source) : "This site";
  const prefill = prefillFromHints(hints);
  if (notFound) {
    // The site itself said "not found": no reader can do better, and what usually lies behind it is an auction that ended.
    const gone = `${site} has no public page for this lot — it answered "not found". That usually means the auction already ended and only signed-in members can still see it.`;
    if (hintsIdentifyVehicle(hints)) {
      return new NeedsInputError(
        `${gone} From the link we have: ${describeHints(hints)}. Open the lot while signed in, press Ctrl+A, then Ctrl+C and paste the whole page text here, or add the damage, odometer, current bid and the auction's estimated retail value below.`,
        prefill,
        diagnostic,
      );
    }
    return new NeedsInputError(
      `${gone} Open the lot while signed in, press Ctrl+A, then Ctrl+C and paste the page text here, or fill in the details below.`,
      prefill,
      diagnostic,
    );
  }
  const why = fetchConfigured ? `${site} didn't return the listing to our page reader.` : `${site} blocks automatic reading of lot pages.`;
  if (hintsIdentifyVehicle(hints)) {
    return new NeedsInputError(
      `${why} From the link we have: ${describeHints(hints)}. Add the damage, odometer, current bid and the auction's estimated retail value from the lot page, or paste the whole page text.`,
      prefill,
      diagnostic,
    );
  }
  return new NeedsInputError(`${why} Paste the page text (on the lot page press Ctrl+A, then Ctrl+C), or fill in the details below.`, prefill, diagnostic);
}

/**
 * Listing provider chain: demo fixture → extension capture → scraping API (+ parsers + LLM)
 * → pasted text → manual form. Throws NeedsInputError when nothing identifies the vehicle.
 */
export async function fetchListing(req: ListingRequest, now: Date = new Date()): Promise<ProviderResult<NormalizedListing>> {
  const manualRaw = fromManual(req.manual);
  const uploaded = req.uploadedPhotoUrls ?? [];

  // 1. Demo fixtures
  if (features.demoMode()) {
    const fx = req.lotNumber ? findDemoFixture(req.source ?? null, req.lotNumber) : req.type === "VIN" && req.vin ? findDemoFixtureByVin(req.vin) : null;
    if (fx) return { data: fx.listing(now), provider: "Demo fixture", isDemo: true };
  }

  // 2. Browser-extension capture (the user's own page view)
  if (req.type === "EXTENSION" && req.extension) {
    const cap = req.extension;
    const fromHtml = cap.html ? extractFromHtml(cap.html, req.source ?? "OTHER", cap.url).raw : null;
    const text = await extractText(`${(cap.jsonLd ?? []).join("\n")}\n${cap.pageText}`, req.analysisId);
    const hints = hintsFromAuctionUrl(cap.url);
    const raw = mergeRaw(manualRaw, identityFromHints(hints), fromHtml, text.raw, rawFromHints(hints), { photoUrls: [...cap.imageUrls, ...uploaded] });
    raw.source = req.source ?? "OTHER";
    raw.sourceUrl = cap.url;
    raw.lotNumber = raw.lotNumber ?? req.lotNumber ?? null;
    const listing = finalizeListing(raw, "EXTENSION");
    if (!hasVehicleIdentity(listing)) {
      throw new NeedsInputError(
        "The extension couldn't find the year, make and model on that page. Fill in the details below, or paste the page text.",
        prefillFromHints(hints),
      );
    }
    return { data: listing, provider: "Browser extension", isDemo: false };
  }

  // 3. Pasted text (optionally with a URL / manual fields)
  if (req.text && req.text.trim().length > 0) {
    const t = await extractText(req.text, req.analysisId);
    const linkHints = req.url ? hintsFromAuctionUrl(req.url) : null;
    const raw = mergeRaw(manualRaw, linkHints && identityFromHints(linkHints), t.raw, linkHints && rawFromHints(linkHints), { photoUrls: uploaded });
    raw.source = req.source ?? raw.source ?? "OTHER";
    raw.sourceUrl = req.url ?? null;
    raw.lotNumber = raw.lotNumber ?? req.lotNumber ?? null;
    if (req.vin && !raw.vin) raw.vin = req.vin;
    const listing = finalizeListing(raw, t.method);
    if (!hasVehicleIdentity(listing)) throw new NeedsInputError("We couldn't find the VIN or year/make/model in that text. Add them in the form below.");
    return { data: listing, provider: t.provider, isDemo: false };
  }

  // 4. A link: details the user already gave → paid page reader → free direct read → ask
  if (req.type === "URL" && req.url) {
    const hints = hintsFromAuctionUrl(req.url);
    const withLinkDetails = (raw: RawListing) => {
      const merged = mergeRaw(raw, rawFromHints(hints), { photoUrls: uploaded });
      merged.source = req.source ?? "OTHER";
      merged.sourceUrl = req.url ?? null;
      merged.lotNumber = merged.lotNumber ?? req.lotNumber ?? null;
      return merged;
    };

    if (manualRaw && (manualRaw.primaryDamage || uploaded.length > 0)) {
      const listing = finalizeListing(withLinkDetails(manualRaw), "MANUAL");
      if (hasVehicleIdentity(listing)) return { data: listing, provider: "Manual entry", isDemo: false };
    }

    let page: Awaited<ReturnType<typeof fetchListingPage>> | null = null;
    // What each read answered, for the log and for the owner's eyes on the details screen: the person only ever sees one message for all of these.
    const trail: string[] = [];
    const say = (who: string, err: unknown) => trail.push(`${who}: ${err instanceof Error ? `${err.name}: ${err.message}` : "unknown"}`.slice(0, 260));
    let readerError: string | null = null;
    let readerCapped = false;
    if (features.scraping()) {
      try {
        page = await fetchListingPage(req.url);
      } catch (err) {
        readerError = err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 160) : "unknown";
        readerCapped = err instanceof ScrapeCapError;
        say("reader", err);
        console.error("Listing fetch via page reader failed", err);
      }
    }
    if (!page) {
      try {
        page = await fetchListingPageDirect(req.url);
      } catch (err) {
        say("direct read", err);
        console.warn("Direct listing read failed:", err instanceof Error ? err.message : err);
      }
    }
    const url = req.url;
    // A fetched page → the listing, or null when it doesn't identify the car and say what is damaged on it.
    const listingFromPage = async (p: { html: string; provider: string }): Promise<ProviderResult<NormalizedListing> | null> => {
      const html = extractFromHtml(p.html, req.source ?? "OTHER", url);
      let raw = mergeRaw(manualRaw, html.raw);
      let method: NormalizedListing["extractionMethod"] = "PARSER";
      let provider = p.provider;
      if (features.ai() && extractionScore(raw) < 0.8) {
        try {
          const llm = await llmExtractListing(`${html.title ?? ""}\n${html.pageText}`, req.analysisId);
          raw = mergeRaw(manualRaw, html.raw, llm);
          method = "LLM";
          provider = `${p.provider} + AI extraction`;
        } catch (err) {
          console.error("LLM extraction of fetched page failed", err);
        }
      }
      const listing = finalizeListing(withLinkDetails(raw), method);
      return hasVehicleIdentity(listing) && (listing.primaryDamage || listing.photoUrls.length > 0) ? { data: listing, provider, isDemo: false } : null;
    };
    /** What a page that did not give the lot looked like: how big, its title, and whether it names the car or its damage. */
    const describePage = (who: string, p: { html: string; provider: string; status?: number }) => {
      const title =
        p.html
          .match(/<title[^>]*>([^<]{0,80})/i)?.[1]
          ?.replace(/\s+/g, " ")
          .trim() ?? "no title";
      const answered = p.status ? ` the site answered HTTP ${p.status} with` : "";
      trail.push(`${who}:${answered} a page of ${Math.round(p.html.length / 1000)} kB (${p.provider}) with no lot details in it; title "${title}"`);
    };

    // The site answered "not found" and its page held no lot: remember it, for the message and to spare the stealth read.
    let siteNotFound = false;
    if (page) {
      const found = await listingFromPage(page);
      if (found) return found;
      describePage("page", page);
      siteNotFound = page.status === 404 || page.status === 410;
    }

    // Last resort for a known auction site that turned the normal reads away, or gave a page with no lot in it: one read through the
    // stealth proxy (dearer, capped per day).
    if (stealthWorthTrying(url, readerError ?? (page ? "no lot details on the page" : null), readerCapped, siteNotFound)) {
      try {
        const stealth = await fetchListingPage(url, { stealth: true });
        const found = await listingFromPage(stealth);
        if (found) {
          log.info("listing.stealth-read-ok", { host: new URL(url).hostname });
          return found;
        }
        describePage("stealth read", stealth);
      } catch (err) {
        say("stealth read", err);
        console.error("Listing fetch via stealth reader failed", err);
      }
    }
    const diagnostic = trail.length > 0 ? trail.join(" | ") : features.scraping() ? "no read was made" : "no page reader is set up";
    log.warn("listing.not-readable", { host: new URL(url).hostname, reader: features.scraping(), diagnostic });
    throw needsDetails(req.source, hints, features.scraping(), diagnostic, siteNotFound);
  }

  // 5. VIN and/or manual form
  if (manualRaw || req.vin) {
    // A VIN alone: find out who the car is (free decode) and, with AI, which lot it is.
    const lookup = req.vin && !manualRaw?.primaryDamage && uploaded.length === 0 ? await lookupByVin(req.vin, req.analysisId) : null;
    const identity = lookup?.identity
      ? ({
          year: lookup.identity.year,
          make: lookup.identity.make,
          model: lookup.identity.model,
          trim: lookup.identity.trim,
          engine: lookup.identity.engine,
          drive: lookup.identity.drive,
          fuel: lookup.identity.fuel,
          transmission: lookup.identity.transmission,
        } satisfies RawListing)
      : null;
    const raw = mergeRaw(manualRaw, lookup?.found?.raw, identity, { vin: req.vin ?? null, photoUrls: uploaded, source: "MANUAL" });
    const viaWeb = Boolean(lookup?.found);
    const listing = finalizeListing(raw, viaWeb ? "LLM" : "MANUAL", lookup?.found?.warnings ?? []);
    if (!listing.primaryDamage && listing.photoUrls.length === 0) {
      const car = [listing.year, listing.make, listing.model, listing.trim].filter(Boolean).join(" ");
      throw new NeedsInputError(
        car
          ? `We decoded the VIN as ${car}. Add the damage, odometer and current bid from the lot page, or paste the whole page text.`
          : "Add the damage details (primary damage) or photos so we can estimate repairs — or paste the full listing text.",
        lookup?.identity
          ? { vin: req.vin ?? null, year: lookup.identity.year, make: lookup.identity.make, model: lookup.identity.model, trim: lookup.identity.trim }
          : req.vin
            ? { vin: req.vin }
            : null,
      );
    }
    return { data: listing, provider: viaWeb ? "VIN search (web)" : "Manual entry", isDemo: false };
  }

  throw new NeedsInputError("Paste the listing text or fill in the vehicle details to continue.");
}
