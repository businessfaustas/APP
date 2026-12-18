import { describe, expect, it } from "vitest";

import { formatMinor, isPaymentStatus, lowCreditLevel, orderNumber, refundWindowOpen, statusAfterRefund, withBalances } from "../history";

describe("withBalances", () => {
  it("ends the newest row at the current balance and walks back through the deltas", () => {
    const rows = [{ delta: -1 }, { delta: 30 }, { delta: -1 }, { delta: 3 }];
    expect(withBalances(rows, 31).map((r) => r.balanceAfter)).toEqual([31, 32, 2, 3]);
  });

  it("is empty for no rows, and leaves the rows' own fields alone", () => {
    expect(withBalances([], 5)).toEqual([]);
    expect(withBalances([{ delta: 2, reason: "ADMIN" }], 7)).toEqual([{ delta: 2, reason: "ADMIN", balanceAfter: 7 }]);
  });

  it("treats a free re-run (delta 0) as no change", () => {
    expect(withBalances([{ delta: 0 }, { delta: -1 }], 4).map((r) => r.balanceAfter)).toEqual([4, 4]);
  });
});

describe("orderNumber", () => {
  it("pads to six digits", () => {
    expect(orderNumber(7)).toBe("FB-000007");
    expect(orderNumber(123456)).toBe("FB-123456");
    expect(orderNumber(1234567)).toBe("FB-1234567");
  });
});

describe("statusAfterRefund", () => {
  it("is partial until everything is given back", () => {
    expect(statusAfterRefund(2900, 1450)).toBe("PARTIALLY_REFUNDED");
    expect(statusAfterRefund(2900, 2900)).toBe("REFUNDED");
    expect(statusAfterRefund(2900, 3000)).toBe("REFUNDED");
    expect(statusAfterRefund(0, 0)).toBe("REFUNDED"); // a payment recorded without an amount cannot be "partial"
  });

  it("knows its statuses", () => {
    expect(isPaymentStatus("PAID")).toBe(true);
    expect(isPaymentStatus("paid")).toBe(false);
    expect(isPaymentStatus("DISPUTED")).toBe(true);
  });
});

describe("lowCreditLevel", () => {
  it("warns at 5, 2 and 0", () => {
    expect([30, 6, 5, 3, 2, 1, 0, -1].map(lowCreditLevel)).toEqual(["ok", "ok", "low", "low", "critical", "critical", "empty", "empty"]);
  });
});

describe("refundWindowOpen", () => {
  const paid = new Date("2026-12-01T12:00:00Z");
  it("is open for 14 days from payment", () => {
    expect(refundWindowOpen(paid, new Date("2026-12-15T12:00:00Z"))).toBe(true);
    expect(refundWindowOpen(paid, new Date("2026-12-15T12:00:01Z"))).toBe(false);
    expect(refundWindowOpen(paid, new Date("2026-12-02T00:00:00Z"))).toBe(true);
  });
});

describe("formatMinor", () => {
  it("formats cents in the customer's currency and language", () => {
    expect(formatMinor(1700, "eur", "en-US")).toBe("€17.00");
    expect(formatMinor(1700, "eur", "lt-LT")).toMatch(/17,00\s?€/);
    expect(formatMinor(503, "EUR", "en-US")).toBe("€5.03");
  });

  it("falls back to the code for a currency it cannot format", () => {
    expect(formatMinor(1250, "xx", "en-US")).toBe("12.50 XX");
  });
});
