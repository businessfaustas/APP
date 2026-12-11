import { describe, expect, it } from "vitest";

import { CATALOG, CHECKOUT_ITEMS, entryFor, entryForLookupKey, REQUIRED_WEBHOOK_EVENTS, RETIRED_PLAN_LOOKUP_KEYS } from "../catalog";
import { PACK_ORDER, PACKS } from "../plans";

describe("what we sell, as Stripe must have it", () => {
  it("has exactly the items checkout accepts, each once, with a unique lookup key", () => {
    expect(CATALOG.map((c) => c.item).sort()).toEqual([...CHECKOUT_ITEMS].sort());
    expect(new Set(CATALOG.map((c) => c.lookupKey)).size).toBe(CATALOG.length);
  });

  it("sells a single car check and four packs, smallest first, and no monthly plan", () => {
    expect(CATALOG.map((c) => c.item)).toEqual(["PACK_1", "PACK_5", "PACK_10", "PACK_30", "PACK_100"]);
    expect(CATALOG.map((c) => c.item)).toEqual(PACK_ORDER);
    expect(CATALOG.some((c) => c.lookupKey.includes("monthly"))).toBe(false);
  });

  it("takes every amount from plans.ts, in euro cents", () => {
    for (const id of PACK_ORDER) expect(entryFor(id).amountCents).toBe(PACKS[id].price * 100);
    expect(entryFor("PACK_1").amountCents).toBe(500);
    expect(entryFor("PACK_5").amountCents).toBe(1700);
  });

  it("tells the customer what they get: the number of reports, whether it expires, in words", () => {
    expect(entryFor("PACK_1").name).toBe("FlagBid: 1 car check");
    expect(entryFor("PACK_1").description).toContain("one car report");
    expect(entryFor("PACK_1").features[0]).toBe("1 full car report");
    expect(entryFor("PACK_5").description).toContain("5 car reports");
    expect(entryFor("PACK_30").description).toContain("30 car reports");
    expect(entryFor("PACK_30").description).toMatch(/never expire/);
    expect(entryFor("PACK_30").features).toContain("30 full car reports");
    expect(entryFor("PACK_30").features).toContain("No subscription");
    for (const c of CATALOG) {
      expect(c.name.startsWith("FlagBid")).toBe(true);
      expect(c.features.length).toBeGreaterThan(2);
      expect(c.features.length).toBeLessThanOrEqual(15); // Stripe's limit on marketing features
      for (const f of c.features) expect(f.length).toBeLessThanOrEqual(80);
      expect(c.reports).toBe(PACKS[c.item].reports);
      expect(c.reports).toBeGreaterThan(0);
    }
  });

  it("finds an item from its lookup key", () => {
    expect(entryForLookupKey("flagbid_pack_1")?.item).toBe("PACK_1");
    expect(entryForLookupKey("flagbid_pack_5")?.item).toBe("PACK_5");
    expect(entryForLookupKey("flagbid_pack_10")?.item).toBe("PACK_10");
    expect(entryForLookupKey("flagbid_pro_monthly")).toBeNull(); // retired: not for sale
    expect(entryForLookupKey("other")).toBeNull();
    expect(entryForLookupKey(null)).toBeNull();
  });

  it("still names the retired plans' lookup keys, so an old subscription's events are understood", () => {
    expect(RETIRED_PLAN_LOOKUP_KEYS.flagbid_pro_monthly).toBe("PRO");
    expect(RETIRED_PLAN_LOOKUP_KEYS.flagbid_business_monthly).toBe("BUSINESS");
  });

  it("lists every event the webhook handler reacts to", () => {
    expect(new Set(REQUIRED_WEBHOOK_EVENTS)).toEqual(
      new Set([
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
        "checkout.session.async_payment_failed",
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "invoice.paid",
        "invoice.payment_failed",
        "charge.refunded",
        "charge.dispute.created",
      ]),
    );
  });
});
