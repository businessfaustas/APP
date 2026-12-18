import "server-only";

import { env } from "@/lib/config/env";
import { detectAuctionUrl, KNOWN_AUCTION_HOSTS } from "@/lib/input/urls";
import { assertScrapeBudget, assertStealthBudget } from "@/lib/security/spend";

import { assertPublicUrl, fetchWithTimeout } from "../http";

const lastFetchByHost = new Map<string, number>();
const MIN_INTERVAL_MS = 2000;

async function politeDelay(host: string): Promise<void> {
  const last = lastFetchByHost.get(host) ?? 0;
  const wait = last + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastFetchByHost.set(host, Date.now());
}

// Bot-protection pages (Imperva/Incapsula, Cloudflare, Akamai, PerimeterX) instead of the listing.
export const BOT_WALL =
  /(_Incapsula_Resource|Incapsula incident|cf-chl-|challenge-platform|<title>\s*Just a moment|Attention Required! \| Cloudflare|Access Denied|Pardon Our Interruption|px-captcha|captcha-delivery|Request unsuccessful)/i;

const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
};

/**
 * Free first attempt: reads the lot page the way a browser would. Many auction sites block
 * cloud servers, so callers must expect this to fail and fall back to asking the user.
 * Only known auction hosts, at most 3 same-site redirects, short timeout.
 */
export async function fetchListingPageDirect(url: string): Promise<{ html: string; provider: string }> {
  if (env().LISTING_DIRECT_FETCH === "false") throw new Error("Direct page reads are turned off");
  let target = await assertPublicUrl(url);
  const isAuctionHost = (host: string) => KNOWN_AUCTION_HOSTS.some((re) => re.test(host));
  if (!isAuctionHost(target.hostname)) throw new Error("Not an auction site");
  await politeDelay(target.hostname);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetchWithTimeout(target.toString(), { headers: BROWSER_HEADERS, redirect: "manual", timeoutMs: 8000 });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      const next = await assertPublicUrl(new URL(location, target).toString());
      if (!isAuctionHost(next.hostname)) throw new Error("Redirected off the auction site");
      target = next;
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    if (html.length < 2000 || BOT_WALL.test(html.slice(0, 30000))) throw new Error("Blocked by the site's bot protection");
    const detected = detectAuctionUrl(target.toString());
    return { html, provider: `Direct read (${detected?.source ?? "page"})` };
  }
  throw new Error("Too many redirects");
}

/** The start of an error answer (ScrapingBee says why in the body), with the key taken out, for the log and the owner's view. A web page is shown as its words, not its markup. */
function errorDetail(rawBody: string, secret: string): string {
  let body = rawBody;
  if (/^\s*</.test(body)) {
    body = body
      .replace(/<(style|script|noscript)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ");
    body = body.trim() ? `page text: ${body}` : "a page with no text on it";
  }
  body = body.replace(/\s+/g, " ").trim();
  return body ? `: ${body.split(secret).join("***").slice(0, 200)}` : "";
}

/** True for the answer a site gives for a page it has no public copy of, with a whole web page (not ScrapingBee's own short error) as the body. */
function isSiteNotFound(status: number, body: string): boolean {
  return (status === 404 || status === 410) && /^\s*</.test(body) && body.length >= 1500;
}

/**
 * Fetches a rendered listing page via ScrapingBee (or an Apify actor). Server fetches of
 * auction sites go through these providers or the direct read above, with per-host rate limiting.
 *
 * `stealth` is the last resort for a page the normal read was turned away from: ScrapingBee's stealth proxy, which costs about three
 * normal reads, so it has its own daily cap (`SCRAPE_STEALTH_DAILY_CAP`) and only exists for ScrapingBee.
 */
export async function fetchListingPage(url: string, opts: { stealth?: boolean } = {}): Promise<{ html: string; provider: string; status?: number }> {
  const target = await assertPublicUrl(url);
  const detected = detectAuctionUrl(url);
  await politeDelay(target.hostname);
  const e = env();
  if (opts.stealth) {
    if (!e.SCRAPINGBEE_API_KEY) throw new Error("Stealth reads need ScrapingBee");
    await assertStealthBudget();
  } else if (e.SCRAPINGBEE_API_KEY || (e.APIFY_TOKEN && e.APIFY_ACTOR_ID)) await assertScrapeBudget();

  if (e.SCRAPINGBEE_API_KEY) {
    const api = new URL("https://app.scrapingbee.com/api/v1/");
    api.searchParams.set("api_key", e.SCRAPINGBEE_API_KEY);
    api.searchParams.set("url", target.toString());
    api.searchParams.set("render_js", "true");
    // The two proxy kinds are alternatives: stealth replaces the premium one.
    api.searchParams.set(opts.stealth ? "stealth_proxy" : "premium_proxy", "true");
    api.searchParams.set("country_code", "us");
    // The stealth read gets longer for the page's own scripts to put the lot on the screen.
    api.searchParams.set("wait", opts.stealth ? "6000" : "2500");
    const res = await fetchWithTimeout(api.toString(), { timeoutMs: opts.stealth ? 90000 : 60000 });
    const html = await res.text();
    const provider = `ScrapingBee${opts.stealth ? " stealth" : ""} (${detected?.source ?? "page"})`;
    // The site itself said "not found" and sent its web page along (ScrapingBee passes the site's own answer on). Hand the page back with
    // that status: a few sites send the lot page this way too, and if there is no lot in it the caller can tell the person why.
    if (!res.ok && isSiteNotFound(res.status, html)) return { html, provider, status: res.status };
    if (!res.ok) throw new Error(`ScrapingBee returned HTTP ${res.status}${errorDetail(html, e.SCRAPINGBEE_API_KEY)}`);
    if (html.length < 500) throw new Error("ScrapingBee returned an empty page");
    // A 200 can still be the site's challenge page instead of the lot. Those are small; a real lot page is far bigger and may mention such words.
    if (html.length < 30000 && BOT_WALL.test(html)) throw new Error("Blocked by the site's bot protection");
    return { html, provider };
  }

  if (e.APIFY_TOKEN && e.APIFY_ACTOR_ID) {
    const api = `https://api.apify.com/v2/acts/${encodeURIComponent(e.APIFY_ACTOR_ID)}/run-sync-get-dataset-items?token=${encodeURIComponent(e.APIFY_TOKEN)}`;
    const res = await fetchWithTimeout(api, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ startUrls: [{ url: target.toString() }] }),
      timeoutMs: 120000,
    });
    if (!res.ok) throw new Error(`Apify returned HTTP ${res.status}`);
    const items = (await res.json()) as unknown[];
    // Actors return structured items; serialize them so the text extractors / LLM can read them.
    const text = JSON.stringify(items, null, 1).slice(0, 60000);
    return { html: `<html><body><pre>${text.replace(/</g, "&lt;")}</pre></body></html>`, provider: "Apify" };
  }

  throw new Error("No scraping provider configured");
}
