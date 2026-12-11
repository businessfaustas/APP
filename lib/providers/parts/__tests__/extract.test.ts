import { describe, expect, it } from "vitest";

import { decodeEntities, extractListings, fillTemplate, findSearchTemplate, fromAnchors, fromJsonLd, pageToText, parsePrice } from "../extract";

/**
 * SYNTHETIC pages. They are written to look like what shop software commonly produces; none of them is a copy of a real shop's page,
 * so these tests prove the reading rules, not that any particular shop's page is understood. Run Admin → Integrations → parts to
 * see what the live shops return.
 */
const BASE = "https://shop.example.lt/paieska?q=bmw";

const ldPage = (items: unknown[]) =>
  `<html><head><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", itemListElement: items })}</script></head><body>x</body></html>`;

const product = (name: string, price: string | number, extra: Record<string, unknown> = {}) => ({
  "@type": "Product",
  name,
  url: `/p/${encodeURIComponent(name)}`,
  offers: { "@type": "Offer", price, priceCurrency: "EUR", ...extra },
});

describe("parsePrice", () => {
  it("reads European and US number formats", () => {
    expect(parsePrice("1 234,50")).toBe(1234.5);
    expect(parsePrice("1.234,50 €")).toBe(1234.5);
    expect(parsePrice("1,234.50")).toBe(1234.5);
    expect(parsePrice("12,5")).toBe(12.5);
    expect(parsePrice("49,99")).toBe(49.99);
    expect(parsePrice("1,234")).toBe(1234);
    expect(parsePrice("1.234")).toBe(1234);
    expect(parsePrice("320")).toBe(320);
    expect(parsePrice(89.9)).toBe(89.9);
  });
  it("returns NaN for what is not a price", () => {
    expect(parsePrice("")).toBeNaN();
    expect(parsePrice("kreipkitės")).toBeNaN();
    expect(parsePrice(null)).toBeNaN();
  });
});

describe("decodeEntities", () => {
  it("decodes the common ones", () => {
    expect(decodeEntities("A&amp;B &euro;5 &#8364;6 &#x41;")).toBe("A&B €5 €6 A");
  });
});

describe("fromJsonLd", () => {
  it("reads products with offers, resolving relative addresses", () => {
    const html = ldPage([
      product("BMW 4 F82 priekinis bamperis", "320.00"),
      product("BMW 4 F82 žibintas", 150, { itemCondition: "https://schema.org/UsedCondition" }),
    ]);
    const out = fromJsonLd(html, BASE);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ title: "BMW 4 F82 priekinis bamperis", price: 320, currency: "EUR", condition: null });
    expect(out[0]!.url).toBe("https://shop.example.lt/p/BMW%204%20F82%20priekinis%20bamperis");
    expect(out[1]).toMatchObject({ price: 150, condition: "USED" });
  });

  it("reads decimal-comma prices, a list of offers and an aggregate offer", () => {
    const html = ldPage([
      { "@type": "Product", name: "A bamperis", url: "https://shop.example.lt/a", offers: [{ price: "1 049,90", priceCurrency: "EUR" }] },
      {
        "@type": "Product",
        name: "B bamperis",
        url: "https://shop.example.lt/b",
        offers: { "@type": "AggregateOffer", lowPrice: "80,5", priceCurrency: "EUR" },
      },
    ]);
    expect(fromJsonLd(html, BASE).map((l) => l.price)).toEqual([1049.9, 80.5]);
  });

  it("finds products inside @graph and ignores blocks that are not JSON", () => {
    const html = `<script type="application/ld+json">{ not json</script>
      <script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "WebSite" }, product("C", 10)] })}</script>`;
    expect(fromJsonLd(html, BASE)).toHaveLength(1);
  });

  it("drops products with no price, a zero price or no address, and repeated addresses", () => {
    const html = ldPage([
      { "@type": "Product", name: "no price", url: "/x" },
      product("free", 0),
      { "@type": "Product", name: "no url", offers: { price: 5 } },
      product("same", 20),
      product("same", 20),
    ]);
    expect(fromJsonLd(html, BASE).map((l) => l.title)).toEqual(["same"]);
  });

  it("does not follow javascript: addresses", () => {
    const html = ldPage([{ "@type": "Product", name: "x", url: "javascript:alert(1)", offers: { price: 5 } }]);
    expect(fromJsonLd(html, BASE)).toHaveLength(0);
  });
});

