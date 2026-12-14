"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { TileTitle } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { profitAtBid } from "@/lib/calc/insights";
import type { ScenarioKey } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { formatUsd, shortUsd } from "@/lib/utils";

import { useReport } from "./report-context";
import { Term } from "./terms";

const SERIES: { key: ScenarioKey; color: string; width: number }[] = [
  { key: "best", color: "var(--go-fill)", width: 2.5 },
  { key: "expected", color: "var(--foreground)", width: 3.5 },
  { key: "worst", color: "var(--stop-fill)", width: 2.5 },
];

const H = 300;
const M = { l: 50, r: 14, t: 58, b: 30 };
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
    const step = niceStep(Math.max(1, hi - lo), 4);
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
    { key: "safe", x: calc.comfortBid, text: t("ov.markSafe", { amount: shortUsd(calc.comfortBid ?? 0) }), color: "var(--go-fill)" },
    { key: "max", x: maxBid, text: t("ov.markMax", { amount: shortUsd(maxBid) }), color: "var(--brand)" },
    { key: "even", x: even, text: t("ov.markEven", { amount: shortUsd(even ?? 0) }), color: "var(--stop-fill)" },
    {
      key: "now",
      x: built.input.currentBid !== null && built.input.currentBid > 0 ? built.input.currentBid : null,
      text: t("ov.markNow", { amount: shortUsd(built.input.currentBid ?? 0) }),
      color: "var(--muted-foreground)",
    },
  ]
    .filter((m): m is typeof m & { x: number } => m.x !== null && m.x >= 0 && m.x <= xMax)
    .sort((a, b) => a.x - b.x);
  // Stagger labels that would overlap onto three rows.
  const rowEnd = [-Infinity, -Infinity, -Infinity];
  const placed = marks.map((m) => {
    const labelW = m.text.length * 6.4 + 14;
    const left = Math.min(Math.max(sx(m.x) - labelW / 2, 2), w - labelW - 2);
    let row = rowEnd.findIndex((end) => left > end + 4);
    if (row === -1) row = 0;
    rowEnd[row] = left + labelW;
    return { ...m, labelW, left, row };
  });

  const pick = (clientX: number, rect: DOMRect) => {
    const x = ((clientX - rect.left - M.l) / pw) * xMax;
    const i = Math.round(Math.min(Math.max(x, 0), xMax) / (xMax / STEPS));
    setHover(xs[i] ?? maxBid);
  };

  return (
    <Card tone="ink" className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 1 }} data-testid="bid-chart">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <TileTitle>{t("ov.chartTitle")}</TileTitle>
        <span className="text-muted-foreground text-xs">
          <span className="hidden pointer-fine:inline">{t("ov.chartHint")}</span>
          <span className="pointer-fine:hidden">{t("ov.chartHintTouch")}</span>
        </span>
      </div>
      <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full" style={{ background: s.color }} aria-hidden="true" />
            {t(`domain.scenario.${s.key}`)}
          </li>
        ))}
        <li className="ml-auto">
          <Term k="cases">{t("ov.rangeHint")}</Term>
        </li>
      </ul>
      <div ref={box} className="relative -mx-1 select-none" style={{ height: H }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={t("ov.chartAria")} className="block overflow-visible">
          {ticks.map((v) => (
            <g key={v}>
              <line
                x1={M.l}
                x2={w - M.r}
                y1={sy(v)}
                y2={sy(v)}
                stroke="var(--foreground)"
                strokeOpacity={v === 0 ? 0.55 : 0.1}
                strokeDasharray={v === 0 ? undefined : "2 4"}
              />
              <text x={M.l - 8} y={sy(v) + 4} textAnchor="end" className="fill-muted-foreground num text-[11px]">
                {shortUsd(v)}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <text
              key={f}
              x={sx(xMax * f)}
              y={H - 8}
              textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"}
              className="fill-muted-foreground num text-[11px]"
            >
              {shortUsd(Math.round((xMax * f) / 100) * 100)}
            </text>
          ))}
          {placed.map((m) => (
            <g key={m.key}>
              <line
                x1={sx(m.x)}
                x2={sx(m.x)}
                y1={M.t - 6 - (2 - m.row) * 0}
                y2={H - M.b}
                stroke={m.color}
                strokeWidth={m.key === "max" ? 2 : 1.5}
                strokeDasharray={m.key === "max" ? undefined : "4 4"}
              />
              <rect x={m.left} y={4 + m.row * 17} width={m.labelW} height={15} rx={7.5} fill={m.color} />
              <text
                x={m.left + m.labelW / 2}
                y={15 + m.row * 17}
                textAnchor="middle"
                className="num text-[10.5px] font-semibold"
                fill={m.key === "now" ? "var(--background)" : "#111"}
              >
                {m.text}
              </text>
            </g>
          ))}
          {lines.map((l) => (
            <polyline
              key={l.key}
              fill="none"
              stroke={l.color}
              strokeWidth={l.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={xs.map((x, i) => `${sx(x).toFixed(1)},${sy(l.ys[i] ?? 0).toFixed(1)}`).join(" ")}
            />
          ))}
          <line x1={sx(bid)} x2={sx(bid)} y1={M.t} y2={H - M.b} stroke="var(--foreground)" strokeOpacity={0.5} />
          {SERIES.map((s) => (
            <circle key={s.key} cx={sx(bid)} cy={sy(at(s.key))} r={5} fill={s.color} stroke="var(--card)" strokeWidth={2} />
          ))}
          <rect
            x={M.l}
            y={M.t - 10}
            width={pw}
            height={ph + 10}
            fill="transparent"
            style={{ touchAction: "pan-y", cursor: "crosshair" }}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.ownerSVGElement!.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.ownerSVGElement!.getBoundingClientRect())}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          />
        </svg>
      </div>
      <div className="bg-surface-2 rounded-2xl px-4 py-3" aria-live="polite">
        <div className="mb-2 text-sm font-semibold">{t("ov.winAt", { bid: formatUsd(bid) })}</div>
        <dl className="grid grid-cols-3 gap-3">
          {SERIES.map((s) => {
            const v = at(s.key);
            return (
              <div key={s.key}>
                <dt className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  {t(`domain.scenario.${s.key}`)}
                </dt>
                <dd className="num mt-0.5 text-lg font-medium tracking-tight" style={{ color: v < 0 ? "var(--stop-fill)" : undefined }}>
                  {formatUsd(v)}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </Card>
  );
}
