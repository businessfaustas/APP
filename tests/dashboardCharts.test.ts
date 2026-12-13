import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AreaChart, Donut, ScoreGauge, scoreColor } from "@/components/dashboard/charts";

const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, label: `Dec ${i + 1}`, count: i % 4 }));

describe("dashboard charts", () => {
  it("colours a deal score like the verdict thresholds", () => {
    expect(scoreColor(70)).toBe("var(--go)");
    expect(scoreColor(69)).toBe("var(--caution)");
    expect(scoreColor(40)).toBe("var(--caution)");
    expect(scoreColor(39)).toBe("var(--stop)");
    expect(scoreColor(null)).toBe("var(--muted-foreground)");
  });

  it("draws the score dial with the number, a label, and no arc when there is no score", () => {
    const html = renderToStaticMarkup(createElement(ScoreGauge, { value: 62, label: "Avg deal score", sub: "Across finished reports" }));
    expect(html).toContain("62");
    expect(html).toContain('aria-label="Avg deal score: 62"');
    expect(html).toContain("Across finished reports");
    const none = renderToStaticMarkup(createElement(ScoreGauge, { value: null, label: "Avg deal score" }));
    expect(none).toContain("—");
    expect(none).not.toContain("stroke-dasharray");
  });

  it("draws the activity curve with a button for every day, each named with its figure", () => {
    const html = renderToStaticMarkup(
      createElement(AreaChart, { days, ariaLabel: "Analyses in the last 14 days", valueLabel: (n: number) => `${n} analyses` }),
    );
    expect(html.match(/<button/g)).toHaveLength(14);
    expect(html).toContain('aria-label="Dec 1: 0 analyses"');
    expect(html).toContain('aria-label="Dec 4: 3 analyses"');
    expect(html).toContain("<path");
  });

  it("draws an empty period as a flat line instead of failing", () => {
    const flat = days.map((d) => ({ ...d, count: 0 }));
    expect(() => renderToStaticMarkup(createElement(AreaChart, { days: flat, ariaLabel: "x", valueLabel: (n: number) => String(n) }))).not.toThrow();
  });

  it("draws one ring segment per verdict that has reports, and the total in the middle", () => {
    const html = renderToStaticMarkup(
      createElement(Donut, {
        slices: [
          { key: "GO", label: "GO", value: 90, color: "var(--go)" },
          { key: "BE_CAUTIOUS", label: "BE CAUTIOUS", value: 23, color: "var(--caution)" },
          { key: "WALK_AWAY", label: "WALK AWAY", value: 0, color: "var(--stop)" },
        ],
        total: 113,
        totalLabel: "Reports",
        ariaLabel: "Verdict mix",
      }),
    );
    expect(html).toContain("113");
    expect(html).toContain("var(--go)");
    expect(html).toContain("var(--caution)");
    expect(html).not.toContain('stroke="var(--stop)"');
  });
});
