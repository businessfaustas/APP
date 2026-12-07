import { describe, expect, it } from "vitest";

import { rulerLayout, tickLabel } from "../ruler";

describe("the landing price ruler", () => {
  it("lays out the reference lot (max $3,100, break-even $5,500) on a $0 to $6k axis", () => {
    const r = rulerLayout(3100, 5500);
    expect(r.scale).toBe(6000);
    expect(r.ticks).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000]);
    expect(r.maxBidPct).toBe(51.7);
    expect(r.breakEvenPct).toBe(91.7);
  });

  it("keeps a handful of marks whatever the amounts, and always runs past the last one", () => {
    const cases: [number | null, number | null][] = [
      [300, 900],
      [12_000, 30_000],
      [250, null],
      [null, 8_000],
      [null, null],
      [1_000_000, 2_000_000],
    ];
    for (const [max, even] of cases) {
      const r = rulerLayout(max, even);
      expect(r.ticks.length).toBeLessThanOrEqual(9);
      expect(r.ticks[0]).toBe(0);
      expect(r.ticks[r.ticks.length - 1]).toBe(r.scale);
      for (const v of [max, even]) if (v) expect(r.scale).toBeGreaterThan(v);
    }
  });

  it("leaves out what it does not know", () => {
    expect(rulerLayout(null, 5500)).toMatchObject({ maxBidPct: null, breakEvenPct: 91.7 });
    expect(rulerLayout(3100, null)).toMatchObject({ maxBidPct: expect.any(Number), breakEvenPct: null });
    expect(rulerLayout(0, 0)).toMatchObject({ maxBidPct: null, breakEvenPct: null });
  });

  it("labels the marks short", () => {
    expect(tickLabel(0)).toBe("$0");
    expect(tickLabel(3000)).toBe("$3k");
    expect(tickLabel(2500)).toBe("$2.5k");
    expect(tickLabel(500)).toBe("$500");
  });
});
