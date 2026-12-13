"use client";

/**
 * The dashboard's figures, drawn as plain SVG so they stay crisp, follow the theme tokens and animate with the shared motion classes
 * (a line that draws itself, a dial that sweeps up to the value). No chart library: there are only three shapes and each one has to
 * read well in light and dark and with the animation switched off.
 */
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

export interface Day {
  date: string;
  label: string;
  count: number;
}

/** A smooth curve through the points (Catmull-Rom turned into Béziers), kept inside the plot so a zero never dips below the floor. */
function smoothPath(pts: { x: number; y: number }[], top: number, bottom: number): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;
  const clampY = (y: number) => Math.min(bottom, Math.max(top, y));
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const W = 600;
const H = 200;
const PAD = { top: 22, bottom: 10, side: 6 };

/** One value per day as a glowing curve over a soft fill. Hover (or Tab to) a day for its figure. */
export function AreaChart({ days, ariaLabel, valueLabel }: { days: Day[]; ariaLabel: string; valueLabel: (n: number) => string }) {
  const id = useId().replace(/:/g, "");
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(2, ...days.map((d) => d.count));
  const n = days.length;
  const x = (i: number) => PAD.side + (i / Math.max(1, n - 1)) * (W - PAD.side * 2);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const pts = days.map((d, i) => ({ x: x(i), y: y(d.count) }));
  const line = smoothPath(pts, PAD.top, H - PAD.bottom);
  const area = pts.length > 1 ? `${line} L ${pts.at(-1)!.x} ${H} L ${pts[0]!.x} ${H} Z` : "";
  const labelAt = [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1];
  const a = active === null ? null : days[active];
  const ap = active === null ? null : pts[active];
  return (
    <figure aria-label={ariaLabel} className="space-y-2">
      <div className="relative h-44 w-full" onMouseLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--brand-2)" />
              <stop offset="55%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--violet)" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1="0"
              x2={W}
              y1={PAD.top + f * (H - PAD.top - PAD.bottom)}
              y2={PAD.top + f * (H - PAD.top - PAD.bottom)}
              stroke="var(--chart-grid)"
              strokeDasharray="3 6"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {area && <path d={area} fill={`url(#${id}f)`} className="fade-in" />}
          <path
            d={line}
            fill="none"
            stroke={`url(#${id}l)`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            strokeDasharray="1 1"
            className="sweep"
            style={{ filter: "drop-shadow(0 4px 10px color-mix(in oklab, var(--brand) 55%, transparent))" }}
          />
          {ap && (
            <line
              x1={ap.x}
              x2={ap.x}
              y1={PAD.top - 8}
              y2={H}
              stroke="var(--primary)"
              strokeOpacity="0.45"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {/* the dot on the hovered day, and its tooltip (HTML, so the text is not stretched with the curve) */}
        {ap && a && (
          <>
            <span
              aria-hidden="true"
              className="bg-background border-primary absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_25%,transparent)]"
              style={{ left: `${(ap.x / W) * 100}%`, top: `${(ap.y / H) * 100}%` }}
            />
            <span
              aria-hidden="true"
              className="bg-popover text-popover-foreground pointer-events-none absolute -translate-x-1/2 rounded-xl border px-3 py-1.5 text-xs whitespace-nowrap shadow-lg"
              style={{
                left: `${Math.min(88, Math.max(12, (ap.x / W) * 100))}%`,
                top: `${Math.max(0, (ap.y / H) * 100 - 26)}%`,
              }}
            >
              <span className="text-muted-foreground block">{a.label}</span>
              <span className="display text-base">{valueLabel(a.count)}</span>
            </span>
          </>
        )}
        {/* one invisible target per day, for the mouse, touch and the keyboard */}
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${d.label}: ${valueLabel(d.count)}`}
              className="h-full flex-1 cursor-crosshair outline-none"
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          ))}
        </div>
      </div>
      <div className="text-muted-foreground flex justify-between text-[11px]">
        {labelAt.map((i, k) => (
          <span key={k}>{days[i]?.label}</span>
        ))}
      </div>
    </figure>
  );
}

/** A small curve with no axes, for the corner of a figure tile. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, "");
  const max = Math.max(1, ...values);
  const w = 120;
  const h = 40;
  const pts = values.map((v, i) => ({ x: (i / Math.max(1, values.length - 1)) * w, y: 4 + (1 - v / max) * (h - 8) }));
  const line = smoothPath(pts, 3, h - 3);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" className={cn("h-10 w-28 overflow-visible", className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.4" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {pts.length > 1 && <path d={`${line} L ${w} ${h} L 0 ${h} Z`} fill={`url(#${id})`} />}
      <path
        d={line}
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        strokeDasharray="1 1"
        className="sweep"
      />
    </svg>
  );
}

/** What colour a deal score is: green from 70, amber from 40, red below (the same thresholds as the verdict). */
export function scoreColor(score: number | null): string {
  if (score === null) return "var(--muted-foreground)";
  return score >= 70 ? "var(--go)" : score >= 40 ? "var(--caution)" : "var(--stop)";
}

const TICKS = 41;

/** Coordinates rounded to two places: Math.cos/sin can differ in the last digit between Node and the browser, which would be a hydration mismatch. */
const pos = (n: number) => Math.round(n * 100) / 100;

/** A half-circle dial with a notch scale around it, lit up to the value; the number sits in the middle. */
export function ScoreGauge({ value, label, sub, size = "lg" }: { value: number | null; label: string; sub?: string; size?: "md" | "lg" }) {
  const color = scoreColor(value);
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const cx = 100;
  const cy = 100;
  const r = 78;
  const lit = Math.round((v / 100) * (TICKS - 1));
  return (
    <figure className="flex flex-col items-center" aria-label={`${label}: ${value ?? "—"}`}>
      <div className={cn("relative w-full", size === "lg" ? "max-w-[17rem]" : "max-w-[13rem]")}>
        <svg viewBox="0 0 200 112" className="w-full overflow-visible" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, i) => {
            const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
            const long = i % 10 === 0;
            const r1 = r + 9;
            const r2 = r + (long ? 19 : 14);
            return (
              <line
                key={i}
                x1={pos(cx + Math.cos(a) * r1)}
                y1={pos(cy - Math.sin(a) * r1)}
                x2={pos(cx + Math.cos(a) * r2)}
                y2={pos(cy - Math.sin(a) * r2)}
                stroke={i <= lit && value !== null ? color : "var(--foreground)"}
                strokeOpacity={i <= lit && value !== null ? 1 : 0.16}
                strokeWidth={long ? 2.2 : 1.4}
                strokeLinecap="round"
              />
            );
          })}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="var(--foreground)"
            strokeOpacity="0.1"
            strokeWidth="11"
            strokeLinecap="round"
          />
          {value !== null && (
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke={color}
              strokeWidth="11"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.max(v, 0.5)} 100`}
              className="sweep"
              style={{ filter: `drop-shadow(0 0 7px ${color})` }}
            />
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
          <span className={cn("display", size === "lg" ? "text-[3.4rem]" : "text-[2.6rem]")}>{value ?? "—"}</span>
        </div>
      </div>
      <figcaption className="mt-2 text-center">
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

/** The split of a whole into parts as a ring with a small gap between the parts; the total in the middle. */
export function Donut({ slices, total, totalLabel, ariaLabel }: { slices: Slice[]; total: number; totalLabel: string; ariaLabel: string }) {
  const sum = slices.reduce((a, s) => a + s.value, 0) || 1;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 1.6 : 0;
  const lens = slices.map((sl) => (sl.value / sum) * 100);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <figure aria-label={ariaLabel} className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r="46" fill="none" stroke="var(--foreground)" strokeOpacity="0.08" strokeWidth="13" />
        {slices.map((s, i) => {
          const len = lens[i]!;
          const start = starts[i]!;
          const seg = (
            <circle
              key={s.key}
              cx="60"
              cy="60"
              r="46"
              fill="none"
              stroke={s.color}
              strokeWidth="13"
              pathLength={100}
              strokeDasharray={`${Math.max(len - gap, 0.01)} 100`}
              strokeDashoffset={-start}
              className="sweep"
              style={{ animationDelay: `${150 + i * 120}ms`, filter: `drop-shadow(0 0 5px color-mix(in oklab, ${s.color} 60%, transparent))` }}
            />
          );
          return s.value > 0 ? seg : null;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-[2.2rem]">{total}</span>
        <span className="text-muted-foreground text-[11px]">{totalLabel}</span>
      </div>
    </figure>
  );
}
