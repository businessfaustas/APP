import { describe, expect, it } from "vitest";

import { mapPool } from "../pool";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

describe("mapPool", () => {
  it("keeps the results in the order of the items", async () => {
    const out = await mapPool([30, 5, 15], 3, async (ms, i) => {
      await sleep(ms);
      return i;
    });
    expect(out).toEqual([0, 1, 2]);
  });

  it("never runs more than the limit at once", async () => {
    let live = 0;
    let peak = 0;
    await mapPool(
      Array.from({ length: 12 }, (_, i) => i),
      4,
      async () => {
        live++;
        peak = Math.max(peak, live);
        await sleep(5);
        live--;
      },
    );
    expect(peak).toBe(4);
  });

  it("starts nothing new once the deadline has passed", async () => {
    const started: number[] = [];
    const out = await mapPool(
      [0, 1, 2, 3, 4, 5],
      2,
      async (n) => {
        started.push(n);
        await sleep(30);
        return n;
      },
      { deadline: Date.now() + 40 },
    );
    expect(started.length).toBeLessThan(6);
    expect(out.slice(started.length).every((v) => v === undefined)).toBe(true);
  });

  it("copes with no items", async () => {
    expect(await mapPool([], 4, async () => 1)).toEqual([]);
  });
});
