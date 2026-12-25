"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownUpIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { BidLoader, EyeIcon } from "@/components/icons";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CarVisual } from "@/components/vehicle/car-art";
import type { CompareRow } from "@/lib/analysis/batch";
import { useT } from "@/lib/i18n/client";
import { countdownLabel, damageLabel } from "@/lib/i18n/labels";
import { cn, formatBps, formatUsd } from "@/lib/utils";

type SortKey = "dealScore" | "maxBid" | "expectedProfit" | "roiBps" | "headroomBps" | "severity" | "saleDate";

const COLS = [
  { key: "saleDate", label: "colSale" },
  { key: "maxBid", label: "colMax" },
  { key: "headroomBps", label: "colHeadroom" },
  { key: "expectedProfit", label: "colProfit" },
  { key: "roiBps", label: "colRoi" },
  { key: "severity", label: "colSeverity" },
  { key: "dealScore", label: "colScore" },
] as const satisfies readonly { key: SortKey; label: string }[];

function value(r: CompareRow, k: SortKey): number {
  if (k === "saleDate") return r.saleDate ? -new Date(r.saleDate).getTime() : -Infinity;
  if (k === "severity") return r.severity === null ? -Infinity : -r.severity;
  return r[k] ?? -Infinity;
}

export function CompareTable({ batchId, initial }: { batchId: string; initial: CompareRow[] }) {
  const t = useT();
  const [sort, setSort] = useState<SortKey>("dealScore");
  const [desc, setDesc] = useState(true);
  const { data } = useQuery({
    queryKey: ["batch", batchId],
    queryFn: async () => ((await (await fetch(`/api/batches/${batchId}`, { cache: "no-store" })).json()) as { rows: CompareRow[] }).rows,
    initialData: initial,
    refetchInterval: (q) => ((q.state.data ?? []).some((r) => (r.status === "QUEUED" || r.status === "RUNNING") && !r.needsInput) ? 1500 : false),
  });
  const rows = useMemo(() => {
    const done = (data ?? []).filter((r) => r.status === "COMPLETED");
    const other = (data ?? []).filter((r) => r.status !== "COMPLETED");
    done.sort((a, b) => (desc ? value(b, sort) - value(a, sort) : value(a, sort) - value(b, sort)));
    return [...done, ...other];
  }, [data, sort, desc]);

  async function watch(id: string) {
    const res = await fetch("/api/watchlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ analysisId: id }) });
    if (res.ok) toast.success(t("compare.addedToWatchlist"));
    else toast.error(((await res.json()) as { error?: string }).error ?? t("dash.failed"));
  }

  return (
    <Table data-testid="compare-table">
      <TableHeader>
        <TableRow>
          <TableHead>{t("compare.vehicle")}</TableHead>
          <TableHead>{t("compare.verdict")}</TableHead>
          {COLS.map((c) => (
            <TableHead key={c.key} className="text-right">
              <button
                type="button"
                className={cn("hover:text-foreground inline-flex items-center gap-1", sort === c.key && "text-foreground")}
                onClick={() => {
                  if (sort === c.key) setDesc(!desc);
                  else {
                    setSort(c.key);
                    setDesc(true);
                  }
                }}
              >
                {t(`compare.${c.label}`)} <ArrowDownUpIcon className="size-3" />
              </button>
            </TableHead>
          ))}
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={r.id}>
            <TableCell>
              <Link href={`/app/analyses/${r.id}`} className="flex items-center gap-3">
                <CarVisual
                  {...r.visual}
                  fallback="placeholder"
                  label={r.title}
                  scanning={r.status === "RUNNING" || r.status === "QUEUED"}
                  className="aspect-[16/10] w-20 shrink-0 rounded-lg border"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-medium">
                    {r.status === "COMPLETED" && i === 0 && sort === "dealScore" && desc && <Badge variant="go">{t("compare.best")}</Badge>}
                    <span className="max-w-48 truncate">{r.title}</span>
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {[
                      r.damage ? damageLabel(t, r.damage).toLowerCase() : null,
                      r.title_ ? t.dyn(`domain.title.${r.title_}`, undefined, r.title_).toLowerCase() : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </Link>
            </TableCell>
            {r.status === "COMPLETED" && r.verdict ? (
              <>
                <TableCell>
                  <VerdictBadge verdict={r.verdict} />
                </TableCell>
                <TableCell className="text-right text-xs">{countdownLabel(t, r.saleDate)}</TableCell>
                <TableCell className="num text-right font-semibold">{formatUsd(r.maxBid)}</TableCell>
                <TableCell className={cn("num text-right", (r.headroomBps ?? 0) < 1500 && "text-caution")}>{formatBps(r.headroomBps, 0)}</TableCell>
                <TableCell className={cn("num text-right", (r.expectedProfit ?? 0) < 0 && "text-stop")}>{formatUsd(r.expectedProfit)}</TableCell>
                <TableCell className="num text-right">{formatBps(r.roiBps)}</TableCell>
                <TableCell className="num text-right">{r.severity ?? "—"}/10</TableCell>
                <TableCell className="num text-right font-semibold">{r.dealScore ?? "—"}</TableCell>
                <TableCell>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={t("compare.addToWatchlist")} onClick={() => void watch(r.id)}>
                    <EyeIcon className="size-4" />
                  </Button>
                </TableCell>
              </>
            ) : (
              <TableCell colSpan={COLS.length + 2} className="text-muted-foreground text-sm">
                {r.status === "FAILED" ? (
                  <Badge variant="stop">{t("dash.failed")}</Badge>
                ) : r.needsInput ? (
                  <Link href={`/app/analyses/${r.id}`} className="underline">
                    {t("compare.needsDetails")}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <BidLoader className="size-3.5" /> {t("compare.analyzing", { pct: r.progress })}
                  </span>
                )}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
