"use client";

import { InfoIcon } from "@/components/icons";
import { PERSONAL_MARGIN_BPS } from "@/lib/analysis/purpose";
import { useT } from "@/lib/i18n/client";

import { useReport } from "./report-context";

/**
 * For a car bought to keep (or with a margin typed for this report only): says what the max bid means, so a lower number is not
 * read as a profit price. Nothing is shown for a resale, which is what every report was before.
 */
export function PurposeNote() {
  const { view, assumptions } = useReport();
  const t = useT();
  const purpose = view.settings.buyPurpose;
  if (purpose !== "PERSONAL" && purpose !== "CUSTOM") return null;
  const pct = String(Math.round(assumptions.targetProfitBps) / 100);
  return (
    <p className="text-muted-foreground flex items-start gap-2 px-1 text-sm" data-testid="purpose-note">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{purpose === "PERSONAL" ? t("purpose.reportPersonal", { pct: PERSONAL_MARGIN_BPS / 100 }) : t("purpose.reportCustom", { pct })}</span>
    </p>
  );
}
