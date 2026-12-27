"use client";

/**
 * The dashboard's figures, drawn the way an instrument panel would: bars in their grooves and an arc of solid segments.
 * Plain HTML and SVG (no chart library). Orange is the measured value; the verdict colours are only used for verdicts.
 */
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface Day {
  date: string;
  label: string;
  count: number;
}

/**
 * One bar per day in its own groove: the busiest day fills the groove, a day with nothing in it leaves it empty.
 * The busiest day carries its figure; hover, touch or Tab to another day for its own.
 */
export function DayBars({ days, ariaLabel, valueLabel, className }: { days: Day[]; ariaLabel: string; valueLabel: (n: number) => string; className?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.count));
  const peak = days.reduce((best, d, i) => (d.count > 0 && d.count >= (days[best]?.count ?? 0) ? i : best), -1);
  const shown = active ?? peak;
  const a = shown < 0 ? null : days[shown];
  const labelAt = [0, Math.round((days.length - 1) / 2), days.length - 1];
  return (
    <figure aria-label={ariaLabel} className={cn("flex flex-col gap-3", className)}>
      <div className="relative min-h-36 flex-1" onMouseLeave={() => setActive(null)}>
        <div className="absolute inset-0 flex justify-between gap-1 sm:gap-2">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${d.label}: ${valueLabel(d.count)}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="focus-visible:ring-ring relative h-full flex-1 cursor-default rounded-full outline-none focus-visible:ring-2"
            >
              <span className={cn("screen-in absolute inset-y-0 left-1/2 w-full max-w-7 -translate-x-1/2 overflow-hidden rounded-full")}>
                {d.count > 0 && (
                  <span
                    className="grow-y bg-brand absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-[#c93a08] to-[#ff7d42] transition-opacity"
                    style={{ height: `${Math.max(12, (d.count / max) * 100)}%`, ["--i" as string]: i, opacity: shown === i ? 1 : 0.62 }}
                  />
                )}
              </span>
            </button>
          ))}
        </div>
        {a && (
          <span
            aria-hidden="true"
            className={cn(
              "bg-foreground text-background pointer-events-none absolute -top-9 z-10 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap",
              // the first and last few days keep their label inside the tile
              shown < 3 ? "" : shown > days.length - 4 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: `${((shown + (shown < 3 ? 0 : shown > days.length - 4 ? 1 : 0.5)) / days.length) * 100}%` }}
          >
            {a.label} · {valueLabel(a.count)}
          </span>
        )}
      </div>
      <div className="text-muted-foreground flex justify-between text-[11px]">
        {labelAt.map((i, k) => (
          <span key={k}>{days[i]?.label}</span>
        ))}
      </div>
    </figure>
  );
}

/** The fill colour of a deal score: green from 70, amber from 40, red below (the thresholds of the verdict). */
export function scoreFill(score: number | null): string {
  if (score === null) return "var(--muted-foreground)";
  return score >= 70 ? "var(--go-fill)" : score >= 40 ? "var(--caution-fill)" : "var(--stop-fill)";
}

/** The text colour of a deal score (it reads on both white and black tiles). */
export function scoreColor(score: number | null): string {
  if (score === null) return "var(--muted-foreground)";
  return score >= 70 ? "var(--go)" : score >= 40 ? "var(--caution)" : "var(--stop)";
}

const SEGMENTS = 15;
const GAP = 2.4; // degrees between two segments
const R_IN = 60;
const R_OUT = 92;

/** Coordinates rounded to two places: Math.cos/sin can differ in the last digit between Node and the browser, which is a hydration mismatch. */
const pos = (n: number) => Math.round(n * 100) / 100;

/** One segment of the arc: 0 is the left end, SEGMENTS - 1 the right end. Its corners are rounded by the stroke drawn in the same colour. */
function segmentPath(i: number): string {
  const each = 180 / SEGMENTS;
  const from = ((180 + i * each + GAP / 2) * Math.PI) / 180;
  const to = ((180 + (i + 1) * each - GAP / 2) * Math.PI) / 180;
  const at = (r: number, a: number) => `${pos(100 + Math.cos(a) * r)} ${pos(98 + Math.sin(a) * r)}`;
  // the inner edge is a little shorter, so the gaps stay the same width from the inside out
  const pinch = 0.012;
  return `M${at(R_IN, from + pinch)}L${at(R_OUT, from)}A${R_OUT} ${R_OUT} 0 0 1 ${at(R_OUT, to)}L${at(R_IN, to - pinch)}A${R_IN} ${R_IN} 0 0 0 ${at(R_IN, from + pinch)}Z`;
}

/** A half ring of solid segments, lit up to the value (the last one as far as the value reaches into it), with the number under the arc. `titled`: the tile already says what it is. */
export function ScoreGauge({
  value,
  label,
  sub,
  titled = false,
  className,
}: {
  value: number | null;
  label: string;
  sub?: string;
  titled?: boolean;
  className?: string;
}) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const full = (v / 100) * SEGMENTS;
  return (
    <figure className={cn("flex w-full max-w-[19rem] flex-col items-center", className)} aria-label={`${label}: ${value ?? "—"}`}>
      <div className="relative w-full">
        <svg viewBox="0 0 200 104" className="block w-full overflow-visible" aria-hidden="true">
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const d = segmentPath(i);
            const on = Math.max(0, Math.min(1, full - i));
            return (
              <g key={i} strokeWidth={3} strokeLinejoin="round">
                <path d={d} fill="currentColor" stroke="currentColor" opacity={0.08} />
                {on > 0 && (
                  <g opacity={on < 1 ? 0.2 + 0.6 * on : 1}>
                    <path d={d} fill="var(--brand)" stroke="var(--brand)" className="fade-in" style={{ animationDelay: `${i * 45}ms` }} />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex items-baseline justify-center">
          <span className="display text-[3.4rem]">{value ?? "—"}</span>
          <span className="text-muted-foreground ml-1 text-sm">/100</span>
        </div>
      </div>
      {!titled && (
        <figcaption className="mt-3 text-center">
          <div className="text-sm font-medium">{label}</div>
          {sub && <div className="text-muted-foreground text-xs">{sub}</div>}
        </figcaption>
      )}
    </figure>
  );
}