describe("fromAnchors", () => {
  const html = `<html><body>
    <nav><a href="/">Pagrindinis</a><a href="/kontaktai">Kontaktai mums</a></nav>
    <div class="item"><a href="/p/1">BMW 4 F82 priekinis bamperis M paketas</a><span class="price">320,00 €</span></div>
    <div class="item"><a href="/p/2">BMW 4 F82 kairys priekinis žibintas</a><span>Kaina: €149.90</span></div>
    <div class="item"><a href="/p/3">BMW 4 F82 grotelės juodos</a><span>1 080 EUR</span></div>
    <div class="item"><a href="/p/4">Straipsnis apie bamperių remontą</a><p>Skaitykite daugiau apie tai</p></div>
    <script>var x = "<a href='/p/9'>Nematomas elementas skripte</a> 5 €";</script>
  </body></html>`;

  it("pairs each product link with the price that follows it", () => {
    const out = fromAnchors(html, BASE);
    expect(out.map((l) => [l.title, l.price])).toEqual([
      ["BMW 4 F82 priekinis bamperis M paketas", 320],
      ["BMW 4 F82 kairys priekinis žibintas", 149.9],
      ["BMW 4 F82 grotelės juodos", 1080],
    ]);
  });
  it("skips links with no price near them and anything inside scripts", () => {
    const titles = fromAnchors(html, BASE).map((l) => l.title);
    expect(titles).not.toContain("Straipsnis apie bamperių remontą");
    expect(titles.join()).not.toContain("Nematomas");
  });
});

describe("extractListings", () => {
  it("prefers structured data when it has enough products", () => {
    const html = ldPage([product("a a1", 10), product("b b1", 20), product("c c1", 30)]);
    expect(extractListings(html, BASE).method).toBe("json-ld");
  });
  it("falls back to links and prices when there is little structured data", () => {
    const html = `${ldPage([product("only one", 10)])}<a href="/p/1">Pirmas bamperis BMW</a> 100 € <a href="/p/2">Antras bamperis BMW</a> 120 €`;
    const r = extractListings(html, BASE);
    expect(r.method).toBe("anchors");
    expect(r.listings.length).toBeGreaterThanOrEqual(2);
  });
  it("says none for a page with neither", () => {
    expect(extractListings("<html><body>Nieko nerasta</body></html>", BASE)).toEqual({ listings: [], method: "none" });
  });
});

describe("pageToText", () => {
  it("keeps links next to their text and drops scripts and page chrome", () => {
    const text = pageToText(`<header>Meniu</header><script>bad()</script><div><a href="/p/1">Bamperis BMW</a> <b>120 €</b></div><footer>© 2026</footer>`, BASE);
    expect(text).toContain("Bamperis BMW [https://shop.example.lt/p/1]");
    expect(text).toContain("120 €");
    expect(text).not.toContain("bad()");
    expect(text).not.toContain("Meniu");
  });
  it("is capped", () => {
    expect(pageToText(`<p>${"x ".repeat(20000)}</p>`, BASE, 1000).length).toBeLessThanOrEqual(1000);
  });
});

describe("findSearchTemplate", () => {
  const home = (form: string) => `<html><body><form action="/other" method="post"><input name="email"></form>${form}</body></html>`;
  it("builds a template from a GET search form, keeping hidden fields", () => {
    const t = findSearchTemplate(
      home(
        `<form action="/search" method="get" role="search"><input type="hidden" name="controller" value="search"><input type="text" name="s" placeholder="Paieška"><button>Ieškoti</button></form>`,
      ),
      "https://shop.example.lt/",
    );
    expect(t).toBe("https://shop.example.lt/search?controller=search&s=__Q__");
    expect(fillTemplate(t!, "BMW M4 priekinis bamperis")).toBe("https://shop.example.lt/search?controller=search&s=BMW+M4+priekinis+bamperis");
  });
  it("accepts a form with no method and type=search", () => {
    expect(findSearchTemplate(`<form action="/paieska"><input type="search" name="q"></form>`, "https://shop.example.lt/")).toBe(
      "https://shop.example.lt/paieska?q=__Q__",
    );
  });
  it("ignores POST forms and pages with no search form", () => {
    expect(findSearchTemplate(`<form method="post" action="/search"><input name="q"></form>`, "https://shop.example.lt/")).toBeNull();
    expect(findSearchTemplate("<html>nothing</html>", "https://shop.example.lt/")).toBeNull();
  });
  it("encodes the query safely", () => {
    expect(fillTemplate("https://x.lt/s?q=__Q__", "žibintas & dangtis")).toBe("https://x.lt/s?q=%C5%BEibintas+%26+dangtis");
  });
});
