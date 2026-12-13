"use client";

/**
 * The dashboard's figures, drawn the way an instrument panel would: columns of dots, a ring of ticks and a bar cut into segments.
 * Plain HTML and SVG (no chart library), flat colours only (the orange accent, the verdict colours and the tile's own ink), so they read the
 * same on a black tile, a white tile and an orange one.
 */
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface Day {
  date: string;
  label: string;
  count: number;
}

/**
 * One column of dots per day, filled from the bottom in proportion to the day's count: a day with nothing in it is a row of grey
 * dots, the busiest day is full. Hover, touch or Tab to a day for its figure.
 */
export function DotColumns({
  days,
  ariaLabel,
  valueLabel,
  rows = 6,
  compact = false,
  className,
}: {
  days: Day[];
  ariaLabel: string;
  valueLabel: (n: number) => string;
  rows?: number;
  compact?: boolean;
  className?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.count));
  const a = active === null ? null : days[active];
  const labelAt = [0, Math.round((days.length - 1) / 2), days.length - 1];
  return (
    <figure aria-label={ariaLabel} className={cn("space-y-3", className)}>
      <div className="relative" onMouseLeave={() => setActive(null)}>
        <div className={cn("flex items-end justify-between", compact ? "gap-[3px]" : "gap-1.5 sm:gap-2")}>
          {days.map((d, i) => {
            const lit = d.count === 0 ? 0 : Math.max(1, Math.round((d.count / max) * rows));
            return (
              <button
                key={d.date}
                type="button"
                aria-label={`${d.label}: ${valueLabel(d.count)}`}
                onMouseEnter={() => !compact && setActive(i)}
                onFocus={() => !compact && setActive(i)}
                onBlur={() => setActive(null)}
                tabIndex={compact ? -1 : 0}
                className={cn(
                  "rise flex flex-1 flex-col-reverse items-center outline-none",
                  compact ? "gap-[3px]" : "focus-visible:ring-ring gap-1.5 rounded-full focus-visible:ring-2 sm:gap-2",
                )}
                style={{ ["--i" as string]: i * 0.35 }}
              >
                {Array.from({ length: rows }, (_, r) => (
                  <span
                    key={r}
                    className={cn(
                      "aspect-square w-full rounded-full",
                      compact ? "max-w-[0.55rem]" : "max-w-[0.95rem]",
                      r < lit ? "bg-brand" : "bg-foreground/[0.12]",
                    )}
                  />
                ))}
              </button>
            );
          })}
        </div>
        {a && (
          <span
            aria-hidden="true"
            className="bg-foreground text-background pointer-events-none absolute -top-11 z-10 -translate-x-1/2 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap"
            style={{ left: `${Math.min(88, Math.max(12, (((active ?? 0) + 0.5) / days.length) * 100))}%` }}
          >
            {a.label} · {valueLabel(a.count)}
          </span>
        )}
      </div>
      {!compact && (
        <div className="text-muted-foreground flex justify-between text-[11px]">
          {labelAt.map((i, k) => (
            <span key={k}>{days[i]?.label}</span>
          ))}
        </div>
      )}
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

const TICKS = 48;
const START = 150; // degrees, clockwise from 12 o'clock: the ring opens at the bottom
const SWEEP = 240;

/** Coordinates rounded to two places: Math.cos/sin can differ in the last digit between Node and the browser, which is a hydration mismatch. */
const pos = (n: number) => Math.round(n * 100) / 100;

/** A ring of ticks, lit up to the value in the verdict's colour, with the number in the middle. */
export function ScoreGauge({ value, label, sub, size = "lg" }: { value: number | null; label: string; sub?: string; size?: "md" | "lg" }) {
  const fill = scoreFill(value);
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const lit = value === null ? -1 : Math.round((v / 100) * (TICKS - 1));
  return (
    <figure className="flex flex-col items-center" aria-label={`${label}: ${value ?? "—"}`}>
      <div className={cn("relative aspect-square w-full", size === "lg" ? "max-w-[15rem]" : "max-w-[11.5rem]")}>
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, i) => {
            const deg = START + (i / (TICKS - 1)) * SWEEP;
            const rad = (deg * Math.PI) / 180;
            const long = i % 8 === 0 || i === TICKS - 1;
            const r1 = long ? 70 : 76;
            const r2 = 92;
            const on = i <= lit;
            return (
              <line
                key={i}
                x1={pos(100 + Math.sin(rad) * r1)}
                y1={pos(100 - Math.cos(rad) * r1)}
                x2={pos(100 + Math.sin(rad) * r2)}
                y2={pos(100 - Math.cos(rad) * r2)}
                stroke={on ? fill : "currentColor"}
                strokeOpacity={on ? 1 : 0.17}
                strokeWidth={long ? 3.2 : 2.4}
                strokeLinecap="round"
                className={on ? "fade-in" : undefined}
                style={on ? { animationDelay: `${i * 14}ms` } : undefined}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <span className={cn("display", size === "lg" ? "text-[4rem]" : "text-[3rem]")}>{value ?? "—"}</span>
          <span className="text-muted-foreground -mt-0.5 text-xs">/100</span>
        </div>
      </div>
      <figcaption className="mt-1 text-center">
        <div className="text-sm font-medium">{label}</div>
        {sub && <div className="text-muted-foreground text-xs">{sub}</div>}
      </figcaption>
    </figure>
  );
}

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** A whole cut into parts in proportion, with a gap between them: one thick pill-ended bar. */
export function SegmentBar({ slices, ariaLabel, className }: { slices: Slice[]; ariaLabel: string; className?: string }) {
  const shown = slices.filter((s) => s.value > 0);
  return (
    <div role="img" aria-label={ariaLabel} className={cn("flex h-5 w-full gap-1", className)}>
      {shown.map((s, i) => (
        <span
          key={s.key}
          className="grow-x block rounded-full"
          style={{ flexGrow: s.value, flexBasis: 0, minWidth: "0.75rem", background: s.color, ["--i" as string]: i }}
        />
      ))}
    </div>
  );
}
