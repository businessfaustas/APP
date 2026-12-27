"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { TileTitle } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { profitAtBid } from "@/lib/calc/insights";
import type { ScenarioKey } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd, shortUsd } from "@/lib/utils";

import { useReport } from "./report-context";
import { Term } from "./terms";

/** The expected case is the one to read: thick and orange. The two around it are thin and grey, told apart by the dashes as well as the name. */
const SERIES: { key: ScenarioKey; color: string; width: number; dash?: string }[] = [
  { key: "best", color: "rgb(255 255 255 / 0.62)", width: 1.75 },
  { key: "expected", color: "var(--brand)", width: 3 },
  { key: "worst", color: "rgb(255 255 255 / 0.62)", width: 1.75, dash: "2 5" },
];

const H = 340;
const M = { l: 46, r: 8, t: 14, b: 62 };
const STEPS = 60;

/** A round step that gives about `n` ticks over `span`. */
function niceStep(span: number, n: number): number {
  const raw = span / n;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * pow;
}

/**
 * Profit in the best, expected and worst case for every bid, with the safe, max, break-even and current bid marked.
 * Sampled from the same sum the engine uses (`profitAtBid`), so the lines cross zero exactly where the numbers say.
 */
export function BidProfitChart() {
  const { calc, built } = useReport();
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/\W/g, "");
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(Math.max(280, Math.round(el.clientWidth)));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const model = useMemo(() => {
    if (!calc || !built || calc.maxBid === null) return null;
    const maxBid = calc.maxBid;
    const even = calc.breakEvenBid;
    const xMax = Math.max(100, Math.ceil((even !== null && even > maxBid ? even * 1.06 : maxBid * 1.4) / 100) * 100);
    const xs = Array.from({ length: STEPS + 1 }, (_, i) => Math.round((xMax * i) / STEPS));
    const lines = SERIES.map((s) => ({ ...s, ys: xs.map((x) => profitAtBid(built.input, built.settings, calc, s.key, x)) }));
    const all = lines.flatMap((l) => l.ys).concat(0);
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const step = niceStep(Math.max(1, hi - lo), 3);
    const yMin = Math.floor(lo / step) * step;
    const yMax = Math.ceil(hi / step) * step;
    return { xMax, xs, lines, yMin, yMax, step, maxBid, even };
  }, [calc, built]);

  if (!calc || !built || !model) return null;
  const { xMax, xs, lines, yMin, yMax, step, maxBid, even } = model;
  const w = width;
  const pw = w - M.l - M.r;
  const ph = H - M.t - M.b;
  const sx = (x: number) => M.l + (x / xMax) * pw;
  const sy = (y: number) => M.t + (1 - (y - yMin) / Math.max(1, yMax - yMin)) * ph;
  const bid = hover ?? maxBid;
  const at = (key: ScenarioKey) => profitAtBid(built.input, built.settings, calc, key, bid);
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-6; v += step) ticks.push(v);

  const marks = [
    { key: "safe", x: calc.comfortBid, text: t("ov.markSafe", { amount: shortUsd(calc.comfortBid ?? 0) }) },
    { key: "max", x: maxBid, text: t("ov.markMax", { amount: shortUsd(maxBid) }) },
    { key: "even", x: even, text: t("ov.markEven", { amount: shortUsd(even ?? 0) }) },
    {
      key: "now",
      x: built.input.currentBid !== null && built.input.currentBid > 0 ? built.input.currentBid : null,
      text: t("ov.markNow", { amount: shortUsd(built.input.currentBid ?? 0) }),
    },
  ]
    .filter((m): m is typeof m & { x: number } => m.x !== null && m.x >= 0 && m.x <= xMax)
    .sort((a, b) => a.x - b.x);
  // The marks are named under the axis. A label that would run into its neighbour goes one row down; the maximum bid always keeps the first row.
  const rows: { from: number; to: number }[][] = [[], [], []];
  const placed = [...marks]
    .sort((a, b) => Number(b.key === "max") - Number(a.key === "max"))
    .map((m) => {
      const labelW = m.text.length * 6.3 + 6;
      const left = Math.min(Math.max(sx(m.x) - labelW / 2, 2), w - labelW - 2);
      const free = rows.findIndex((r) => r.every((o) => left > o.to + 8 || left + labelW < o.from - 8));
      const row = free === -1 ? 2 : free;
      rows[row]?.push({ from: left, to: left + labelW });
      return { ...m, labelW, left, row };
    });

  const line = (ys: number[]) => xs.map((x, i) => `${i === 0 ? "M" : "L"}${sx(x).toFixed(1)},${sy(ys[i] ?? 0).toFixed(1)}`).join(" ");
  const bestYs = lines.find((l) => l.key === "best")?.ys ?? [];
  const worstYs = lines.find((l) => l.key === "worst")?.ys ?? [];
  const expectedYs = lines.find((l) => l.key === "expected")?.ys ?? [];
  const profitArea = `${line(expectedYs)} L${sx(xMax).toFixed(1)},${sy(0).toFixed(1)} L${sx(0).toFixed(1)},${sy(0).toFixed(1)} Z`;
  const ribbon = `${line(bestYs)} ${xs
    .map((x, i) => [x, worstYs[i] ?? 0] as const)
    .reverse()
    .map(([x, y]) => `L${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    .join(" ")} Z`;

  const pick = (clientX: number, rect: DOMRect) => {
    const x = ((clientX - rect.left - M.l) / pw) * xMax;
    const i = Math.round(Math.min(Math.max(x, 0), xMax) / (xMax / STEPS));
    setHover(xs[i] ?? maxBid);
  };

  return (
    <Card tone="ink" className="rise gap-6 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 1 }} data-testid="bid-chart">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <TileTitle>
          <Term k="cases">{t("ov.chartTitle")}</Term>
        </TileTitle>
        <span className="text-muted-foreground text-xs">
          <span className="hidden pointer-fine:inline">{t("ov.chartHint")}</span>
          <span className="pointer-fine:hidden">{t("ov.chartHintTouch")}</span>
        </span>
      </div>
      <div ref={box} className="relative select-none" style={{ height: H }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={t("ov.chartAria")} className="block overflow-visible">
          <defs>
            <linearGradient id={`${uid}-profit`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={sy(Math.max(...expectedYs, 1))} y2={sy(0)}>
              <stop offset="0" stopColor="var(--brand)" stopOpacity="0.62" />
              <stop offset="1" stopColor="var(--brand)" stopOpacity="0.06" />
            </linearGradient>
            {/* the filled part is profit, so it stops at zero */}
            <clipPath id={`${uid}-above`}>
              <rect x={M.l} y={0} width={pw} height={Math.max(0, sy(0))} />
            </clipPath>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={M.l} x2={w - M.r} y1={sy(v)} y2={sy(v)} stroke="#fff" strokeOpacity={v === 0 ? 0.45 : 0.06} />
              <text
                x={M.l - 10}
                y={sy(v) + 4}
                textAnchor="end"
                className={cn("num text-[11px]", v === 0 ? "fill-foreground font-semibold" : "fill-muted-foreground")}
              >
                {shortUsd(v)}
              </text>
            </g>
          ))}
          <path d={ribbon} fill="#fff" fillOpacity={0.035} />
          <path d={profitArea} fill={`url(#${uid}-profit)`} clipPath={`url(#${uid}-above)`} className="fade-in" style={{ animationDelay: "500ms" }} />
          {/* the lowest row first, so a label always sits on top of the lines that pass it */}
          {[...placed].reverse().map((m) => {
            const main = m.key === "max";
            return (
              <g key={m.key}>
                <line
                  x1={sx(m.x)}
                  x2={sx(m.x)}
                  y1={main ? M.t : H - M.b - 7}
                  y2={H - M.b + 6 + m.row * 16}
                  stroke={main ? "var(--brand)" : "#fff"}
                  strokeOpacity={main ? 0.9 : 0.5}
                  strokeWidth={main ? 1.5 : 1.25}
                />
                <text
                  x={m.left + m.labelW / 2}
                  y={H - M.b + 20 + m.row * 16}
                  textAnchor="middle"
                  // a rim in the tile's colour, so another mark's line never runs through the letters
                  stroke="#1a1a19"
                  strokeWidth={5}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className={cn("num text-[11.5px]", main ? "fill-foreground font-semibold" : "fill-muted-foreground")}
                >
                  {m.text}
                </text>
              </g>
            );
          })}
          {lines.map((l) =>
            l.dash ? (
              // a dashed line cannot be drawn in by its dash, so it fades in
              <path
                key={l.key}
                className="fade-in"
                d={line(l.ys)}
                fill="none"
                stroke={l.color}
                strokeWidth={l.width}
                strokeLinecap="round"
                strokeDasharray={l.dash}
                style={{ animationDelay: "700ms" }}
              />
            ) : (
              <path
                key={l.key}
                className="draw"
                pathLength={1}
                d={line(l.ys)}
                fill="none"
                stroke={l.color}
                strokeWidth={l.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ),
          )}
          {hover !== null && <line x1={sx(bid)} x2={sx(bid)} y1={M.t} y2={H - M.b} stroke="#fff" strokeOpacity={0.4} />}
          {SERIES.map((s) =>
            s.key === "expected" ? (
              <g key={s.key}>
                <circle cx={sx(bid)} cy={sy(at(s.key))} r={13} fill="var(--brand)" fillOpacity={0.28} />
                <circle cx={sx(bid)} cy={sy(at(s.key))} r={6} fill="#fff" stroke="var(--brand)" strokeWidth={3.5} />
              </g>
            ) : (
              <circle key={s.key} cx={sx(bid)} cy={sy(at(s.key))} r={4} fill="#fff" stroke="#1b1b1a" strokeWidth={2} />
            ),
          )}
          <rect
            x={M.l}
            y={0}
            width={pw}
            height={H - M.b}
            fill="transparent"
            style={{ touchAction: "pan-y", cursor: "crosshair" }}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.ownerSVGElement!.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.ownerSVGElement!.getBoundingClientRect())}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          />
        </svg>
      </div>
      <div aria-live="polite">
        <div className="mb-3 text-sm font-medium">{t("ov.winAt", { bid: formatUsd(bid) })}</div>
        <dl className="grid grid-cols-3 gap-2">
          {SERIES.map((s) => {
            const v = at(s.key);
            const main = s.key === "expected";
            return (
              <div
                key={s.key}
                className={cn("rounded-2xl px-3.5 py-3 sm:px-4", main ? "screen-in lit-edge" : "plate")}
                style={main ? { ["--edge" as string]: "1.5px" } : undefined}
              >
                <dt className="text-muted-foreground flex flex-col items-start gap-2 text-xs sm:flex-row sm:items-center">
                  <svg width="18" height="4" aria-hidden="true" className="shrink-0">
                    <line
                      x1="1"
                      x2="17"
                      y1="2"
                      y2="2"
                      stroke={s.color}
                      strokeWidth={main ? 3 : 2}
                      strokeLinecap="round"
                      strokeDasharray={s.dash ? "2 4" : undefined}
                    />
                  </svg>
                  {t(`domain.scenario.${s.key}`)}
                </dt>
                <dd className={cn("display mt-2 text-xl sm:text-[1.7rem]", v < 0 && "text-stop")}>{formatUsd(v)}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </Card>
  );
}
