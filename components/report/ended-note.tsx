"use client";

import { TileTitle } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { profitAtBid } from "@/lib/calc/insights";
import { useT } from "@/lib/i18n/client";
import { auctionHasEnded } from "@/lib/analysis/ended";
import { cn, formatUsd } from "@/lib/utils";

import { useRationalPrice, useRationalText } from "./rational-price";
import { useReport } from "./report-context";

/**
 * For an auction that already ended: what it really sold for next to the bid the buyer would have been told to stop at,
 * and what winning it at that price would have earned. Same engine as the rest of the report, so the numbers agree with the What-if panel.
 */
export function EndedAuctionNote() {
  const { view, calc, built, assumptions } = useReport();
  const t = useT();
  const rational = useRationalPrice();
  const rationalText = useRationalText(rational);
  if (!auctionHasEnded(view.listing) || !calc || !built) return null;

  const sold = assumptions.currentBidOverride ?? view.base?.currentBid ?? null;
  const { maxBid, comfortBid } = calc;
  const expected = calc.scenarios.expected;
  const profit = sold !== null && maxBid !== null ? profitAtBid(built.input, built.settings, calc, "expected", sold) : null;

  let outcome: string | null = null;
  let lost = false;
  if (maxBid === null) outcome = t("report.endedNoMax");
  else if (sold === null) outcome = t("report.endedNoSold");
  else if (profit !== null) {
    if (sold > maxBid) {
      lost = true;
      outcome = t("report.endedLost", { gap: formatUsd(sold - maxBid), profit: formatUsd(profit) });
    } else if (comfortBid !== null && sold <= comfortBid)
      outcome = t("report.endedWinComfort", { gap: formatUsd(comfortBid - sold), profit: formatUsd(profit) });
    else outcome = t("report.endedWinMax", { gap: formatUsd(maxBid - sold), profit: formatUsd(profit) });
  }

  return (
    <Card tone="paper" className="rise gap-5 px-6 sm:px-8 sm:py-8" data-testid="ended-note">
      <TileTitle>{t("report.endedTitle")}</TileTitle>
      {rational && (
        <div className="space-y-2" data-testid="ended-rational-block">
          <div className="text-muted-foreground text-xs">{t("report.rationalTitle")}</div>
          <div
            className={cn("display num text-[3rem] sm:text-[3.8rem]", rational.bid === null && "text-stop")}
            data-testid="ended-rational"
            data-basis={rational.basis}
          >
            {rational.bid === null ? "—" : formatUsd(rational.bid)}
          </div>
          <p className="text-[0.95rem] leading-snug font-medium" data-testid="ended-rational-text">
            {rationalText}
          </p>
        </div>
      )}
      <div
        className={cn(
          "grid gap-5",
          sold !== null && maxBid !== null && "sm:grid-cols-3",
          (sold === null) !== (maxBid === null) && "sm:grid-cols-2",
          sold === null && maxBid === null && "hidden",
        )}
      >
        {sold !== null && <Figure label={t("report.endedSoldFor")} value={formatUsd(sold)} testId="ended-sold" />}
        {maxBid !== null && <Figure label={t("report.endedMax")} value={formatUsd(maxBid)} testId="ended-max" />}
        {sold !== null && <Figure label={t("report.endedProfit")} value={formatUsd(profit)} negative={profit !== null && profit < 0} testId="ended-profit" />}
      </div>
      {outcome && (
        <p className={cn("text-[0.95rem] leading-snug font-medium", lost && "text-stop")} data-testid="ended-outcome">
          {outcome}
        </p>
      )}
      <div className="border-foreground/10 space-y-3 border-t pt-5" data-testid="ended-worth">
        <div className="text-sm font-medium">{t("report.endedWorthTitle")}</div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
          <Row label={t("report.endedWorth")} value={formatUsd(expected.resale)} strong testId="ended-worth-value" />
          <Row label={`− ${t("report.endedRepairs")}`} value={formatUsd(expected.repair)} />
          <Row label={`− ${t("report.endedOtherCosts")}`} value={formatUsd(expected.nonAcquisitionCosts - expected.repair)} />
        </dl>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
          <Row label={t("report.endedOfferComfort")} value={formatUsd(comfortBid)} testId="ended-offer-comfort" />
          <Row label={t("report.endedOfferMax")} value={formatUsd(maxBid)} strong testId="ended-offer-max" />
          <Row label={t("report.endedOfferEven")} value={formatUsd(calc.breakEvenBid)} testId="ended-offer-even" />
        </dl>
        <p className="text-muted-foreground text-xs leading-snug">{t("report.endedOfferNote")}</p>
      </div>
      <p className="text-muted-foreground text-xs">{t("report.endedNote")}</p>
    </Card>
  );
}

function Figure({ label, value, negative = false, testId }: { label: string; value: string; negative?: boolean; testId: string }) {
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className={cn("display num text-[2.2rem] sm:text-[2.6rem]", negative && "text-stop")} data-testid={testId}>
        {value}
      </div>
    </div>
  );
}

function Row({ label, value, strong = false, testId }: { label: string; value: string; strong?: boolean; testId?: string }) {
  return (
    <>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className={cn("num text-right", strong && "font-semibold")} data-testid={testId}>
        {value}
      </dd>
    </>
  );
}
