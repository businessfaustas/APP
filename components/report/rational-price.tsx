"use client";

import { useMemo } from "react";

import { rationalPrice, type RationalPrice } from "@/lib/calc/insights";
import { useT } from "@/lib/i18n/client";
import { formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";

/** The report's rational price (see `rationalPrice`), null while there are no numbers yet. */
export function useRationalPrice(): RationalPrice | null {
  const { calc, built } = useReport();
  return useMemo(() => (calc && built ? rationalPrice(built.input, built.settings, calc) : null), [calc, built]);
}

/** One sentence that says what the price is and how far to trust it. */
export function useRationalText(price: RationalPrice | null): string | null {
  const t = useT();
  if (!price) return null;
  switch (price.basis) {
    case "target":
      return t("report.rationalTarget", { price: formatUsd(price.bid ?? 0) });
    case "breakEven":
      return t("report.rationalBreakEven", { price: formatUsd(price.bid ?? 0) });
    case "bestCase":
      return t("report.rationalBestCase", { price: formatUsd(price.bid ?? 0), loss: formatUsd(Math.max(0, -(price.expectedProfit ?? 0))) });
    case "none":
      return t("report.rationalNone", { loss: formatUsd(price.lossAtZero) });
  }
}
