"use client";

import { useEffect, useRef, useState } from "react";

import type { CalculationResult } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { rulerLayout, tickLabel } from "@/lib/marketing/ruler";
import { cn, formatUsd } from "@/lib/utils";

const LABEL_WIDTH_PX = 96;
const ROW_REM = 2.4;

type Kind = "comfort" | "max" | "even";
interface Mark {
  kind: Kind;
  v: number;
  label: string;
}

/**
 * The bid scale, drawn like the price line on the home page: a ruler in dollars, solid up to the bid you can make, hatched from
 * your maximum to the break-even bid (where you stop earning), a thin line beyond it, a flag planted at the maximum bid and a dot
 * at break-even. The comfort bid (safe even in the worst case) is marked on the way. The current bid is the hollow ring on the line.
 * Replaces the green/amber/red segmented bar: colour is only used for what is risky.
 */
export function PriceLine({ calc, currentBid, ended = false }: { calc: CalculationResult; currentBid: number | null; ended?: boolean }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { comfortBid, maxBid, breakEvenBid } = calc;
  if (maxBid === null) return null;
  const even = breakEvenBid ?? maxBid;
  const r = rulerLayout(maxBid, Math.max(even, currentBid ?? 0));
  const pct = (v: number) => Math.min(100, Math.max(0, (v / r.scale) * 100));
  const maxP = pct(maxBid);
  const evenP = pct(even);
  const comfortP = comfortBid !== null && comfortBid < maxBid ? pct(comfortBid) : null;

  const marks: Mark[] = [
    ...(comfortBid !== null && comfortBid < maxBid ? [{ kind: "comfort" as const, v: comfortBid, label: t("report.ladderComfort") }] : []),
    { kind: "max" as const, v: maxBid, label: t("report.ladderMax") },
    ...(breakEvenBid !== null && breakEvenBid > maxBid ? [{ kind: "even" as const, v: breakEvenBid, label: t("report.breakEven") }] : []),
  ];
  // A label goes on the lowest row where it does not run into the one before it.
  const minGap = width > 0 ? (LABEL_WIDTH_PX / width) * 100 : 26;
  const lastOnRow: number[] = [-Infinity, -Infinity, -Infinity];
  const placed = marks.map((m) => {
    const p = pct(m.v);
    let row = lastOnRow.findIndex((last) => p - last >= minGap);
    if (row < 0) row = 2;
    lastOnRow[row] = p;
    const align = p < 11 ? "left" : p > 89 ? "right" : "center";
    return { ...m, p, row, align };
  });
  const rows = Math.max(...placed.map((m) => m.row)) + 1;

  return (
    <div
      ref={ref}
      data-testid="bid-ladder"
      role="img"
      aria-label={t("landing.rulerAlt", { max: formatUsd(maxBid), breakEven: formatUsd(even) })}
      className="select-none"
    >
      {/* the labels, each on a stem down to the line */}
      <div className="relative" style={{ height: `${rows * ROW_REM + 0.35}rem` }}>
        {placed.map((m) => (
          <div
            key={m.kind}
            className={cn(
              "absolute bottom-0 flex flex-col whitespace-nowrap",
              m.align === "left" && "items-start",
              m.align === "right" && "-translate-x-full items-end",
              m.align === "center" && "-translate-x-1/2 items-center",
            )}
            style={{ left: `${m.p}%` }}
          >
            <span className={cn("label", m.kind === "max" && "text-foreground font-semibold")}>{m.label}</span>
            {m.kind !== "max" && <span className="display text-[1.3rem]">{formatUsd(m.v)}</span>}
            <span
              aria-hidden="true"
              className={cn(
                "mt-1 block",
                m.kind === "max" ? "bg-foreground w-0.5" : "bg-foreground/60 w-px",
                m.kind === "even" && "border-foreground/70 border-l border-dashed bg-transparent",
                m.align === "left" && "self-start",
                m.align === "right" && "self-end",
              )}
              style={{ height: `${m.row * ROW_REM + 0.45}rem` }}
            />
          </div>
        ))}
      </div>

      {/* the line */}
      <div className="relative h-2.5">
        <div className="bg-foreground/30 absolute inset-x-0 top-1/2 h-px" />
        {comfortP !== null ? (
          <>
            <div className="grow-x bg-foreground absolute top-0 left-0 h-full" style={{ width: `${comfortP}%` }} />
            <div
              className="grow-x bg-foreground/55 absolute top-0 h-full"
              style={{ left: `${comfortP}%`, width: `${maxP - comfortP}%`, ["--i" as string]: 1 }}
            />
          </>
        ) : (
          <div className="grow-x bg-foreground absolute top-0 left-0 h-full" style={{ width: `${maxP}%` }} />
        )}
        {evenP > maxP && (
          <div
            className="grow-x absolute top-0 h-full bg-[repeating-linear-gradient(135deg,var(--caution)_0_3px,transparent_3px_7px)]"
            style={{ left: `${maxP}%`, width: `${evenP - maxP}%`, ["--i" as string]: 2 }}
          />
        )}
        {evenP < 100 && <div className="bg-stop/70 absolute top-[3px] h-[3px]" style={{ left: `${evenP}%`, right: 0 }} />}
        {evenP > maxP && (
          <span
            className="bg-background border-foreground absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            style={{ left: `${evenP}%` }}
          />
        )}
        {currentBid !== null && (
          <span
            title={t(ended ? "report.ladderSold" : "report.ladderCurrent", { amount: formatUsd(currentBid) })}
            className="bg-background border-primary absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            style={{ left: `${pct(currentBid)}%` }}
          />
        )}
        {/* the flag planted at the maximum bid */}
        <span aria-hidden="true" className="bg-foreground absolute -top-1 h-[1.1rem] w-0.5 -translate-x-1/2" style={{ left: `${maxP}%` }} />
      </div>

      {/* the scale in dollars, and under it where the bid stands now */}
      <div className="relative mt-1 h-5">
        {r.ticks.map((v, i) => {
          const left = `${(v / r.scale) * 100}%`;
          const last = i === r.ticks.length - 1;
          return (
            <div key={v}>
              <span className="bg-foreground/40 absolute -top-0.5 h-1.5 w-px" style={{ left }} />
              <span
                className={cn("num text-muted-foreground absolute top-1.5 text-[0.68rem]", i === 0 ? "" : last ? "-translate-x-full" : "-translate-x-1/2")}
                style={{ left }}
              >
                {tickLabel(v)}
              </span>
            </div>
          );
        })}
      </div>
      {currentBid !== null && (
        <div className="relative h-5">
          <span
            className={cn(
              "text-primary absolute top-0 inline-flex items-center gap-1 text-[0.72rem] font-semibold whitespace-nowrap",
              pct(currentBid) < 14 ? "" : pct(currentBid) > 86 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: `${pct(currentBid)}%` }}
          >
            <span aria-hidden="true" className="border-primary size-2 rounded-full border-2" />
            {t(ended ? "report.ladderSold" : "report.ladderCurrent", { amount: formatUsd(currentBid) })}
          </span>
        </div>
      )}
      <dl className="text-muted-foreground mt-3 space-y-0.5 text-xs leading-snug">
        <div className="flex gap-2">
          <dt className="text-foreground w-24 shrink-0 font-semibold">{t("report.ladderComfort")}</dt>
          <dd>{t("report.comfortSub")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-foreground w-24 shrink-0 font-semibold">{t("report.breakEven")}</dt>
          <dd>{t("report.breakEvenSub")}</dd>
        </div>
      </dl>
    </div>
  );
}
