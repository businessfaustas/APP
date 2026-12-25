"use client";

import { BatteryWarningIcon, EyeOffIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BAND_ORDER, confidenceBand, repairReliability, type ConfidenceBand } from "@/lib/calc/confidence";
import type { RepairLineItem } from "@/lib/domain/schemas";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";

const DOT: Record<ConfidenceBand, string> = { high: "bg-go-fill", medium: "bg-caution-fill", low: "bg-stop-fill" };
const BAND_KEY = { high: "report.confHigh", medium: "report.confMedium", low: "report.confLow" } as const;
const BAND_SHORT = { high: "report.relHigh", medium: "report.relMedium", low: "report.relLow" } as const;

/** A colored dot and a word for how far one repair line can be trusted; the tooltip says why. */
export function ConfidenceChip({ line, className }: { line: RepairLineItem; className?: string }) {
  const t = useT();
  const band = confidenceBand(line);
  const why =
    line.origin === "HIDDEN_LIKELY"
      ? t("report.confTipHidden", { pct: Math.round(line.probability * 100) })
      : line.origin === "RULE"
        ? t("report.confTipRule")
        : t("report.confTipVisible", { pct: Math.round(line.confidence * 100) });
  const tip = why + (line.priceOrigin === "AI_ESTIMATE" ? t("report.confTipAiPrice") : "");
  return (
    <span className={cn("inline-flex items-center gap-1", className)} title={tip} data-confidence={band}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[band])} />
      {t(BAND_KEY[band])}
    </span>
  );
}

/** The expected repair cost split by how sure we are of each line, with the range around it. */
export function RepairReliabilityCard() {
  const { lineItems, assumptions, calc } = useReport();
  const t = useT();
  const r = repairReliability(lineItems, {
    partsSourcePreference: assumptions.partsSourcePreference,
    partsDiscountBps: assumptions.partsDiscountBps,
    laborRate: assumptions.laborRate,
    paintMaterialsPerHour: assumptions.paintMaterialsPerHour,
  });
  if (r.total === 0) return null;
  const pct = (bps: number | null) => Math.round((bps ?? 0) / 100);
  const lowShare = (r.shareBps.medium ?? 0) + (r.shareBps.low ?? 0);
  return (
    <Card data-testid="repair-reliability">
      <CardHeader>
        <CardTitle className="text-base">{t("report.relTitle")}</CardTitle>
        <p className="text-muted-foreground text-xs">{t("report.relIntro")}</p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="bg-surface-2 flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={t("report.relTitle")}>
          {BAND_ORDER.map((b) =>
            r.byBand[b] > 0 ? <span key={b} className={cn("h-full", DOT[b])} style={{ width: `${(r.byBand[b] / r.total) * 100}%`, minWidth: 6 }} /> : null,
          )}
        </div>
        <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-3">
          {BAND_ORDER.map((b) => (
            <li key={b} className="flex items-center gap-2" data-band={b}>
              <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[b])} />
              <span className="text-muted-foreground">{t(BAND_SHORT[b])}</span>
              <span className="num ml-auto font-semibold sm:ml-0">
                {formatUsd(r.byBand[b])} · {pct(r.shareBps[b])}%
              </span>
            </li>
          ))}
        </ul>
        <p>{t("report.relSummary", { high: pct(r.shareBps.high), low: Math.round(lowShare / 100) })}</p>
        {calc && (
          <p className="text-muted-foreground text-xs">
            {t("report.relRange", {
              expected: formatUsd(calc.scenarios.expected.repair),
              best: formatUsd(calc.scenarios.best.repair),
              worst: formatUsd(calc.scenarios.worst.repair),
            })}
          </p>
        )}
        {r.worstCaseOnly > 0 && <p className="text-muted-foreground text-xs">{t("report.relWorstOnly", { amount: formatUsd(r.worstCaseOnly) })}</p>}
      </CardContent>
    </Card>
  );
}

const LIMITS = [
  { key: "Frame", ev: false },
  { key: "Suspension", ev: false },
  { key: "Drivetrain", ev: false },
  { key: "Wiring", ev: false },
  { key: "Battery", ev: true },
] as const;

/** What an AI reading photos cannot know, in plain words, so the estimate is never mistaken for an inspection. */
export function AiLimitsCard() {
  const { view } = useReport();
  const t = useT();
  const electrified = Boolean(view.vehicle?.isEv || view.vehicle?.isHybrid);
  const items = [...LIMITS].sort((a, b) => Number(electrified && b.ev) - Number(electrified && a.ev));
  return (
    <Card data-testid="ai-limits">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <EyeOffIcon className="size-4" aria-hidden />
          {t("report.limitsTitle")}
        </CardTitle>
        <p className="text-muted-foreground text-xs">{t("report.limitsIntro")}</p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {electrified && (
          <p className="bg-caution-soft flex items-start gap-2 rounded-md px-3 py-2 text-xs font-medium">
            <BatteryWarningIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("report.limitsEvNote")}
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map(({ key }) => (
            <li key={key}>
              <div className="font-medium">{t(`report.limit${key}`)}</div>
              <div className="text-muted-foreground text-xs">{t(`report.limit${key}Text`)}</div>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground text-xs">{t("report.limitsFoot")}</p>
      </CardContent>
    </Card>
  );
}
