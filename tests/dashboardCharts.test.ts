import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DotColumns, ScoreGauge, SegmentBar, scoreColor, scoreFill } from "@/components/dashboard/charts";

const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, label: `Dec ${i + 1}`, count: i % 4 }));

describe("dashboard charts", () => {
  it("colours a deal score like the verdict thresholds", () => {
    expect(scoreColor(70)).toBe("var(--go)");
    expect(scoreColor(69)).toBe("var(--caution)");
    expect(scoreColor(40)).toBe("var(--caution)");
    expect(scoreColor(39)).toBe("var(--stop)");
    expect(scoreColor(null)).toBe("var(--muted-foreground)");
  });

  it("fills a score with the verdict colours", () => {
    expect(scoreFill(80)).toBe("var(--go-fill)");
    expect(scoreFill(55)).toBe("var(--caution-fill)");
    expect(scoreFill(10)).toBe("var(--stop-fill)");
  });

  it("draws the score ring with the number and a label, lit up to the score, and unlit with no score", () => {
    const html = renderToStaticMarkup(createElement(ScoreGauge, { value: 62, label: "Avg deal score", sub: "Across finished reports" }));
    expect(html).toContain("62");
    expect(html).toContain('aria-label="Avg deal score: 62"');
    expect(html).toContain("Across finished reports");
    expect(html).toContain("var(--caution-fill)");
    const none = renderToStaticMarkup(createElement(ScoreGauge, { value: null, label: "Avg deal score" }));
    expect(none).toContain("—");
    expect(none).not.toContain("-fill)");
  });

  it("draws a column of dots for every day, each named with its figure, filled in proportion", () => {
    const html = renderToStaticMarkup(
      createElement(DotColumns, { days, ariaLabel: "Analyses in the last 14 days", valueLabel: (n: number) => `${n} analyses` }),
    );
    expect(html.match(/<button/g)).toHaveLength(14);
    expect(html).toContain('aria-label="Dec 1: 0 analyses"');
    expect(html).toContain('aria-label="Dec 4: 3 analyses"');
    // the busiest day (3 of 3) has all 6 dots lit; a day with 0 has none
    const busiest = html.split("<button").find((b) => b.includes("Dec 4:"))!;
    expect(busiest.match(/bg-brand/g)).toHaveLength(6);
    const empty = html.split("<button").find((b) => b.includes("Dec 1:"))!;
    expect(empty.match(/bg-brand/g)).toBeNull();
  });

  it("draws an empty period as grey dots instead of failing", () => {
    const flat = days.map((d) => ({ ...d, count: 0 }));
    expect(() => renderToStaticMarkup(createElement(DotColumns, { days: flat, ariaLabel: "x", valueLabel: (n: number) => String(n) }))).not.toThrow();
  });

  it("cuts a whole into a segment per part that has something in it", () => {
    const html = renderToStaticMarkup(
      createElement(SegmentBar, {
        slices: [
          { key: "GO", label: "GO", value: 90, color: "var(--go-fill)" },
          { key: "BE_CAUTIOUS", label: "BE CAUTIOUS", value: 23, color: "var(--caution-fill)" },
          { key: "WALK_AWAY", label: "WALK AWAY", value: 0, color: "var(--stop-fill)" },
        ],
        ariaLabel: "Verdict mix",
      }),
    );
    expect(html).toContain("var(--go-fill)");
    expect(html).toContain("var(--caution-fill)");
    expect(html).not.toContain("var(--stop-fill)");
  });
});
