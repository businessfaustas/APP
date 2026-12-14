import { describe, expect, it } from "vitest";

import { attachAdLinks, pageKey, pageList } from "../prompts/adLinks";

const ad = (price: number, url: string | null = null) => ({ price, mileage: 40_000, url });

describe("recognising a page by its address", () => {
  it("ignores scheme, www, query, fragment, trailing slash and case", () => {
    const a = pageKey("https://www.Cars.com/vehicledetail/abc/?utm=1#x");
    expect(a).toBe("cars.com/vehicledetail/abc");
    expect(pageKey("http://cars.com/vehicledetail/abc")).toBe(a);
    expect(pageKey("javascript:alert(1)")).toBeNull();
    expect(pageKey("not a url")).toBeNull();
  });
});

describe("the links of the ads a search found", () => {
  const sources = [
    { url: "https://www.cars.com/vehicledetail/aaa/", title: "2017 Audi A7 Premium Plus - $25,497 - Marietta, GA | Cars.com" },
    { url: "https://www.cargurus.com/Cars/link/bbb", title: "Used 2017 Audi A7 4.0T quattro Prestige for Sale - $34,995" },
    { url: "https://www.autotrader.com/cars-for-sale/ccc", title: "Audi A7 for sale" },
  ];

  it("keeps an address that appears in the notes or among the pages the search returned", () => {
    const out = attachAdLinks([ad(25_497, "https://www.cars.com/vehicledetail/aaa"), ad(34_995, "https://dealer.example/vdp/9?x=1")], {
      text: "34,995 | 47,856 | Prestige | Chicago, IL | https://dealer.example/vdp/9?x=1.",
      sources,
    });
    expect(out.map((l) => l.url)).toEqual(["https://www.cars.com/vehicledetail/aaa", "https://dealer.example/vdp/9?x=1"]);
  });

  it("drops an address that is in neither (an invented one) and anything that is not https", () => {
    const out = attachAdLinks(
      [ad(25_000, "https://www.cars.com/vehicledetail/made-up"), ad(26_000, "http://cars.com/vehicledetail/aaa"), ad(27_000, "javascript:alert(1)")],
      {
        text: "notes",
        sources,
      },
    );
    expect(out.map((l) => l.url)).toEqual([null, null, null]);
  });

  it("gives an ad without an address the one page whose title carries its price", () => {
    const out = attachAdLinks([ad(25_497), ad(34_995), ad(99_999)], { text: "notes without addresses", sources });
    expect(out.map((l) => l.url)).toEqual(["https://www.cars.com/vehicledetail/aaa/", "https://www.cargurus.com/Cars/link/bbb", null]);
  });

  it("does not guess when two pages carry the same price, or when a page is already used", () => {
    const two = [
      { url: "https://a.example/1", title: "Audi $30,000" },
      { url: "https://b.example/2", title: "Audi A7 - $30,000" },
    ];
    expect(attachAdLinks([ad(30_000)], { text: "", sources: two })[0]!.url).toBeNull();
    const one = [{ url: "https://a.example/1", title: "Audi $30,000" }];
    const out = attachAdLinks([ad(30_000, "https://a.example/1"), ad(30_000)], { text: "", sources: one });
    expect(out.map((l) => l.url)).toEqual(["https://a.example/1", null]);
  });

  it("does not take a price that is only part of a longer number", () => {
    const longer = [{ url: "https://a.example/1", title: "Audi $125,497 or 2,549,700 km" }];
    expect(attachAdLinks([ad(25_497)], { text: "", sources: longer })[0]!.url).toBeNull();
  });

  it("works with no pages at all", () => {
    expect(attachAdLinks([ad(1_000, "https://a.example/x")], { text: "see https://a.example/x" })[0]!.url).toBe("https://a.example/x");
    expect(attachAdLinks([ad(1_000)], { text: "" })[0]!.url).toBeNull();
  });
});

describe("the list of pages handed to the model", () => {
  it("lists title and address once per page, https only, capped", () => {
    const list = pageList([
      { url: "https://a.example/1/", title: "One" },
      { url: "https://www.a.example/1", title: "One again" },
      { url: "http://b.example/2", title: "Plain http" },
      { url: "https://c.example/3", title: null },
    ]);
    expect(list.split("\n")).toEqual(["- One | https://a.example/1/", "- (no title) | https://c.example/3"]);
    expect(pageList(Array.from({ length: 50 }, (_, i) => ({ url: `https://x.example/${i}`, title: `T${i}` }))).split("\n")).toHaveLength(30);
  });
});
