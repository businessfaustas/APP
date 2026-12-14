import { describe, expect, it } from "vitest";

import { dealPnl, journalSummary, type JournalNumbers } from "@/lib/journal";

const base: JournalNumbers = {
  estimatedRepair: 4865,
  estimatedProfit: 2518,
  purchasePrice: 2900,
  auctionFeesActual: 700,
  transportActual: 360,
  partsActual: 2300,
  laborActual: 2000,
  otherCostsActual: 500,
  salePrice: 12000,
};

describe("deal journal", () => {
  it("computes profit, ROI and repair error", () => {
    const p = dealPnl(base);
    expect(p.totalCost).toBe(8760);
    expect(p.profit).toBe(3240);
    expect(p.roiBps).toBe(3699);
    expect(p.actualRepair).toBe(4300);
    expect(p.repairErrorBps).toBe(-1161);
    expect(p.sold).toBe(true);
  });

  it("unsold deals have no profit", () => {
    const p = dealPnl({ ...base, salePrice: null, partsActual: null, laborActual: null });
    expect(p.profit).toBeNull();
    expect(p.actualRepair).toBeNull();
    expect(p.repairErrorBps).toBeNull();
  });

  it("summarizes", () => {
    const s = journalSummary([base, { ...base, salePrice: 9000, partsActual: 3500 }, { ...base, salePrice: null }]);
    expect(s.deals).toBe(3);
    expect(s.sold).toBe(2);
    expect(s.totalProfit).toBe(3240 + (9000 - 9960));
    expect(s.medianRepairErrorBps).toBe(1161);
    expect(journalSummary([]).avgRoiBps).toBeNull();
  });

  it("compares the forecast resale, profit and max bid with what happened", () => {
    const withForecast = { ...base, estimatedResale: 10000, estimatedMaxBid: 3100 };
    const p = dealPnl(withForecast);
    expect(p.resaleErrorBps).toBe(2000); // sold for 12,000 against a forecast of 10,000
    expect(p.profitGap).toBe(3240 - 2518);
    expect(p.overMaxBid).toBe(-200); // paid 2,900 against a max of 3,100

    const over = dealPnl({ ...withForecast, purchasePrice: 3500 });
    expect(over.overMaxBid).toBe(400);
  });

  it("leaves forecasts it can't check as nothing, and older entries without a forecast still work", () => {
    const old = dealPnl(base);
    expect(old.resaleErrorBps).toBeNull();
    expect(old.overMaxBid).toBeNull();
    expect(dealPnl({ ...base, estimatedResale: 10000, salePrice: null }).resaleErrorBps).toBeNull();
  });

  it("summarizes how far off the forecasts were", () => {
    const a = { ...base, estimatedResale: 10000, estimatedMaxBid: 3100 };
    const b = { ...base, estimatedResale: 13000, estimatedMaxBid: 2500, salePrice: 9000 };
    const s = journalSummary([a, b, base]);
    expect(s.resaleChecked).toBe(2);
    expect(s.medianResaleErrorBps).toBe(Math.round((2000 + 3077) / 2));
    expect(s.avgResaleBiasBps).toBe(Math.round((2000 - 3077) / 2));
    expect(s.bidChecked).toBe(2);
    expect(s.withinMaxBid).toBe(1);
    expect(s.repairChecked).toBe(3);
    expect(journalSummary([base]).resaleChecked).toBe(0);
    expect(journalSummary([]).medianResaleErrorBps).toBeNull();
  });
});
