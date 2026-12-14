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

const META = /<meta\s+[^>]*>/gi;
const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? null) : null;
};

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
  const raw = (og ?? tw)?.replace(/&amp;/g, "&").trim();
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
export async function listingPhotoUrl(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  try {
    let url = new URL(raw);
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (!isAllowedListingHost(url.hostname)) return null;
      await assertPublicUrl(url.href);
      const res = await fetchWithTimeout(url.href, {
        redirect: "manual",
        timeoutMs: 4000,
        headers: { "user-agent": CLIENT, accept: "text/html" },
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
