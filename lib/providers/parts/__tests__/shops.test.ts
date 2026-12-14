import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import type { PartsShop } from "../shopConfig";

// SYNTHETIC shops and pages (see extract.test.ts): these tests prove the fetching, fallback and failure handling around the shops,
// not that rrr.lt, Xdalys.lt or WebAutoParts.lt serve any particular markup.
const envState: Record<string, string | undefined> = {};
let aiOn = false;
const store = new Map<string, unknown>();
const generateStructured = vi.fn();

vi.mock("@/lib/config/env", () => ({ env: () => envState, features: { ai: () => aiOn } }));
vi.mock("@/lib/pipeline/cache", () => ({
  cacheGet: async (k: string) => (store.has(k) ? store.get(k) : null),
  cacheSet: async (k: string, v: unknown) => void store.set(k, v),
  TTL: { days: (d: number) => d, hours: (h: number) => h },
}));
vi.mock("@/lib/providers/fx", () => ({
  usdPerUnit: async (c: string) => ({ usdPerUnit: c === "EUR" ? 1.1 : 1, live: true }),
  toUsd: (a: number, r: number) => Math.round(a * r),
  isFxCurrency: (c: string) => ["USD", "EUR", "PLN"].includes(c),
}));
vi.mock("@/lib/providers/http", () => ({
  assertPublicUrl: async (u: string) => new URL(u),
  fetchWithTimeout: (u: string, init?: RequestInit) => globalThis.fetch(u, init),
}));
vi.mock("@/lib/providers/listing/scrapingApi", () => ({ BOT_WALL: /Incapsula incident|Just a moment/i }));
vi.mock("@/lib/security/spend", () => ({ assertScrapeBudget: async () => undefined }));
vi.mock("@/lib/ai/client", () => ({ generateStructured: (...a: unknown[]) => generateStructured(...a) }));
vi.mock("@/lib/observability/log", () => ({ log: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));

const RRR: PartsShop = { id: "rrr", name: "rrr.lt", home: "https://rrr.lt/", condition: "USED", countries: ["LT", "LV", "EE"] };
const XD: PartsShop = { id: "xdalys", name: "Xdalys.lt", home: "https://www.xdalys.lt/", condition: "MIXED", countries: ["LT"] };
const BMW = { year: 2019, make: "BMW", model: "M4 COMPETITION" };
const QUERY = "BMW M4 priekinis bamperis";

const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html" } });
const ld = (items: { name: string; price: string; cond?: string }[], host = "rrr.lt") =>
  `<html><head><script type="application/ld+json">${JSON.stringify({
    "@type": "ItemList",
    itemListElement: items.map((i, n) => ({
      "@type": "Product",
      name: i.name,
      url: `https://${host}/p/${n}`,
      offers: { price: i.price, priceCurrency: "EUR", ...(i.cond ? { itemCondition: i.cond } : {}) },
    })),
  })}</script></head><body>results</body></html>`;
const HOME_WITH_FORM = `<html><body>${"x".repeat(10)}<form action="/paieska" method="get"><input type="search" name="q"></form></body></html>`;
const RESULTS = ld([
  { name: "BMW M4 F82 priekinis bamperis", price: "300,00" },
  { name: "BMW M4 F82 priekinis bamperis M", price: "340" },
  { name: "BMW M4 priekinis bamperis 2015-2020", price: "280" },
]);

type FetchFn = (url: string) => Promise<Response>;
let fetchMock: Mock<FetchFn>;
type Routes = Record<string, () => Response>;
function routes(r: Routes) {
  fetchMock = vi.fn<FetchFn>(async (url) => (r[url] ? r[url]!() : page("not found", 404)));
  vi.stubGlobal("fetch", fetchMock);
}
const urlsFetched = () => fetchMock.mock.calls.map((c) => String(c[0]));

async function load() {
  const mod = await import("../shops");
  mod.timing.gapMs = 0;
  mod.timing.graceMs = 30;
  return mod;
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  store.clear();
  generateStructured.mockReset();
  aiOn = false;
  for (const k of Object.keys(envState)) delete envState[k];
});

describe("searchShop", () => {
  it("finds the search form on the home page, reads the listings and remembers the search address", async () => {
    routes({ "https://rrr.lt/": () => page(HOME_WITH_FORM), "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page(RESULTS) });
    const { searchShop } = await load();
    const r = await searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 } });
    expect(r.listings.map((l) => l.price)).toEqual([300, 340, 280]);
    expect(r.how).toBe("structured data");
    expect(store.get("parts:shop-url:v1:rrr")).toBe("https://rrr.lt/paieska?q=__Q__");

    fetchMock.mockClear();
    await searchShop(RRR, "BMW M4 galinis bamperis", { analysisId: null, aiLeft: { n: 0 } }).catch(() => undefined);
    expect(urlsFetched()).toEqual(["https://rrr.lt/paieska?q=BMW+M4+galinis+bamperis"]); // no second look at the home page
  });

  it("uses the owner's search address without reading the home page", async () => {
    const shop: PartsShop = { ...RRR, searchUrl: "https://rrr.lt/find/{q}/x" };
    routes({ "https://rrr.lt/find/BMW+M4+priekinis+bamperis/x": () => page(RESULTS) });
    const { searchShop } = await load();
    await searchShop(shop, QUERY, { analysisId: null, aiLeft: { n: 0 } });
    expect(urlsFetched()).toEqual(["https://rrr.lt/find/BMW+M4+priekinis+bamperis/x"]);
  });

  it("tries common search addresses when the home page has no search form", async () => {
    routes({
      "https://rrr.lt/": () => page("<html>no form</html>"),
      "https://rrr.lt/search?q=BMW+M4+priekinis+bamperis": () => page(RESULTS), // /paieska 404s first
    });
    const { searchShop } = await load();
    const r = await searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 } });
    expect(r.listings).toHaveLength(3);
    expect(store.get("parts:shop-url:v1:rrr")).toBe("https://rrr.lt/search?q=__Q__");
  });

  it("does not treat a bot-protection page as an answer, and stops asking that shop", async () => {
    routes({
      "https://rrr.lt/": () => page(HOME_WITH_FORM),
      "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page("<html>Incapsula incident ID: 1</html>"),
    });
    const { searchShop } = await load();
    await expect(searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 } })).rejects.toThrow(/bot protection/);
    expect(urlsFetched()).toHaveLength(2); // home page + the one search, not every guessed address
  });

  it("refuses a redirect to another site", async () => {
    routes({
      "https://rrr.lt/": () => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }),
    });
    const { searchShop } = await load();
    await expect(searchShop({ ...RRR, searchUrl: "https://rrr.lt/?q={q}" }, QUERY, { analysisId: null, aiLeft: { n: 0 } })).rejects.toThrow();
    expect(urlsFetched().every((u) => u.startsWith("https://rrr.lt"))).toBe(true);
  });

  it("reads the page through the paid reader when the shop blocks a direct read and a key is set", async () => {
    envState.SCRAPINGBEE_API_KEY = "key";
    routes({
      "https://rrr.lt/": () => page(HOME_WITH_FORM),
      "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page("<html>Just a moment...</html>"),
    });
    const direct = fetchMock;
    fetchMock = vi.fn<FetchFn>(async (url) => {
      if (url.startsWith("https://app.scrapingbee.com/")) {
        const target = new URL(url).searchParams.get("url");
        expect(target).toBe("https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis");
        expect(new URL(url).searchParams.get("render_js")).toBe("true");
        return page(RESULTS);
      }
      return direct(url);
    });
    vi.stubGlobal("fetch", fetchMock);
    const { searchShop } = await load();
    const r = await searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 } });
    expect(r.listings).toHaveLength(3);
  });

  it("asks the language model to read a page it can't parse, within the per-analysis limit", async () => {
    aiOn = true;
    const noStructure = `<html><body><div>BMW M4 priekinis bamperis 300 € 340 € 280 €</div></body></html>`;
    routes({ "https://rrr.lt/": () => page(HOME_WITH_FORM), "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page(noStructure) });
    generateStructured.mockResolvedValue({
      listings: [
        { title: "BMW M4 bamperis", price_eur: 300, url: "/p/1", condition: null },
        { title: "BMW M4 bamperis M", price_eur: 340, url: "https://rrr.lt/p/2", condition: "USED" },
        { title: "Injected", price_eur: 1, url: "https://evil.example/p/3", condition: null }, // not the shop's address
      ],
    });
    const { searchShop } = await load();
    const aiLeft = { n: 1 };
    const r = await searchShop(RRR, QUERY, { analysisId: "a1", aiLeft });
    expect(r.how).toBe("AI reading of the page");
    expect(r.listings.map((l) => l.url)).toEqual(["https://rrr.lt/p/1", "https://rrr.lt/p/2"]);
    expect(generateStructured).toHaveBeenCalledTimes(1);
    expect(generateStructured.mock.calls[0]![0]).toMatchObject({ purpose: "PARTS_EXTRACT", analysisId: "a1" });
    expect(aiLeft.n).toBe(0);

    // no budget left: no second model call
    await searchShop(RRR, QUERY, { analysisId: "a1", aiLeft }).catch(() => undefined);
    expect(generateStructured).toHaveBeenCalledTimes(1);
  });

  it("returns no listings, not an error, when the page is fine but has none", async () => {
    routes({
      "https://rrr.lt/": () => page(HOME_WITH_FORM),
      "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page("<html>Nieko nerasta</html>"),
      "https://rrr.lt/search?q=BMW+M4+priekinis+bamperis": () => page("<html>Nieko nerasta</html>"),
    });
    const { searchShop } = await load();
    const r = await searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 } });
    expect(r.listings).toEqual([]);
  });
});

describe("toPartListings", () => {
  it("converts euros to whole dollars, keeps the euro price in the title and names the shop", async () => {
    const { toPartListings } = await load();
    const out = await toPartListings(RRR, [{ title: "BMW M4 bamperis", price: 300, currency: "EUR", url: "https://rrr.lt/p/1", condition: "NEW" }]);
    expect(out).toEqual([{ title: "BMW M4 bamperis · €300", price: 330, url: "https://rrr.lt/p/1", condition: "USED", source: "rrr.lt" }]);
  });
  it("skips currencies it can't convert", async () => {
    const { toPartListings } = await load();
    expect(await toPartListings(RRR, [{ title: "x", price: 5, currency: "CHF", url: "https://rrr.lt/p/1", condition: null }])).toEqual([]);
  });
  it("takes a mixed shop's condition from the listing, then the title, and says used when unsure", async () => {
    const { conditionFor } = await load();
    const l = (title: string, condition: "NEW" | "USED" | null) => ({ title, price: 1, currency: "EUR", url: "https://www.xdalys.lt/p", condition });
    expect(conditionFor(XD, l("bamperis", "NEW"))).toBe("NEW");
    expect(conditionFor(XD, l("naujas bamperis", null))).toBe("NEW");
    expect(conditionFor(XD, l("naudotas bamperis", null))).toBe("USED");
    expect(conditionFor(XD, l("bamperis", null))).toBe("USED");
    expect(conditionFor({ ...XD, condition: "NEW" }, l("naudotas bamperis", "USED"))).toBe("NEW"); // a new-parts shop's word wins
  });
});

describe("searchPartsShops", () => {
  const ctx = (over: Partial<Parameters<Awaited<ReturnType<typeof load>>["searchPartsShops"]>[0]> = {}) => ({
    vehicle: BMW,
    partName: "Front bumper cover",
    countryCode: "LT",
    analysisId: null,
    deadline: Date.now() + 60_000,
    aiLeft: { n: 0 },
    ...over,
  });
  const lt = (host: string) =>
    ld(
      [
        { name: "BMW M4 priekinis bamperis", price: "300" },
        { name: "BMW M4 priekinis bamperis 2", price: "320" },
        { name: "BMW M4 priekinis bamperis 3", price: "310" },
      ],
      host,
    );

  it("reads every shop of the destination country and merges their listings", async () => {
    envState.PARTS_SHOPS = "rrr,xdalys";
    routes({
      "https://rrr.lt/": () => page(HOME_WITH_FORM),
      "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page(lt("rrr.lt")),
      "https://www.xdalys.lt/": () => page(`<form action="/s" method="get"><input name="search"></form>`),
      "https://www.xdalys.lt/s?search=BMW+M4+priekinis+bamperis": () => page(lt("www.xdalys.lt")),
    });
    const { searchPartsShops } = await load();
    const out = await searchPartsShops(ctx());
    expect(out.filter((l) => l.source === "rrr.lt")).toHaveLength(3);
    expect(out.filter((l) => l.source === "Xdalys.lt")).toHaveLength(3);
    expect(out.every((l) => l.price > 300)).toBe(true); // euros → dollars
  });

  it("does nothing for a car repaired outside the Baltics, or for a part with no Lithuanian name", async () => {
    routes({});
    const { searchPartsShops } = await load();
    expect(await searchPartsShops(ctx({ countryCode: "US" }))).toEqual([]);
    expect(await searchPartsShops(ctx({ countryCode: null }))).toEqual([]);
    expect(await searchPartsShops(ctx({ partName: "Wheel alignment" }))).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does nothing once the analysis's time for shops is used up, and when shops are switched off", async () => {
    routes({});
    const { searchPartsShops } = await load();
    expect(await searchPartsShops(ctx({ deadline: Date.now() - 1 }))).toEqual([]);
    envState.PARTS_SHOPS = "off";
    expect(await searchPartsShops(ctx())).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not wait for a shop that hangs past the analysis's deadline", async () => {
    envState.PARTS_SHOPS = "rrr";
    routes({});
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined)); // never answers
    const { searchPartsShops } = await load();
    const t0 = Date.now();
    await expect(searchPartsShops(ctx({ deadline: Date.now() + 40 }))).resolves.toEqual([]);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it("starts no page after the deadline, even one queued behind another page of the same shop", async () => {
    envState.PARTS_SHOPS = "rrr";
    routes({ "https://rrr.lt/": () => page(HOME_WITH_FORM) });
    const { searchShop } = await load();
    await expect(searchShop(RRR, QUERY, { analysisId: null, aiLeft: { n: 0 }, deadline: Date.now() - 1 })).rejects.toThrow(/out of time/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never throws: a shop that is down just contributes nothing", async () => {
    envState.PARTS_SHOPS = "rrr";
    routes({});
    fetchMock.mockRejectedValue(new Error("network down"));
    const { searchPartsShops } = await load();
    await expect(searchPartsShops(ctx())).resolves.toEqual([]);
  });

  it("leaves a shop alone for a while after it keeps failing", async () => {
    envState.PARTS_SHOPS = "rrr";
    routes({});
    const { searchPartsShops } = await load();
    for (let i = 0; i < 6; i++) await searchPartsShops(ctx());
    fetchMock.mockClear();
    expect(await searchPartsShops(ctx())).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("checkPartsShops", () => {
  it("reports each shop's result in a line", async () => {
    envState.PARTS_SHOPS = "rrr,xdalys";
    routes({
      "https://rrr.lt/": () => page(HOME_WITH_FORM),
      "https://rrr.lt/paieska?q=BMW+M4+priekinis+bamperis": () => page(RESULTS),
      "https://www.xdalys.lt/": () => page("<html>Incapsula incident ID: 2</html>"),
    });
    const { checkPartsShops } = await load();
    const r = await checkPartsShops();
    expect(r.ok).toBe(true);
    expect(r.lines[0]).toMatch(/^rrr\.lt: 3 listings read from structured data/);
    expect(r.lines[1]).toMatch(/^Xdalys\.lt: /);
  });
  it("says so when shops are switched off", async () => {
    envState.PARTS_SHOPS = "off";
    const { checkPartsShops } = await load();
    expect(await checkPartsShops()).toMatchObject({ ok: false });
  });
});
