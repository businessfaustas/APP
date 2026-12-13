"use client";

import { AlertTriangleIcon, CheckCircle2Icon, SearchIcon, XOctagonIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScoreGauge } from "@/components/dashboard/charts";
import { TileTitle } from "@/components/dashboard/widgets";
import { CountTo } from "@/components/motion/count-to";
import type { CalculationResult } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { cn, formatBps, formatUsd } from "@/lib/utils";

import { PriceLine } from "./price-line";
import { useReport } from "./report-context";

export function scoreTone(score: number): "go" | "caution" | "stop" {
  return score >= 70 ? "go" : score >= 40 ? "caution" : "stop";
}

/** The ink of a tone, as a CSS colour. */
const TONE_VAR = { go: "var(--go)", caution: "var(--caution)", stop: "var(--stop)" } as const;

/**
 * The deal score on a 0 to 100 ruler with a flag planted at the score, the same sign as on the price line. The two verdict
 * thresholds (40 and 70) are marked on the scale, so the number says which side it falls on. Replaces the ring gauge.
 */
export function ScoreMeter({ score, className }: { score: number; className?: string }) {
  const t = useT();
  const tone = scoreTone(score);
  const s = Math.max(0, Math.min(100, score));
  return (
    <div className={cn("space-y-2", className)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={t("report.dealScore")}>
      <div className="flex items-end justify-between gap-3">
        <span className="label">{t("report.dealScore")}</span>
        <span className="display text-[2rem]">
          {score}
          <span className="text-muted-foreground ml-0.5 text-base font-semibold">/100</span>
        </span>
      </div>
      <div className="relative h-9">
        <div className="bg-foreground/25 absolute inset-x-0 top-[0.6rem] h-px" />
        <div className="grow-x absolute top-2 h-2 rounded-[1px]" style={{ width: `${s}%`, background: TONE_VAR[tone] }} />
        <span aria-hidden="true" className="absolute top-0 h-[1.1rem] w-0.5 -translate-x-1/2" style={{ left: `${s}%`, background: TONE_VAR[tone] }} />
        {Array.from({ length: 11 }, (_, i) => i * 10).map((v) => (
          <span
            key={v}
            aria-hidden="true"
            className={cn("bg-foreground/40 absolute top-[1.05rem] w-px", v === 40 || v === 70 ? "h-2.5" : "h-1.5")}
            style={{ left: `${v}%` }}
          />
        ))}
        {[40, 70].map((v) => (
          <span
            key={v}
            aria-hidden="true"
            className="num text-muted-foreground absolute top-[1.55rem] -translate-x-1/2 text-[0.68rem]"
            style={{ left: `${v}%` }}
          >
            {v}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Deal score as a ring gauge (0–100). */
export function ScoreRing({ score, size = 76, label, caption }: { score: number; size?: number; label?: string; caption?: string }) {
  const t = useT();
  const tone = scoreTone(score);
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="flex flex-col items-center gap-1"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={score}
      aria-label={caption ?? t("report.dealScore")}
    >
      <svg viewBox="0 0 76 76" width={size} height={size} className="-rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" className="stroke-muted" />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          stroke={TONE_VAR[tone]}
          strokeDasharray={`${(Math.max(0, Math.min(100, score)) / 100) * c} ${c}`}
          className="transition-[stroke-dasharray] duration-500"
        />
        <text
          x="38"
          y="38"
          transform="rotate(90 38 38)"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-foreground num text-[19px] font-semibold"
        >
          {label ?? score}
        </text>
      </svg>
      <span className="eyebrow">{caption ?? t("report.dealScore")}</span>
    </div>
  );
}

/** The bid scale (named BidLadder for the places that import it): see price-line.tsx. */
export { PriceLine as BidLadder };

function MarketMissing() {
  const { setAssumption, view } = useReport();
  const t = useT();
  const [value, setValue] = useState("");
  const aiOff = view.dataSources.vision?.note === "No AI key";
  return (
    <Card className="brand-glow overflow-hidden" data-testid="market-missing">
      <CardContent className="space-y-5">
        <div className="flex items-start gap-4">
          <span className="bg-caution-soft text-caution grid size-11 shrink-0 place-items-center rounded-xl">
            <SearchIcon className="size-5" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold tracking-tight">{t("report.mvTitle")}</h2>
            <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">{t("report.mvBody")}</p>
            {aiOff && <p className="text-caution max-w-2xl text-sm leading-relaxed">{t("report.mvNoAi")}</p>}
          </div>
        </div>
        <form
          className="flex max-w-lg gap-2 sm:pl-15"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(value.replace(/[^\d]/g, ""));
            if (n > 0) setAssumption("mvCleanOverride", n);
          }}
        >
          <div className="relative flex-1">
            <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-base">$</span>
            <Input
              inputMode="numeric"
              placeholder={t("report.mvPlaceholder")}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-label={t("report.mvLabel")}
              className="num h-11 pl-7 text-base"
            />
          </div>
          <Button type="submit" size="lg">
            {t("report.calculate")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function DealCard() {
  const { calc, view, assumptions, marketMissing } = useReport();
  if (marketMissing) return <MarketMissing />;
  if (!calc) return null;
  const currentBid = assumptions.currentBidOverride ?? view.base?.currentBid ?? null;
  return <DealSummary calc={calc} currentBid={currentBid} />;
}

const VERDICT_FILL = { GO: "var(--go-fill)", BE_CAUTIOUS: "var(--caution-fill)", WALK_AWAY: "var(--stop-fill)" } as const;
const VERDICT_ICON = { GO: CheckCircle2Icon, BE_CAUTIOUS: AlertTriangleIcon, WALK_AWAY: XOctagonIcon } as const;

/** One figure: a label, the number (glides when it changes) and a short line. */
function Figure({
  label,
  value,
  format,
  sub,
  negative,
}: {
  label: string;
  value: number | null;
  format: (n: number) => string;
  sub?: string;
  negative?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <TileTitle>{label}</TileTitle>
      <div className={cn("display text-[2.6rem] sm:text-[3.2rem]", negative && "text-stop")}>
        {value === null ? "—" : <CountTo value={value} format={format} />}
      </div>
      {sub && <div className="text-muted-foreground text-xs leading-snug">{sub}</div>}
    </div>
  );
}

/**
 * The report's answer as tiles: the maximum bid on a black one, the verdict as a solid green, amber or red one, the score ring beside it,
 * and a white tile with the reasons and the two key figures.
 */
export function DealSummary({ calc, currentBid }: { calc: CalculationResult; currentBid: number | null }) {
  const t = useT();
  const e = calc.scenarios.expected;
  const worst = calc.scenarios.worst.profitAtMaxBid;
  const VIcon = VERDICT_ICON[calc.verdict];
  return (
    <div className="rise grid gap-2.5 md:grid-cols-5" data-testid="deal-card">
      <Card tone="ink" className="gap-0 px-6 sm:px-8 sm:py-8 md:col-span-3">
        <TileTitle>{t("report.doNotBidAbove")}</TileTitle>
        {calc.maxBid !== null ? (
          <div className="mt-6">
            <div className="display text-[4.6rem] sm:text-[6.4rem]" data-testid="max-bid">
              <CountTo value={calc.maxBid} format={formatUsd} />
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              {currentBid !== null ? (
                <>
                  <span className="border-foreground/20 rounded-full border px-3.5 py-1.5">
                    {t("report.currentBid")} <span className="num font-medium">{formatUsd(currentBid)}</span>
                  </span>
                  {calc.headroomBps !== null && (
                    <span className={cn("num rounded-full px-3.5 py-1.5 font-medium text-[#111]", calc.headroomBps < 1500 ? "bg-caution-fill" : "bg-go-fill")}>
                      {t("report.headroom", { pct: formatBps(calc.headroomBps, 0) })}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">{t("report.noCurrentBid")}</span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 max-w-md text-2xl font-medium tracking-tight">{t("report.noBidReaches")}</div>
        )}
        <div className="mt-8">
          <PriceLine calc={calc} currentBid={currentBid} />
        </div>
      </Card>

      <div className="grid gap-2.5 md:col-span-2">
        <div className="flex flex-col justify-between gap-6 rounded-[1.75rem] p-6 text-[#111] sm:p-8" style={{ background: VERDICT_FILL[calc.verdict] }}>
          <div className="flex items-center justify-between text-sm font-medium">
            <span className="flex items-center gap-2.5">
              <span aria-hidden="true" className="size-2 bg-[#111]" />
              {t("report.verdictLabel")}
            </span>
            <VIcon aria-hidden="true" className="size-6" />
          </div>
          <div className="display text-[3rem] leading-[0.95] uppercase sm:text-[3.6rem]" data-testid="verdict-badge" data-verdict={calc.verdict}>
            {t(`domain.verdict.${calc.verdict}`)}
          </div>
        </div>
        <Card tone="ink" className="px-6">
          <ScoreGauge value={calc.dealScore} label={t("report.dealScore")} size="md" />
        </Card>
      </div>

      <Card tone="paper" className="gap-6 px-6 sm:px-8 sm:py-8 md:col-span-5">
        {calc.verdictReasons.length > 0 && (
          <ul className="divide-border divide-y" aria-label={t("report.whyVerdict")}>
            {calc.verdictReasons.slice(0, 3).map((r) => (
              <li key={r} className="flex items-start gap-3 py-3 text-sm leading-snug first:pt-0 last:pb-0">
                <span aria-hidden="true" className="mt-[0.4rem] size-2 shrink-0 rounded-full" style={{ background: VERDICT_FILL[calc.verdict] }} />
                <span>{trText(t, r)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-6 border-t pt-6">
          <Figure
            label={t("report.expectedProfit")}
            value={e.profitAtMaxBid}
            format={formatUsd}
            negative={(e.profitAtMaxBid ?? 0) < 0}
            sub={t("report.worstBest", { worst: formatUsd(worst), best: formatUsd(calc.scenarios.best.profitAtMaxBid) })}
          />
          <Figure label="ROI" value={e.roiAtMaxBidBps} format={(n) => formatBps(n)} sub={t("report.target", { amount: formatUsd(calc.targetProfit) })} />
        </div>
      </Card>
    </div>
  );
}
