"use client";

import type { CalculationResult } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { rulerLayout } from "@/lib/marketing/ruler";
import { cn, formatUsd } from "@/lib/utils";

/**
 * The bid scale: one groove from $0 to just past the break-even bid. It is filled up to the bid that is safe even in the worst case,
 * dimmer from there to your maximum, and only outlined on to break-even, where you stop earning. The white key stands at the maximum bid and
 * the ring is where the bid is now. The amounts are in a row under the groove, so no two of them can run into each other.
 */
export function PriceLine({ calc, currentBid, ended = false }: { calc: CalculationResult; currentBid: number | null; ended?: boolean }) {
  const t = useT();
  const { comfortBid, maxBid, breakEvenBid } = calc;
  if (maxBid === null) return null;
  const even = breakEvenBid ?? maxBid;
  const { scale } = rulerLayout(maxBid, Math.max(even, currentBid ?? 0));
  const pct = (v: number) => Math.min(100, Math.max(0, (v / scale) * 100));
  const maxP = pct(maxBid);
  const evenP = pct(even);
  const safeP = comfortBid !== null && comfortBid < maxBid ? pct(comfortBid) : null;

  const figures = [
    ...(safeP !== null && comfortBid !== null
      ? [{ key: "safe", label: t("report.ladderComfort"), v: comfortBid, sub: t("report.comfortSub"), swatch: "bg-brand" }]
      : []),
    { key: "max", label: t("report.ladderMax"), v: maxBid, sub: null, swatch: "bg-white" },
    ...(breakEvenBid !== null && breakEvenBid > maxBid
      ? [{ key: "even", label: t("report.breakEven"), v: breakEvenBid, sub: t("report.breakEvenSub"), swatch: "border border-brand/80" }]
      : []),
  ];

  return (
    <div data-testid="bid-ladder" className="@container">
      <div role="img" aria-label={t("landing.rulerAlt", { max: formatUsd(maxBid), breakEven: formatUsd(even) })} className="relative py-2 select-none">
        <div className="screen-in relative h-4 overflow-hidden rounded-full">
          {evenP > maxP && (
            <div
              className="grow-x absolute inset-y-0 border-r-2 border-[#ff6a2b] bg-[repeating-linear-gradient(115deg,rgb(255_106_43/0.38)_0_2px,transparent_2px_7px)]"
              style={{ left: `${maxP}%`, width: `${evenP - maxP}%`, ["--i" as string]: 6 }}
            />
          )}
          {safeP !== null && (
            <div className="grow-x bg-brand/45 absolute inset-y-0" style={{ left: `${safeP}%`, width: `${maxP - safeP}%`, ["--i" as string]: 4 }} />
          )}
          <div className="grow-x absolute inset-y-0 left-0 bg-gradient-to-r from-[#b93205] to-[#ff7434]" style={{ width: `${safeP ?? maxP}%` }} />
        </div>
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_3px_#1b1b1a]"
          style={{ left: `${maxP}%` }}
        />
        {currentBid !== null && (
          <span
            aria-hidden="true"
            className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[5px] border-white bg-[#111] shadow-[0_2px_8px_rgb(0_0_0/0.6)]"
            style={{ left: `clamp(0.625rem, ${pct(currentBid)}%, calc(100% - 0.625rem))` }}
          />
        )}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 @xl:flex @xl:justify-between @xl:gap-6">
        {currentBid !== null && (
          <div>
            <dt className="sr-only">{t(ended ? "report.endedSoldFor" : "report.currentBid")}</dt>
            <dd className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden="true" className="size-3 shrink-0 rounded-full border-[3px] border-white bg-[#111]" />
              {t(ended ? "report.ladderSold" : "report.ladderCurrent", { amount: formatUsd(currentBid) })}
            </dd>
          </div>
        )}
        {figures.map((f) => (
          <div key={f.key} className="@xl:max-w-48">
            <dt className="flex items-start gap-2 text-sm">
              <span aria-hidden="true" className={cn("mt-1 h-3 w-1.5 shrink-0 rounded-full", f.swatch)} />
              <span className="flex flex-wrap gap-x-2">
                <span className="text-muted-foreground whitespace-nowrap">{f.label}</span>
                <span className="num font-medium">{formatUsd(f.v)}</span>
              </span>
            </dt>
            {f.sub && <dd className="text-muted-foreground mt-1 pl-3.5 text-xs leading-snug">{f.sub}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
