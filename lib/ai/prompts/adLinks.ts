/**
 * The links of the ads a web search found.
 *
 * The research step writes notes, and the model often leaves an ad's address out of them even though the search returned the very
 * page. Without the address the report cannot link the ad or read its picture, and the comparison shows ads nobody can open. So
 * the pages the search returned are handed to the step that turns the notes into listings, and afterwards:
 *   - an address is kept only when it really appeared (in the notes, or among the pages the search returned): never an invented one;
 *   - an ad with no address takes the page whose title carries its asking price, when exactly one page does.
 */

export interface SearchedPage {
  url: string;
  title: string | null;
}

/** An address reduced to what identifies the page: no scheme, "www.", query, fragment or trailing slash; lower case. */
export function pageKey(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.hostname.replace(/^www\./i, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return null;
  }
}

function addressesIn(text: string): string[] {
  return (text.match(/https?:\/\/[^\s|)>\]"'<]+/gi) ?? []).map((u) => u.replace(/[.,;:!?]+$/, ""));
}

/** The pages as lines for the model: title, then address. */
export function pageList(sources: SearchedPage[], max = 30): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const s of sources) {
    const key = pageKey(s.url);
    if (!key || seen.has(key) || !/^https:\/\//i.test(s.url)) continue;
    seen.add(key);
    lines.push(`- ${(s.title ?? "").replace(/\s+/g, " ").trim().slice(0, 140) || "(no title)"} | ${s.url}`);
    if (lines.length >= max) break;
  }
  return lines.join("\n");
}

/** Does this title carry the price (as "$25,497", "25,497" or "25497", not as part of a longer number)? */
function titleHasPrice(title: string, price: number): boolean {
  const plain = String(price);
  const grouped = price.toLocaleString("en-US");
  return [plain, grouped].some((p) => new RegExp(`(^|[^\\d,.])${p.replace(/[.,]/g, "\\$&")}(?![\\d]|[.,]\\d)`).test(title));
}

export function attachAdLinks<T extends { price: number; url: string | null }>(listings: T[], research: { text: string; sources?: SearchedPage[] }): T[] {
  const pages = (research.sources ?? []).filter((s) => /^https:\/\//i.test(s.url) && pageKey(s.url));
  const known = new Set<string>();
  for (const p of pages) known.add(pageKey(p.url)!);
  for (const a of addressesIn(research.text)) {
    const k = pageKey(a);
    if (k) known.add(k);
  }

  const used = new Set<string>();
  const kept = listings.map((l) => {
    const key = l.url ? pageKey(l.url) : null;
    if (l.url && /^https:\/\//i.test(l.url) && key && known.has(key)) {
      used.add(key);
      return { ...l };
    }
    return { ...l, url: null };
  });

  return kept.map((l) => {
    if (l.url) return l;
    const hits = pages.filter((p) => !used.has(pageKey(p.url)!) && p.title && titleHasPrice(p.title, l.price));
    if (hits.length !== 1) return l;
    used.add(pageKey(hits[0]!.url)!);
    return { ...l, url: hits[0]!.url };
  });
}
