"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { compareCountries } from "@/lib/calc/countries";
import { countryName } from "@/lib/geo/countries";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";

/** The same car landed in every country we have an import profile for, so a buyer sees where it costs least and what price it needs. */
export function CountryCompareCard() {
  const { view, calc, assumptions } = useReport();
  const t = useT();
  const base = view.base;
  if (!base || !calc || view.exportOptions.length === 0) return null;
  const current = assumptions.currentBidOverride ?? base.currentBid;
  const useCurrent = current !== null && current > 0;
  const bid = useCurrent ? current : calc.maxBid;
  if (bid === null || bid <= 0) return null;
  const rows = compareCountries(base, assumptions, view.exportOptions, bid);
  const lowest = rows[0]?.landedCost;
  return (
    <Card data-testid="country-compare">
      <CardHeader>
        <CardTitle className="text-base">{t("report.cmpTitle")}</CardTitle>
        <p className="text-muted-foreground text-xs">{t("report.cmpIntro")}</p>
        <p className="text-muted-foreground text-xs">
          {t("report.cmpBasis", { bid: formatUsd(bid), basis: useCurrent ? t("report.cmpBasisCurrent") : t("report.cmpBasisMax") })}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("report.cmpCountry")}</TableHead>
              <TableHead className="text-right">{t("report.cmpLanded")}</TableHead>
              <TableHead className="hidden text-right sm:table-cell">{t("report.cmpFreight")}</TableHead>
              <TableHead className="hidden text-right sm:table-cell">{t("report.cmpTaxes")}</TableHead>
              <TableHead className="text-right">{t("report.cmpNeeds")}</TableHead>
              <TableHead className="text-right">{t("report.cmpResearched")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="num">
            {rows.map((r) => (
              <TableRow key={r.profileId} data-country={r.countryCode} data-selected={r.selected || undefined} className={cn(r.selected && "bg-surface-2")}>
                <TableCell className="font-sans">
                  <div className="font-medium">{countryName(r.countryCode, t.locale)}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {r.selected && <Badge variant="default">{t("report.cmpThisReport")}</Badge>}
                    {r.landedCost === lowest && rows.length > 1 && <Badge variant="go">{t("report.cmpLowest")}</Badge>}
                  </div>
                </TableCell>
                <TableCell className="text-right font-semibold">{formatUsd(r.landedCost)}</TableCell>
                <TableCell className="hidden text-right sm:table-cell">{formatUsd(r.breakdown.freight + r.breakdown.destination)}</TableCell>
                <TableCell className="hidden text-right sm:table-cell">{formatUsd(r.breakdown.duty + r.breakdown.vat)}</TableCell>
                <TableCell className="text-right font-semibold">{r.requiredClean === null ? t("report.cmpNoNeed") : formatUsd(r.requiredClean)}</TableCell>
                <TableCell className="text-right">
                  {r.researchedClean === null ? (
                    <span className="text-muted-foreground font-sans text-xs">{t("report.cmpNoPrice")}</span>
                  ) : (
                    <div>
                      <div>{formatUsd(r.researchedClean)}</div>
                      {r.marginBps !== null && (
                        <div className={cn("font-sans text-xs", r.marginBps >= 0 ? "text-go" : "text-stop")}>
                          {t(r.marginBps >= 0 ? "report.cmpAbove" : "report.cmpBelow", { pct: Math.abs(Math.round(r.marginBps / 100)) })}
                        </div>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-muted-foreground text-xs">{t("report.cmpNote")}</p>
        <p className="text-muted-foreground text-xs">{t("report.cmpHowTo")}</p>
      </CardContent>
    </Card>
  );
}
