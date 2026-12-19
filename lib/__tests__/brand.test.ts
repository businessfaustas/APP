import { describe, expect, it } from "vitest";

import { LOGO_ASPECT, LOGO_COLORS, LOGO_DOT, LOGO_LETTERS, LOGO_VIEWBOX } from "@/components/brand-art";

import { BRAND_NAME } from "../brand";

describe("brand", () => {
  it("has a name", () => {
    expect(BRAND_NAME).toMatch(/^[A-Z][A-Za-z0-9]+$/);
  });

  it("ships well-formed logo artwork", () => {
    const [x, y, w, h] = LOGO_VIEWBOX.split(" ").map(Number);
    expect([x, y, w, h].every(Number.isFinite)).toBe(true);
    expect(LOGO_ASPECT).toBeCloseTo(w! / h!, 2);
    for (const d of [LOGO_LETTERS]) {
      expect(d).toMatch(/^M[\d.\- C L Z M]+$/); // only move, curve, line and close commands
      const nums = d.match(/-?\d*\.?\d+/g)!.map(Number);
      expect(nums.every(Number.isFinite)).toBe(true);
      expect(nums.length % 2).toBe(0); // x/y pairs
      // every point falls inside the viewBox, give or take the curve handles (which can sit outside the shape)
      for (let i = 0; i < nums.length; i += 2) {
        expect(nums[i]!).toBeGreaterThan(x! - 6);
        expect(nums[i]!).toBeLessThan(x! + w! + 6);
        expect(nums[i + 1]!).toBeGreaterThan(y! - 6);
        expect(nums[i + 1]!).toBeLessThan(y! + h! + 6);
      }
    }
  });
  it("keeps the dot of the i inside the artwork, level with the top, and not part of the letters", () => {
    const [, , w, h] = LOGO_VIEWBOX.split(" ").map(Number);
    const { cx, cy, r } = LOGO_DOT;
    expect(cx - r).toBeGreaterThanOrEqual(0);
    expect(cx + r).toBeLessThanOrEqual(w!);
    expect(cy - r).toBeCloseTo(0, 1); // top level with the tall letters
    expect(cy + r).toBeLessThan(h!);
    // the letters are 11 shapes (the dot would make a 12th), so it can have its own colour
    expect(LOGO_LETTERS.match(/M/g)).toHaveLength(11);
  });

  it("has the three colourings from the brand sheet: orange dot except on the orange tile", () => {
    expect(LOGO_COLORS.onDark).toEqual({ letters: "#f3f2ee", dot: "#ff5a1f", background: "#111111" });
    expect(LOGO_COLORS.onLight).toEqual({ letters: "#111111", dot: "#ff5a1f", background: "#e6e5e1" });
    expect(LOGO_COLORS.onOrange).toEqual({ letters: "#111111", dot: "#f3f2ee", background: "#ff5a1f" });
  });
});
