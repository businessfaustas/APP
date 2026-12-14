import "server-only";

import { DESTINATION_MARKETS } from "@/lib/geo/markets";

import { assertPublicUrl, fetchWithTimeout } from "../http";

/** Every site the destination search names: the only places a listing page is ever fetched from. */
const SITES = [...new Set(Object.values(DESTINATION_MARKETS).flatMap((m) => m.sites))];

export function isAllowedListingHost(host: string): boolean {
  const h = host.toLowerCase();
  return SITES.some((s) => h === s || h === `www.${s}` || h.endsWith(`.${s}`));
}

const MAX_BYTES = 262_144;
const MAX_HOPS = 2;
const CLIENT = "Mozilla/5.0 (compatible; FlagBid/1.0; +link-preview)";
/** Dealer and marketplace pages often turn a bot away and answer a browser; this is the same read a person's link preview makes. */
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";

const META = /<meta\s+[^>]*>/gi;
const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? null) : null;
};

const LINK = /<link\s+[^>]*>/gi;
function linkImage(html: string): string | null {
  for (const tag of html.match(LINK) ?? []) {
    if ((attr(tag, "rel") ?? "").toLowerCase() === "image_src") return attr(tag, "href");
  }
  return null;
}

/** The first picture a schema.org block (Car, Vehicle, Product…) names, which many dealer pages have instead of og:image. */
function jsonLdImage(html: string): string | null {
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const found = firstImage(JSON.parse(m[1] ?? ""));
      if (found) return found;
    } catch {
      // not JSON: the next block
    }
  }
  return null;
}

function firstImage(node: unknown, depth = 0): string | null {
  if (!node || depth > 4) return null;
  if (Array.isArray(node)) {
    for (const x of node) {
      const f = firstImage(x, depth + 1);
      if (f) return f;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  const o = node as Record<string, unknown>;
  const img = o.image;
  if (typeof img === "string") return img;
  if (Array.isArray(img)) {
    const f =
      img.find((x): x is string => typeof x === "string") ??
      (img.find((x) => x && typeof x === "object" && typeof (x as { url?: unknown }).url === "string") as { url: string } | undefined)?.url;
    if (f) return f;
  }
  if (img && typeof img === "object" && typeof (img as { url?: unknown }).url === "string") return (img as { url: string }).url;
  return firstImage(o["@graph"], depth + 1);
}

/** The picture a page names for itself (og:image, else twitter:image), as an https URL; null when there is none or it is not safe to show. */
export function extractPageImage(html: string, pageUrl: string): string | null {
  let og: string | null = null;
  let tw: string | null = null;
  for (const tag of html.match(META) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name") ?? "").toLowerCase();
    const content = attr(tag, "content");
    if (!content) continue;
    if (key === "og:image" || key === "og:image:secure_url") og ??= content;
    else if (key === "twitter:image" || key === "twitter:image:src") tw ??= content;
  }
  const raw = (og ?? tw ?? linkImage(html) ?? jsonLdImage(html))?.replace(/&amp;/g, "&").trim();
  if (!raw) return null;
  try {
    const u = new URL(raw, pageUrl);
    if (u.protocol !== "https:" || u.username || u.password || u.href.length > 600) return null;
    return u.href;
  } catch {
    return null;
  }
}

async function readHead(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      // The tags live in <head>: no need to read the whole page.
      if (html.includes("</head>")) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return html;
}

/**
 * The picture of one listing: the page's own og:image, read from the ad's page on one of the market sites we search.
 * Only those sites are contacted (https, public addresses, at most two redirects that stay on them); anything else, a slow
 * page or a page without a picture gives null and the report draws the car instead.
 */
export async function listingPhotoUrl(raw: string | null | undefined, opts: { anyHost?: boolean; timeoutMs?: number } = {}): Promise<string | null> {
  if (!raw) return null;
  try {
    let url = new URL(raw);
    // anyHost: the caller has already checked that this link belongs to the report being viewed (its own ads, from any dealer's site);
    // the address is still checked to be public at every step, and the page is read as a browser's link preview would
    for (let hop = 0; hop <= (opts.anyHost ? 3 : MAX_HOPS); hop++) {
      if (url.protocol !== "https:") return null;
      if (!opts.anyHost && !isAllowedListingHost(url.hostname)) return null;
      await assertPublicUrl(url.href);
      const res = await fetchWithTimeout(url.href, {
        redirect: "manual",
        timeoutMs: opts.timeoutMs ?? 4000,
        headers: opts.anyHost
          ? { "user-agent": BROWSER, accept: "text/html,application/xhtml+xml", "accept-language": "en-US,en;q=0.9" }
          : { "user-agent": CLIENT, accept: "text/html" },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get("location");
        if (!next) return null;
        url = new URL(next, url);
        continue;
      }
      if (!res.ok) return null;
      return extractPageImage(await readHead(res), url.href);
    }
  } catch {
    return null;
  }
  return null;
}

/** Pictures for a set of listings in parallel, within one overall time budget (the report must not wait on slow sites). */
export async function listingPhotos(urls: (string | null | undefined)[], budgetMs = 6000): Promise<(string | null)[]> {
  const all = Promise.all(urls.map((u) => listingPhotoUrl(u)));
  const timeout = new Promise<null[]>((resolve) => setTimeout(() => resolve(urls.map(() => null)), budgetMs).unref?.());
  return Promise.race([all, timeout]);
}
