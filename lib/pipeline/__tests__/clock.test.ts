import { describe, expect, it } from "vitest";

import { runClock } from "../clock";

describe("runClock", () => {
  it("gives a step what it wants while there is plenty of time", () => {
    const c = runClock(270_000, () => 0);
    expect(c.left()).toBe(270_000);
    expect(c.allow(75_000, 60_000)).toBe(75_000);
  });

  it("keeps back what the later steps need", () => {
    let t = 0;
    const c = runClock(270_000, () => t);
    t = 150_000; // 120 s left
    expect(c.allow(230_000, 110_000)).toBe(10_000);
    expect(c.allow(230_000, 110_000, 60_000)).toBe(60_000); // …but never less than is worth trying
  });

  it("gives nothing once the time is used up, and never goes negative", () => {
    let t = 0;
    const c = runClock(270_000, () => t);
    t = 400_000;
    expect(c.left()).toBe(0);
    expect(c.allow(75_000, 60_000)).toBe(0);
  });
});
