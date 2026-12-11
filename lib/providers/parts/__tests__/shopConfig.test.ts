import { describe, expect, it } from "vitest";

import { ltPartQuery, ltSearchQuery, shopModel } from "../lt";
import { BUILT_IN_SHOPS, parseExtraShops, parseShops } from "../shopConfig";

describe("parseShops", () => {
  it("turns on rrr.lt, Xdalys.lt and WebAutoParts.lt by default", () => {
    expect(parseShops(undefined, undefined).map((s) => s.id)).toEqual(["rrr", "xdalys", "webautoparts"]);
    expect(parseShops("default", undefined).map((s) => s.id)).toEqual(["rrr", "xdalys", "webautoparts"]);
  });
  it("can be switched off", () => {
    for (const v of ["off", "OFF", "false", "none", "0"]) expect(parseShops(v, undefined)).toEqual([]);
  });
  it("takes a list of ids, and 'all'", () => {
    expect(parseShops("autodoc, rrr", undefined).map((s) => s.id)).toEqual(["rrr", "autodoc"]);
    expect(parseShops("all", undefined)).toHaveLength(BUILT_IN_SHOPS.length);
    expect(parseShops("nonsense", undefined)).toEqual([]);
  });
  it("adds the owner's own shops, on by default", () => {
    const extra = JSON.stringify([
      {
        id: "mano-dalys",
        name: "ManoDalys.lt",
        home: "https://manodalys.lt/",
        searchUrl: "https://manodalys.lt/paieska?q={q}",
        condition: "USED",
        countries: ["lt"],
      },
    ]);
    const shops = parseShops(undefined, extra);
    expect(shops.map((s) => s.id)).toEqual(["rrr", "xdalys", "webautoparts", "mano-dalys"]);
    expect(shops.at(-1)).toMatchObject({ condition: "USED", countries: ["LT"] });
    expect(parseShops("rrr", extra).map((s) => s.id)).toEqual(["rrr"]);
    expect(parseShops("mano-dalys", extra).map((s) => s.id)).toEqual(["mano-dalys"]);
  });
  it("ignores a broken or unsafe extra list instead of failing", () => {
    expect(parseExtraShops("{not json")).toEqual([]);
    expect(parseExtraShops(JSON.stringify([{ id: "x", name: "X", home: "https://x.lt/" }]))).toEqual([]); // id too short
    expect(parseExtraShops(JSON.stringify([{ id: "http-shop", name: "Shop", home: "http://shop.lt/" }]))).toEqual([]); // not https
    expect(parseExtraShops(JSON.stringify([{ id: "no-token", name: "Shop", home: "https://shop.lt/", searchUrl: "https://shop.lt/search" }]))).toEqual([]);
    expect(parseExtraShops(undefined)).toEqual([]);
  });
});

describe("Lithuanian part names", () => {
  it("names the common body parts", () => {
    expect(ltPartQuery("Front bumper cover")).toBe("priekinis bamperis");
    expect(ltPartQuery("Rear bumper cover")).toBe("galinis bamperis");
    expect(ltPartQuery("Headlamp assembly LH")).toBe("priekinis žibintas");
    expect(ltPartQuery("Tail lamp RH")).toBe("galinis žibintas");
    expect(ltPartQuery("Hood panel")).toBe("variklio dangtis");
    expect(ltPartQuery("Fender LH")).toBe("priekinis sparnas");
    expect(ltPartQuery("Radiator")).toBe("vandens radiatorius");
    expect(ltPartQuery("A/C condenser")).toBe("kondicionieriaus radiatorius");
  });
  it("has nothing for a service or an unknown part", () => {
    expect(ltPartQuery("Wheel alignment")).toBeNull();
    expect(ltPartQuery("A/C recharge")).toBeNull();
    expect(ltPartQuery("Flux capacitor")).toBeNull();
    expect(ltPartQuery("")).toBeNull();
  });
  it("drops the trim words a shop's search would choke on", () => {
    expect(shopModel("M4 COMPETITION")).toBe("M4");
    expect(shopModel("A3 PREMIUM PLUS")).toBe("A3");
    expect(shopModel("F-150")).toBe("F-150");
    expect(shopModel("3 SERIES")).toBe("3 SERIES");
    expect(shopModel("MODEL 3")).toBe("MODEL 3");
    expect(shopModel("Grand Cherokee Limited")).toBe("Grand Cherokee");
    expect(shopModel("  ")).toBeNull();
    expect(shopModel(null)).toBeNull();
  });
  it("puts the car in front of the part", () => {
    expect(ltSearchQuery("BMW", "M4", "Front bumper cover")).toBe("BMW M4 priekinis bamperis");
    expect(ltSearchQuery(null, null, "Hood")).toBe("variklio dangtis");
    expect(ltSearchQuery("BMW", "M4 COMPETITION", "Hood panel")).toBe("BMW M4 variklio dangtis");
    expect(ltSearchQuery("BMW", "M4", "Wheel alignment")).toBeNull();
  });
});
