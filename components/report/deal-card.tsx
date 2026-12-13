"use client";

import { SearchIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScoreGauge } from "@/components/dashboard/charts";
import { CountTo } from "@/components/motion/count-to";
import type { CalculationResult } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { cn, formatBps, formatUsd } from "@/lib/utils";

import { PriceLine } from "./price-line";
import { useReport } from "./report-context";
import { VerdictBadge } from "./verdict-badge";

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

const VERDICT_TONE = { GO: "go", BE_CAUTIOUS: "caution", WALK_AWAY: "stop" } as const;

/** One figure under the bid scale: a label, the number (glides when it changes) and a short line, on its own rounded tile. */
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
    <div className="bg-foreground/[0.04] space-y-1.5 rounded-3xl border p-4 sm:p-5">
      <div className="label">{label}</div>
      <div className={cn("display text-[2.2rem] sm:text-[2.8rem]", negative && "text-stop")}>
        {value === null ? "—" : <CountTo value={value} format={format} />}
      </div>
      {sub && <div className="text-muted-foreground text-xs leading-snug">{sub}</div>}
    </div>
  );
}

/**
 * The report's answer on one glass card: the maximum bid in big figures beside the verdict and a score dial, a soft glow in the
 * verdict's colour behind them, the bid scale, the reasons, and the two key figures on rounded tiles.
 */
export function DealSummary({ calc, currentBid }: { calc: CalculationResult; currentBid: number | null }) {
  const t = useT();
  const e = calc.scenarios.expected;
  const tone = VERDICT_TONE[calc.verdict];
  const worst = calc.scenarios.worst.profitAtMaxBid;
  return (
    <Card className="rise relative isolate gap-0 overflow-hidden py-0" data-testid="deal-card">
      {/* the glow is a gradient painted inside the card, not a blurred shape poking out of it: it can never sit behind text outside the card */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(60% 55% at 88% 0%, color-mix(in oklab, ${TONE_VAR[tone]} 24%, transparent), transparent 72%), radial-gradient(55% 50% at 0% 100%, color-mix(in oklab, var(--brand) 14%, transparent), transparent 70%)`,
        }}
      />
      <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.35fr_1fr] lg:items-center">
        <div className="space-y-5">
          <div className="label">{t("report.doNotBidAbove")}</div>
          {calc.maxBid !== null ? (
            <div>
              <div className="display text-[4.2rem] sm:text-[6rem]" data-testid="max-bid">
                <CountTo value={calc.maxBid} format={formatUsd} />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                {currentBid !== null ? (
                  <>
                    <span className="bg-foreground/[0.06] rounded-full border px-3 py-1">
                      {t("report.currentBid")} <span className="num font-semibold">{formatUsd(currentBid)}</span>
                    </span>
                    {calc.headroomBps !== null && (
                      <span
                        className={cn(
                          "num rounded-full border px-3 py-1 font-semibold",
                          calc.headroomBps < 1500 ? "bg-caution-soft text-caution border-caution/30" : "bg-go-soft text-go border-go/30",
                        )}
                      >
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
            <div className="max-w-md text-xl font-semibold tracking-tight">{t("report.noBidReaches")}</div>
          )}
        </div>
        <div className="flex flex-col items-center gap-5 lg:items-end">
          <VerdictBadge verdict={calc.verdict} size="lg" />
          <ScoreGauge value={calc.dealScore} label={t("report.dealScore")} size="md" />
        </div>
      </div>
      <div className="px-5 pb-6 sm:px-8">
        <PriceLine calc={calc} currentBid={currentBid} />
      </div>

      {calc.verdictReasons.length > 0 && (
        <ul className="space-y-2 px-5 pb-5 sm:px-8" aria-label={t("report.whyVerdict")}>
          {calc.verdictReasons.slice(0, 3).map((r) => (
            <li key={r} className="bg-foreground/[0.04] flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-snug">
              <span
                aria-hidden="true"
                className="mt-[0.4rem] size-2 shrink-0 rounded-full"
                style={{ background: TONE_VAR[tone], boxShadow: `0 0 10px ${TONE_VAR[tone]}` }}
              />
              <span>{trText(t, r)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:gap-4 sm:px-8 sm:pb-8">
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
  );
}
