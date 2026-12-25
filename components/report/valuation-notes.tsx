"use client";

import { InfoIcon, TriangleAlertIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { applyBps } from "@/lib/calc/money";
import { traceGapBps, valuationTrace, type ValuationBasis } from "@/lib/providers/market/valuationTrace";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { formatBps, formatDate, formatNumber, formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";

const BASIS_KEY: Partial<Record<ValuationBasis, "report.basisAiMemory" | "report.basisVendor" | "report.basisAcv" | "report.basisNone">> = {
  AI_MEMORY: "report.basisAiMemory",
  VENDOR_MODEL: "report.basisVendor",
  AUCTION_ACV: "report.basisAcv",
  NONE: "report.basisNone",
};

/** Says what kind of price the report rests on, before any number: listings are asking prices, never completed sales. */
export function AskingNotice() {
  const { view } = useReport();
  const t = useT();
  const m = view.market;
  if (!m) return null;
  const trace = valuationTrace(m, view.listing?.odometer ?? null, view.settings.listToSaleBps);
  const weak = BASIS_KEY[trace.basis];
  return (
    <div className="space-y-2" data-testid="asking-notice">
      <div className="bg-surface-2 flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm">
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div>
          <div className="font-semibold">{t("report.askingTitle")}</div>
          <p className="text-muted-foreground mt-0.5 text-xs">{t("report.askingText", { pct: formatBps(view.settings.listToSaleBps, 0) })}</p>
        </div>
      </div>
      {weak && (
        <div className="bg-caution-soft flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium" role="note">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{t(weak, { provider: trText(t, m.provider) })}</p>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-2">
      <div className="min-w-0">
        <div className={strong ? "font-semibold" : undefined}>{label}</div>
        {note && <div className="text-muted-foreground text-xs">{note}</div>}
      </div>
      <div className={`num shrink-0 ${strong ? "font-semibold" : ""}`}>{value}</div>
    </li>
  );
}

/** Asking price → mileage → list-to-sale → clean value → resale, with the source and the date. */
export function ValuationBuildCard() {
  const { view, calc, assumptions } = useReport();
  const t = useT();
  const m = view.market;
  if (!m) return null;
  const trace = valuationTrace(m, view.listing?.odometer ?? null, view.settings.listToSaleBps);
  const exporting = assumptions.exitStrategy === "EXPORT";
  const miles = view.listing?.odometerUnit === "km" ? null : (view.listing?.odometer ?? null);
  const signed = (n: number) => `${n >= 0 ? "+" : "−"}${formatUsd(Math.abs(n))}`;
  const resale = calc?.scenarios.expected.resale;
  // Show the in-between steps only when they add up to the stored value (an older report or a typed override may not).
  const reconciles = Math.abs(traceGapBps(trace) ?? Number.POSITIVE_INFINITY) <= 300;
  const cleanNow = assumptions.mvCleanOverride ?? trace.cleanExpected;
  return (
    <Card data-testid="valuation-build">
      <CardHeader>
        <CardTitle className="text-base">{t("report.buildTitle")}</CardTitle>
        <p className="text-muted-foreground text-xs">
          {t("report.buildAsOf", { date: formatDate(view.completedAt ?? view.createdAt, t.locale), provider: trText(t, m.provider) })}
        </p>
      </CardHeader>
      <CardContent className="text-sm">
        <ul className="divide-y">
          {trace.medianAsking !== null && <Row label={t("report.stepMedian", { n: trace.count })} value={formatUsd(trace.medianAsking)} />}
          {reconciles && trace.mileageEffect !== null && trace.mileageEffect !== 0 && miles !== null && (
            <Row label={t("report.stepMileage", { miles: formatNumber(miles) })} value={signed(trace.mileageEffect)} />
          )}
          {reconciles && trace.medianAdjusted !== null && (
            <Row
              label={t("report.stepLts", { pct: formatBps(trace.listToSaleBps, 0) })}
              value={formatUsd(applyBps(trace.medianAdjusted, trace.listToSaleBps))}
            />
          )}
          <Row label={t("report.stepClean")} value={formatUsd(cleanNow)} strong />
          {exporting ? (
            <Row label={t("report.stepResale")} value={formatUsd(resale)} strong />
          ) : (
            <Row
              label={t("report.stepRebuilt", { pct: formatBps(assumptions.rebuiltFactorBps, 0) })}
              note={t("report.stepRebuiltNote")}
              value={formatUsd(resale)}
              strong
            />
          )}
        </ul>
        {exporting && <p className="text-muted-foreground mt-2 text-xs">{t("report.stepExport")}</p>}
        <p className="text-muted-foreground mt-2 text-xs">{t("report.buildFresh")}</p>
      </CardContent>
    </Card>
  );
}
