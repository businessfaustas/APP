import { describe, expect, it, vi } from "vitest";

import { formatEur } from "@/lib/utils";

import { BUNDLE_ORDER, isPackId, PACK_ORDER, PACKS, PLANS, pricePerReport, SINGLE_PACK } from "../plans";

const envMock = vi.hoisted(() => ({ values: {} as Record<string, string | undefined> }));
vi.mock("@/lib/config/env", () => ({ env: () => envMock.values }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

const { creditsForSession, priceFor } = await import("../stripe");

describe("packs", () => {
  it("get cheaper per car as they get bigger", () => {
    const perCar = PACK_ORDER.map((id) => pricePerReport(PACKS[id]));
    expect(perCar).toEqual([5, 3.4, 2.9, 2.5, 1.99]);
    expect([...perCar].sort((a, b) => b - a)).toEqual(perCar);
  });

  it("start with a single car check at 5 euros, then a 5-car pack at 17, each cheaper per car", () => {
    expect(PACK_ORDER[0]).toBe("PACK_1");
    expect(PACKS.PACK_1).toEqual({ id: "PACK_1", reports: 1, price: 5 });
    expect(PACKS.PACK_5).toEqual({ id: "PACK_5", reports: 5, price: 17 });
    expect(pricePerReport(PACKS.PACK_5)).toBe(3.4);
    expect(SINGLE_PACK).toBe("PACK_1");
    expect(BUNDLE_ORDER).toEqual(["PACK_5", "PACK_10", "PACK_30", "PACK_100"]);
  });

  it("are all there is to buy: the plans stay only as the limits of an old subscription", () => {
    expect(PACK_ORDER).toEqual(["PACK_1", "PACK_5", "PACK_10", "PACK_30", "PACK_100"]);
    expect(PLANS.FREE.monthlyCredits).toBe(3);
  });

  it("formats in euros, with decimals only when needed", () => {
    expect(formatEur(29)).toBe("€29");
    expect(formatEur(2.9)).toBe("€2.90");
    expect(formatEur(29, "lt-LT").replace(/\s/g, " ")).toBe("29 €");
  });

  it("only recognises known pack ids", () => {
    expect(isPackId("PACK_30")).toBe(true);
    expect(isPackId("PACK_31")).toBe(false);
    expect(isPackId("PRO")).toBe(false);
  });
});

describe("credits for a paid checkout", () => {
  it("takes the size from our own table, not from the session", () => {
    expect(creditsForSession({ kind: "PACK", pack: "PACK_30", credits: "9999" })).toBe(30);
    expect(creditsForSession({ kind: "PACK", pack: "PACK_100" })).toBe(100);
  });
  it("still honours sessions created before packs existed", () => {
    expect(creditsForSession({ kind: "CREDITS_10" })).toBe(10);
  });
  it("ignores everything else", () => {
    expect(creditsForSession({ kind: "PACK", pack: "nope" })).toBeNull();
    expect(creditsForSession({ plan: "PRO" })).toBeNull();
    expect(creditsForSession(null)).toBeNull();
  });
});

describe("price ids", () => {
  it("falls back to the old 10-pack variable", () => {
    envMock.values = { STRIPE_PRICE_CREDITS_10: "price_old" };
    expect(priceFor("PACK_10")).toBe("price_old");
    envMock.values = { STRIPE_PRICE_CREDITS_10: "price_old", STRIPE_PRICE_PACK_10: "price_new" };
    expect(priceFor("PACK_10")).toBe("price_new");
    expect(priceFor("PACK_30")).toBeNull();
  });
});
