/**
 * Reads product listings out of a shop's search-results page (isomorphic, no I/O), whatever the shop's software. Three ways, in
 * order of how much they can be trusted:
 *  1. the page's own structured data (schema.org Product / ItemList in JSON-LD), which most shop platforms publish for search engines;
 *  2. "title link followed by a price" in the page's HTML, a heuristic that has to be wrong rarely enough to be useful: a
 *     listing only counts later if its title names the right make and model, and a part price needs three of them to agree;
 *  3. (in shops.ts, only when 1 and 2 find too little) a language model reading the page's text.
 */
export interface RawListing {
  title: string;
  /** In the page's own currency, as a number (12.5). */
  price: number;
  /** ISO code, "EUR" when the page only shows €. */
  currency: string;
  /** Absolute. */
  url: string;
  condition: "NEW" | "USED" | null;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&euro;": "€" };

export function decodeEntities(s: string): string {
  return s
    .replace(/&(amp|lt|gt|quot|apos|nbsp|euro|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

const textOf = (html: string) =>
  decodeEntities(html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** "1 234,50" / "1.234,50" / "1,234.50" / "12,5" / 12.5 → 1234.5; NaN when it is not a price. */
export function parsePrice(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return NaN;
  let s = raw.replace(/[^\d.,]/g, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // the later one is the decimal mark
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // "1,234" is a thousands mark, "12,5" and "12,50" a decimal one
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  return Number(s);
}

const absolute = (href: string, base: string): string | null => {
  try {
    const u = new URL(decodeEntities(href), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};

function conditionOf(value: unknown): "NEW" | "USED" | null {
  const s = typeof value === "string" ? value : "";
  if (/used|refurb|naudot/i.test(s)) return "USED";
  if (/new/i.test(s)) return "NEW";
  return null;
}

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);

function* nodes(x: unknown, depth = 0): Generator<Json> {
  if (depth > 8) return;
  if (Array.isArray(x)) {
    for (const v of x) yield* nodes(v, depth + 1);
  } else if (isObj(x)) {
    yield x;
    for (const v of Object.values(x)) if (typeof v === "object" && v !== null) yield* nodes(v, depth + 1);
  }
}

const typeIncludes = (n: Json, t: string) => {
  const ty = n["@type"];
  return Array.isArray(ty) ? ty.some((x) => x === t) : ty === t;
};

/** Products in the page's JSON-LD blocks. */
export function fromJsonLd(html: string, base: string): RawListing[] {
  const out: RawListing[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(decodeEntities(m[1] ?? "").trim());
    } catch {
      continue;
    }
    for (const n of nodes(data)) {
      if (!typeIncludes(n, "Product")) continue;
      const name = typeof n.name === "string" ? textOf(n.name) : "";
      const offers = n.offers;
      const offer = (Array.isArray(offers) ? offers[0] : offers) as unknown;
      const o = isObj(offer) ? offer : {};
      const price = parsePrice(o.price ?? o.lowPrice);
      const rawUrl = typeof n.url === "string" ? n.url : typeof o.url === "string" ? o.url : "";
      const url = rawUrl.trim() ? absolute(rawUrl, base) : null;
      if (!name || !Number.isFinite(price) || price <= 0 || !url || seen.has(url)) continue;
      seen.add(url);
      out.push({
        title: name.slice(0, 200),
        price,
        currency: typeof o.priceCurrency === "string" && o.priceCurrency ? o.priceCurrency.toUpperCase() : "EUR",
        url,
        condition: conditionOf(o.itemCondition) ?? conditionOf(n.itemCondition),
      });
    }
  }
  return out;
}

const PRICE_AT =
  /(?:€\s*(\d{1,3}(?:[  .]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:[  .]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|eur\b))/i;

/** Heuristic 2: a link with title-like text, and the first euro price after it and before the next title-like link. */
export function fromAnchors(html: string, base: string): RawListing[] {
  const body = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ");
  const anchors: { start: number; end: number; href: string; text: string }[] = [];
  for (const m of body.matchAll(/<a\b[^>]*\bhref=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = textOf(m[2] ?? "");
    const words = text.split(" ").length;
    if (text.length >= 12 && text.length <= 160 && words >= 2 && !PRICE_AT.test(text.slice(0, 3)) && m.index !== undefined) {
      anchors.push({ start: m.index, end: m.index + m[0].length, href: m[1] ?? "", text });
    }
  }
  const out: RawListing[] = [];
  const seen = new Set<string>();
  anchors.forEach((a, i) => {
    const stop = Math.min(anchors[i + 1]?.start ?? body.length, a.end + 700);
    const segment = textOf(body.slice(a.end, stop));
    const hit = PRICE_AT.exec(segment);
    const price = hit ? parsePrice(hit[1] ?? hit[2]) : NaN;
    const url = absolute(a.href, base);
    if (!Number.isFinite(price) || price <= 0 || !url || seen.has(url)) return;
    seen.add(url);
    out.push({ title: a.text, price, currency: "EUR", url, condition: null });
  });
  return out;
}

/** The listings found on a search page, and how: structured data when the page has enough of it, else the HTML heuristic. */
export function extractListings(html: string, base: string): { listings: RawListing[]; method: "json-ld" | "anchors" | "none" } {
  const ld = fromJsonLd(html, base);
  if (ld.length >= 3) return { listings: ld, method: "json-ld" };
  const heuristic = fromAnchors(html, base);
  if (heuristic.length > ld.length) return { listings: heuristic, method: "anchors" };
  return { listings: ld, method: ld.length ? "json-ld" : "none" };
}

/**
 * The page as plain text for a language model: scripts and page chrome removed, each link written as "text [url]" so the model
 * can copy the address, capped in length.
 */
export function pageToText(html: string, base: string, maxChars = 14_000): string {
  let s = html
    .replace(/<(script|style|svg|noscript|header|footer|nav|form|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<a\b[^>]*\bhref=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
      const text = textOf(inner);
      const url = absolute(href, base);
      return text && url ? ` ${text} [${url}] ` : ` ${text} `;
    })
    .replace(/<\/(p|div|li|tr|h\d|article|section)>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  s = decodeEntities(s)
    .replace(/[ \t ]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .trim();
  return s.slice(0, maxChars);
}

/** The text the search query takes in a URL template (see findSearchTemplate). */
export const QUERY_TOKEN = "__Q__";

/** A shop's search URL with the query as QUERY_TOKEN, e.g. "https://shop.lt/search?q=__Q__". */
export function fillTemplate(template: string, query: string): string {
  return template.replace(QUERY_TOKEN, encodeURIComponent(query).replace(/%20/g, "+"));
}

/**
 * The search form of a shop's home page, as a URL template; null when the page has no plain GET search form (a search done
 * by script has none). Hidden fields are kept, the text field gets QUERY_TOKEN.
 */
export function findSearchTemplate(html: string, base: string): string | null {
  for (const m of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const attrs = m[1] ?? "";
    const inner = m[2] ?? "";
    const method = /method=["']?(\w+)/i.exec(attrs)?.[1]?.toLowerCase() ?? "get";
    if (method !== "get") continue;
    const looksLikeSearch =
      /search|paie[sš]k|role=["']search/i.test(attrs) ||
      /type=["']search["']/i.test(inner) ||
      /name=["'](q|s|search|keyword|keywords|query|paieska|text)["']/i.test(inner);
    if (!looksLikeSearch) continue;
    const action = absolute(/action=["']([^"']*)["']/i.exec(attrs)?.[1] ?? "", base) ?? base;
    const inputs = [...inner.matchAll(/<input\b([^>]*)>/gi)].map((i) => i[1] ?? "");
    const field = (a: string, name: string) => new RegExp(`\\b${name}=["']([^"']*)["']`, "i").exec(a)?.[1];
    const textInput = inputs.find((a) => {
      const type = (field(a, "type") ?? "text").toLowerCase();
      return (type === "search" || type === "text") && field(a, "name");
    });
    const name = textInput ? field(textInput, "name") : undefined;
    if (!name) continue;
    const u = new URL(action);
    for (const a of inputs) {
      const n = field(a, "name");
      if (n && n !== name && (field(a, "type") ?? "").toLowerCase() === "hidden") u.searchParams.set(n, decodeEntities(field(a, "value") ?? ""));
    }
    u.searchParams.set(name, QUERY_TOKEN);
    return u.toString();
  }
  return null;
}
