import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DayBars, ScoreGauge, scoreColor, scoreFill } from "@/components/dashboard/charts";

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

  it("draws the score arc with the number and a label, lit up to the score, and unlit with no score", () => {
    const html = renderToStaticMarkup(createElement(ScoreGauge, { value: 62, label: "Avg deal score", sub: "Across finished reports" }));
    expect(html).toContain("62");
    expect(html).toContain('aria-label="Avg deal score: 62"');
    expect(html).toContain("Across finished reports");
    // 15 segments, each with its own groove: 62 lights nine in full and the tenth in part
    expect(html.match(/fill="currentColor"/g)).toHaveLength(15);
    expect(html.match(/fill="var\(--brand\)"/g)).toHaveLength(10);
    const none = renderToStaticMarkup(createElement(ScoreGauge, { value: null, label: "Avg deal score" }));
    expect(none).toContain("—");
    expect(none).not.toContain("var(--brand)");
    // on a tile that is already titled the label is only for a screen reader
    expect(renderToStaticMarkup(createElement(ScoreGauge, { value: 62, label: "Avg deal score", titled: true }))).not.toContain("figcaption");
  });

  it("draws a bar for every day, each named with its figure, as high as its share of the busiest day", () => {
    const html = renderToStaticMarkup(createElement(DayBars, { days, ariaLabel: "Analyses in the last 14 days", valueLabel: (n: number) => `${n} analyses` }));
    expect(html.match(/<button/g)).toHaveLength(14);
    expect(html).toContain('aria-label="Dec 1: 0 analyses"');
    expect(html).toContain('aria-label="Dec 4: 3 analyses"');
    const bar = (day: string) => html.split("<button").find((b) => b.includes(`${day}:`))!;
    expect(bar("Dec 4")).toContain("height:100%");
    expect(bar("Dec 1")).not.toContain("height:"); // nothing that day: the groove stays empty
    // the busiest day (the latest one when several tie) carries its figure before anything is touched
    expect(html).toContain("Dec 12 · 3 analyses");
  });

  it("draws an empty period as empty grooves instead of failing", () => {
    const flat = days.map((d) => ({ ...d, count: 0 }));
    const html = renderToStaticMarkup(createElement(DayBars, { days: flat, ariaLabel: "x", valueLabel: (n: number) => `${n} analyses` }));
    expect(html).not.toContain("height:");
    expect(html).not.toContain(" · ");
  });
});
