import { describe, expect, it } from "vitest";

import { auctionHasEnded } from "@/lib/analysis/ended";

const NOW = new Date("2026-12-18T12:00:00Z");

describe("when an auction counts as ended", () => {
  it("when the page or the person said so", () => {
    expect(auctionHasEnded({ auctionEnded: true }, NOW)).toBe(true);
    expect(auctionHasEnded({ auctionEnded: true, saleDate: "2027-01-01T00:00:00Z" }, NOW)).toBe(true);
  });

  it("when its sale date has passed, even if nothing said so", () => {
    expect(auctionHasEnded({ saleDate: "2026-12-17T15:00:00Z" }, NOW)).toBe(true);
    expect(auctionHasEnded({ saleDate: new Date("2026-12-18T11:59:00Z"), auctionEnded: null }, NOW)).toBe(true);
  });

  it("not while the sale is still ahead, or when there is no date", () => {
    expect(auctionHasEnded({ saleDate: "2026-12-19T15:00:00Z" }, NOW)).toBe(false);
    expect(auctionHasEnded({ saleDate: null }, NOW)).toBe(false);
    expect(auctionHasEnded({}, NOW)).toBe(false);
    expect(auctionHasEnded(null, NOW)).toBe(false);
    expect(auctionHasEnded({ saleDate: "not a date" }, NOW)).toBe(false);
  });
});
