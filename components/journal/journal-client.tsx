"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLocale, useT } from "@/lib/i18n/client";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { dealPnl, journalSummary, type JournalNumbers } from "@/lib/journal";
import { cn, formatBps, formatDate, formatUsd } from "@/lib/utils";

export interface JournalEntryView extends JournalNumbers {
  id: string;
  analysisId: string | null;
  vin: string | null;
  title: string;
  purchasedAt: string | null;
  soldAt: string | null;
  notes: string | null;
}

export type JournalDraft = Omit<JournalEntryView, "id"> & { id?: string };

/** One analysed auction the person can log a deal from. */
export interface JournalChoice {
  id: string;
  title: string;
  source: string | null;
  lot: string | null;
  verdict: string | null;
  createdAt: string;
  logged: boolean;
}

const MONEY_FIELDS = [
  "purchasePrice",
  "auctionFeesActual",
  "transportActual",
  "partsActual",
  "laborActual",
  "otherCostsActual",
  "salePrice",
  "estimatedRepair",
] as const satisfies readonly (keyof JournalNumbers)[];

function EntryDialog({ draft, choices, onClose }: { draft: JournalDraft; choices: JournalChoice[]; onClose: () => void }) {
  const router = useRouter();
  const t = useT();
  const intl = INTL_LOCALE[useLocale()];
  const [d, setD] = useState<JournalDraft>(draft);
  const [busy, setBusy] = useState(false);
  // A new deal can come from an analysed auction (the report's forecast comes in) or be typed in by hand; an old one is just edited.
  const [mode, setMode] = useState<"auction" | "manual">(draft.analysisId || (!draft.id && choices.length > 0) ? "auction" : "manual");
  const fromAuction = !d.id && mode === "auction";
  const autoPrice = useRef<number | null>(draft.purchasePrice);

  async function pick(id: string) {
    if (!id) {
      setD((x) => ({ ...x, analysisId: null, estimatedRepair: null, estimatedProfit: null, estimatedResale: null, estimatedMaxBid: null }));
      return;
    }
    const res = await fetch(`/api/journal/draft?analysisId=${encodeURIComponent(id)}`);
    const body = (await res.json().catch(() => ({}))) as { draft?: JournalDraft };
    if (!res.ok || !body.draft) return toast.error(t("journal.loadFailed"));
    const fresh = body.draft;
    // what the person typed stays (dates, notes, a price they changed); what came from the previous pick is replaced
    setD((x) => ({
      ...fresh,
      notes: x.notes,
      soldAt: x.soldAt,
      purchasedAt: x.purchasedAt ?? fresh.purchasedAt,
      purchasePrice: x.purchasePrice === null || x.purchasePrice === autoPrice.current ? fresh.purchasePrice : x.purchasePrice,
    }));
    autoPrice.current = fresh.purchasePrice;
  }

  function chooseMode(next: "auction" | "manual") {
    setMode(next);
    // by hand there is no report behind the deal, so its forecast goes too
    if (next === "manual")
      setD((x) => ({ ...x, analysisId: null, vin: null, estimatedRepair: null, estimatedProfit: null, estimatedResale: null, estimatedMaxBid: null }));
  }
  const setMoney = (k: keyof JournalNumbers, v: string) => setD((x) => ({ ...x, [k]: v.trim() === "" ? null : Number(v.replace(/[^\d-]/g, "")) }));

  async function save() {
    setBusy(true);
    const res = await fetch("/api/journal", {
      method: d.id ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(d),
    });
    setBusy(false);
    if (!res.ok) return toast.error(((await res.json()) as { error?: string }).error ?? t("journal.couldNotSave"));
    toast.success(t("common.saved"));
    onClose();
    router.replace("/app/journal");
    router.refresh();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{d.id ? t("journal.edit") : t("journal.log")}</DialogTitle>
        </DialogHeader>
        {!d.id && (
          <div className="bg-muted grid grid-cols-2 gap-1 rounded-full p-1 text-sm" role="tablist" aria-label={t("journal.log")}>
            {(["auction", "manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                data-testid={`journal-mode-${m}`}
                onClick={() => chooseMode(m)}
                className={cn(
                  "rounded-full px-3 py-1.5 font-medium transition-colors",
                  mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "auction" ? t("journal.fromAuction") : t("journal.byHand")}
              </button>
            ))}
          </div>
        )}
        {fromAuction && (
          <div className="space-y-3" data-testid="journal-auction-picker">
            {choices.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("journal.noAuctions")}</p>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="j-auction">{t("journal.auctionLabel")}</Label>
                <NativeSelect id="j-auction" data-testid="journal-auction-select" value={d.analysisId ?? ""} onChange={(e) => void pick(e.target.value)}>
                  <option value="">{t("journal.chooseAuction")}</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {[
                        c.title,
                        c.source ? `${t.dyn(`domain.source.${c.source}`, undefined, c.source)}${c.lot ? ` ${c.lot}` : ""}` : null,
                        formatDate(c.createdAt, intl),
                        c.verdict ? t.dyn(`domain.verdict.${c.verdict}`, undefined, c.verdict) : null,
                        c.logged ? t("journal.alreadyLogged") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {d.analysisId && (
              <div className="bg-muted/60 space-y-2 rounded-xl p-3 text-sm" data-testid="journal-forecast">
                <div className="font-medium">{t("journal.forecastTitle")}</div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
                  {(
                    [
                      ["journal.forecastMaxBid", d.estimatedMaxBid],
                      ["journal.forecastResale", d.estimatedResale],
                      ["journal.forecastRepair", d.estimatedRepair],
                      ["journal.forecastProfit", d.estimatedProfit],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-muted-foreground text-xs">{t(k)}</dt>
                      <dd className="num font-medium">{formatUsd(v)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-muted-foreground text-xs">{t("journal.addActuals")}</p>
              </div>
            )}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="j-title">{t("journal.vehicle")}</Label>
            <Input id="j-title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="2019 Audi A3" />
          </div>
          {MONEY_FIELDS.map((f) => (
            <div key={f} className="space-y-1.5">
              <Label htmlFor={`j-${f}`}>{t(`journal.${f}`)} ($)</Label>
              <Input id={`j-${f}`} inputMode="numeric" value={d[f] ?? ""} onChange={(e) => setMoney(f, e.target.value)} />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label htmlFor="j-bought">{t("journal.boughtOn")}</Label>
            <Input id="j-bought" type="date" value={d.purchasedAt?.slice(0, 10) ?? ""} onChange={(e) => setD({ ...d, purchasedAt: e.target.value || null })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="j-sold">{t("journal.soldOn")}</Label>
            <Input id="j-sold" type="date" value={d.soldAt?.slice(0, 10) ?? ""} onChange={(e) => setD({ ...d, soldAt: e.target.value || null })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="j-notes">{t("journal.notes")}</Label>
            <Textarea id="j-notes" rows={2} value={d.notes ?? ""} onChange={(e) => setD({ ...d, notes: e.target.value || null })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={busy || !d.title.trim()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Forecast against reality: the check on whether the report's numbers can be trusted, from the buyer's own deals. */
function ForecastScore({ summary }: { summary: ReturnType<typeof journalSummary> }) {
  const t = useT();
  const pct = (bps: number) => formatBps(Math.abs(bps), 0);
  const rows: { key: string; label: string; main: string; sub: string; n: number }[] = [
    {
      key: "repair",
      label: t("journal.scoreRepair"),
      n: summary.repairChecked,
      main: summary.medianRepairErrorBps !== null ? t("journal.scoreMedian", { pct: pct(summary.medianRepairErrorBps) }) : "—",
      sub:
        summary.avgRepairBiasBps !== null
          ? t(summary.avgRepairBiasBps >= 0 ? "journal.scoreOver" : "journal.scoreUnder", { n: summary.repairChecked, pct: pct(summary.avgRepairBiasBps) })
          : t("journal.scoreNone"),
    },
    {
      key: "resale",
      label: t("journal.scoreResale"),
      n: summary.resaleChecked,
      main: summary.medianResaleErrorBps !== null ? t("journal.scoreMedian", { pct: pct(summary.medianResaleErrorBps) }) : "—",
      sub:
        summary.avgResaleBiasBps !== null
          ? t(summary.avgResaleBiasBps >= 0 ? "journal.scoreOver" : "journal.scoreUnder", { n: summary.resaleChecked, pct: pct(summary.avgResaleBiasBps) })
          : t("journal.scoreNone"),
    },
    {
      key: "profit",
      label: t("journal.scoreProfit"),
      n: summary.profitChecked,
      main: summary.avgProfitGap !== null ? `${summary.avgProfitGap >= 0 ? "+" : "−"}${formatUsd(Math.abs(summary.avgProfitGap))}` : "—",
      sub:
        summary.avgProfitGap !== null
          ? t("journal.scoreProfitGap", {
              n: summary.profitChecked,
              amount: formatUsd(Math.abs(summary.avgProfitGap)),
              dir: t(summary.avgProfitGap >= 0 ? "journal.scoreHigher" : "journal.scoreLower"),
            })
          : t("journal.scoreNone"),
    },
    {
      key: "bid",
      label: t("journal.scoreBid"),
      n: summary.bidChecked,
      main: summary.bidChecked > 0 ? t("journal.scoreBidOf", { ok: summary.withinMaxBid, n: summary.bidChecked }) : "—",
      sub: summary.bidChecked > 0 ? "" : t("journal.scoreNone"),
    },
  ];
  const most = Math.max(...rows.map((r) => r.n));
  return (
    <Card data-testid="forecast-score">
      <CardHeader>
        <CardTitle className="text-base">{t("journal.scoreTitle")}</CardTitle>
        <p className="text-muted-foreground text-xs">{t("journal.scoreIntro")}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map((r) => (
            <div key={r.key} className="bg-surface-2 rounded-xl p-3" data-score={r.key}>
              <div className="text-muted-foreground text-xs">{r.label}</div>
              <div className="num mt-1 text-xl font-semibold">{r.main}</div>
              {r.sub && <div className="text-muted-foreground mt-0.5 text-xs">{r.sub}</div>}
            </div>
          ))}
        </div>
        {most > 0 && most < 20 && <p className="text-muted-foreground text-xs">{t("journal.scoreSmall")}</p>}
        <p className="text-muted-foreground text-xs">{t("journal.scoreNote")}</p>
      </CardContent>
    </Card>
  );
}

const EMPTY: JournalDraft = {
  analysisId: null,
  vin: null,
  title: "",
  purchasedAt: null,
  soldAt: null,
  notes: null,
  estimatedRepair: null,
  estimatedProfit: null,
  estimatedResale: null,
  estimatedMaxBid: null,
  purchasePrice: null,
  auctionFeesActual: null,
  transportActual: null,
  partsActual: null,
  laborActual: null,
  otherCostsActual: null,
  salePrice: null,
};

export function JournalClient({ entries, prefill, choices }: { entries: JournalEntryView[]; prefill: JournalDraft | null; choices: JournalChoice[] }) {
  const router = useRouter();
  const t = useT();
  const intl = INTL_LOCALE[useLocale()];
  const [editing, setEditing] = useState<JournalDraft | null>(prefill);
  const summary = journalSummary(entries);
  const chart = entries
    .map((e) => ({ name: e.title.slice(0, 18), estimated: e.estimatedRepair, actual: dealPnl(e).actualRepair }))
    .filter((r) => r.estimated !== null && r.actual !== null)
    .slice(0, 12);

  async function remove(id: string) {
    await fetch(`/api/journal?id=${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: t("journal.dealsLogged"), value: String(summary.deals), sub: t("journal.soldN", { n: summary.sold }) },
          { label: t("journal.totalProfit"), value: formatUsd(summary.totalProfit), sub: t("journal.saleMinusCosts") },
          { label: t("journal.avgRoi"), value: formatBps(summary.avgRoiBps), sub: t("journal.onSold") },
          {
            label: t("journal.accuracy"),
            value: summary.medianRepairErrorBps !== null ? `±${formatBps(summary.medianRepairErrorBps, 0)}` : "—",
            sub:
              summary.avgRepairBiasBps !== null
                ? t(summary.avgRepairBiasBps >= 0 ? "journal.ranOver" : "journal.ranUnder", { pct: formatBps(Math.abs(summary.avgRepairBiasBps), 0) })
                : t("journal.medianError"),
          },
        ].map((tile) => (
          <Card key={tile.label}>
            <CardContent>
              <div className="text-muted-foreground text-xs">{tile.label}</div>
              <div className="text-2xl font-semibold">{tile.value}</div>
              <div className="text-muted-foreground text-xs">{tile.sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <ForecastScore summary={summary} />

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">{t("journal.deals")}</CardTitle>
          <Button size="sm" onClick={() => setEditing(EMPTY)}>
            <PlusIcon /> {t("journal.log")}
          </Button>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("journal.emptyBody")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("journal.vehicle")}</TableHead>
                  <TableHead className="text-right">{t("journal.allIn")}</TableHead>
                  <TableHead className="text-right">{t("journal.sale")}</TableHead>
                  <TableHead className="text-right">{t("journal.profit")}</TableHead>
                  <TableHead className="text-right">{t("journal.roi")}</TableHead>
                  <TableHead className="text-right">{t("journal.repairVsEst")}</TableHead>
                  <TableHead className="text-right">{t("journal.saleVsEst")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody className="num">
                {entries.map((e) => {
                  const p = dealPnl(e);
                  return (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="font-medium">
                          {e.analysisId ? (
                            <Link className="hover:underline" href={`/app/analyses/${e.analysisId}`}>
                              {e.title}
                            </Link>
                          ) : (
                            e.title
                          )}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {e.soldAt
                            ? t("journal.soldDate", { date: formatDate(e.soldAt, intl) })
                            : e.purchasedAt
                              ? t("journal.boughtDate", { date: formatDate(e.purchasedAt, intl) })
                              : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{formatUsd(p.totalCost)}</TableCell>
                      <TableCell className="text-right">{formatUsd(e.salePrice)}</TableCell>
                      <TableCell className={cn("text-right font-medium", (p.profit ?? 0) < 0 && "text-stop")}>{formatUsd(p.profit)}</TableCell>
                      <TableCell className="text-right">{formatBps(p.roiBps)}</TableCell>
                      <TableCell className={cn("text-right", p.repairErrorBps !== null && Math.abs(p.repairErrorBps) > 2000 && "text-caution")}>
                        {p.repairErrorBps !== null ? `${p.repairErrorBps > 0 ? "+" : ""}${formatBps(p.repairErrorBps, 0)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.resaleErrorBps !== null ? `${p.resaleErrorBps > 0 ? "+" : ""}${formatBps(p.resaleErrorBps, 0)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.edit")} onClick={() => setEditing(e)}>
                          <PencilIcon className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.delete")} onClick={() => void remove(e.id)}>
                          <Trash2Icon className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {chart.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("journal.chartTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-muted-foreground mb-2 flex gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: "var(--series-1)" }} /> {t("journal.estimated")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: "var(--series-2)" }} /> {t("journal.actual")}
              </span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 4, right: 8, bottom: 4, left: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={{ stroke: "var(--chart-axis)" }} tickLine={false} />
                  <YAxis
                    tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    content={({ active, payload, label }) =>
                      active && payload?.length ? (
                        <div className="bg-popover rounded-md border px-3 py-2 text-xs shadow-md">
                          <div className="font-medium">{String(label)}</div>
                          {payload.map((p) => (
                            <div key={String(p.dataKey)}>
                              {p.dataKey === "estimated" ? t("journal.estimated") : t("journal.actual")}: {formatUsd(Number(p.value))}
                            </div>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  <Bar dataKey="estimated" fill="var(--series-1)" maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="actual" fill="var(--series-2)" maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
      {editing && <EntryDialog draft={editing} choices={choices} onClose={() => setEditing(null)} />}
    </div>
  );
}
