"use client";

import { ArrowRightIcon } from "lucide-react";
import { useMemo } from "react";

import { TileTitle } from "@/components/dashboard/widgets";
import { CountTo } from "@/components/motion/count-to";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/misc";
import { applyBps } from "@/lib/calc/money";
import { lineCost, lineIncludedInScenario } from "@/lib/calc/repair";
import type { DamageZone, RepairLineItem } from "@/lib/domain/schemas";
import { useT } from "@/lib/i18n/client";
import { trPart, trText } from "@/lib/i18n/generated";
import { cn, formatBps, formatUsd, shortUsd } from "@/lib/utils";

import { DamageZoneMap, zoneSeverities } from "./damage-zone-map";
import { useReport } from "./report-context";
import { Term } from "./terms";

/** A thin meter: a label, a value and a bar filled to `share` (0 to 1). */
function Meter({ label, value, share, tone }: { label: string; value: string; share: number; tone: "go" | "caution" | "stop" }) {
  const fill = tone === "go" ? "var(--go-fill)" : tone === "caution" ? "var(--caution-fill)" : "var(--stop-fill)";
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="num font-semibold">{value}</span>
      </div>
      <div className="bg-foreground/10 h-2 overflow-hidden rounded-full" role="img" aria-label={`${label}: ${value}`}>
        <div className="grow-x h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, share * 100))}%`, background: fill }} />
      </div>
    </div>
  );
}

function sevTone(sev: number): "go" | "caution" | "stop" {
  return sev >= 7 ? "stop" : sev >= 4 ? "caution" : "go";
}

/** What the AI found, tied to a numbered map of the car: where it is, how bad, and what it could not judge. */
export function AiPhotosTile({ onOpenTab }: { onOpenTab?: (tab: string) => void }) {
  const { view, lineItems } = useReport();
  const t = useT();
  const d = view.damage;
  const sev = useMemo(() => zoneSeverities(d, lineItems), [d, lineItems]);
  const zones = (Object.entries(sev) as [DamageZone, number][])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const badges = Object.fromEntries(zones.map(([z], i) => [z, i + 1])) as Partial<Record<DamageZone, number>>;
  const described = new Map((d?.impact_zones ?? []).map((z) => [z.zone, z.description]));
  const hidden = [...(d?.likely_hidden_damage ?? [])].sort((a, b) => b.probability - a.probability)[0];
  const missing = d?.photo_coverage.missing_critical_angles ?? [];
  const blind = view.damageFromPhotos && missing.some((m) => /under|engine/i.test(m));
  return (
    <Card tone="ink" className="rise gap-5 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 0 }} data-testid="damage-card">
      <div className="flex items-start justify-between gap-3">
        <TileTitle>{t("ov.aiSawTitle")}</TileTitle>
        {onOpenTab && (
          <Button size="sm" variant="ghost" className="-mt-1 -mr-2 shrink-0" onClick={() => onOpenTab("damage")}>
            {t("report.damageDetails")} <ArrowRightIcon />
          </Button>
        )}
      </div>
      {zones.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("report.noZones")}</p>
      ) : (
        <div className="grid items-center gap-6 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] md:gap-7">
          <div className="bg-surface-2 mx-auto w-full max-w-[11rem] rounded-[1.25rem] p-4">
            <DamageZoneMap severities={sev} selected={null} onSelect={() => onOpenTab?.("damage")} compact badges={badges} />
          </div>
          <ol className="divide-border min-w-0 divide-y" aria-label={t("ov.aiSawTitle")}>
            {zones.map(([z, n], i) => (
              <li key={z} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-3 py-3 first:pt-0">
                <span className="bg-brand num grid size-7 place-items-center rounded-full text-[0.8rem] font-bold text-[#111]">{i + 1}</span>
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{t(`report.zone.${z}`)}</span>
                    <span
                      className={cn(
                        "num shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#111]",
                        sevTone(n) === "stop" ? "bg-stop-fill" : sevTone(n) === "caution" ? "bg-caution-fill" : "bg-go-fill",
                      )}
                    >
                      {t("ov.outOf10", { n })}
                    </span>
                  </div>
                  {described.get(z) && <div className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-snug">{trText(t, described.get(z)!)}</div>}
                </div>
              </li>
            ))}
            {hidden && (
              <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-3 py-3">
                <span
                  className="border-caution text-caution grid size-7 place-items-center rounded-full border-2 border-dashed text-sm font-bold"
                  aria-hidden="true"
                >
                  ?
                </span>
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {trPart(t, hidden.part_name)}
                      <span className="bg-caution/20 text-caution ml-2 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold">{t("ov.hiddenTag")}</span>
                    </span>
                    <span className="num text-caution shrink-0 text-xs font-semibold">{t("ov.chance", { pct: Math.round(hidden.probability * 100) })}</span>
                  </div>
                  <div className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-snug">{trText(t, hidden.reason)}</div>
                </div>
              </li>
            )}
            {blind && (
              <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-3 py-3 last:pb-0">
                <span
                  className="border-caution text-caution grid size-7 place-items-center rounded-full border-2 border-dashed text-sm font-bold"
                  aria-hidden="true"
                >
                  ?
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium">{t("ov.underbody")}</div>
                  <div className="text-muted-foreground text-xs">{t("ov.notJudged")}</div>
                </div>
              </li>
            )}
          </ol>
        </div>
      )}
      {d && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Meter
            label={t("ov.severityLabel")}
            value={t("ov.outOf10", { n: d.severity_score })}
            share={d.severity_score / 10}
            tone={sevTone(d.severity_score)}
          />
          <Meter
            label={t("ov.confidenceLabel")}
            value={`${Math.round(d.overall_confidence * 100)}%`}
            share={d.overall_confidence}
            tone={d.overall_confidence >= 0.7 ? "go" : d.overall_confidence >= 0.5 ? "caution" : "stop"}
          />
        </div>
      )}
      {!view.damageFromPhotos && <p className="text-muted-foreground text-xs">{t("ov.aiSawFromText")}</p>}
    </Card>
  );
}

const PURCHASE = ["bid", "fees", "broker", "tax", "duty"];
const REPAIRS = ["parts", "labor", "paint", "sublets", "contingency"];

/** Where the resale value goes at the max bid: purchase, repairs, everything else, and what is left. */
export function MoneyTile() {
  const { calc } = useReport();
  const t = useT();
  if (!calc || calc.maxBid === null) return null;
  const sum = (keys: string[] | null) =>
    -calc.waterfall
      .filter((r) => r.key !== "resale" && r.key !== "profit" && (keys ? keys.includes(r.key) : !PURCHASE.includes(r.key) && !REPAIRS.includes(r.key)))
      .reduce((a, r) => a + r.amount, 0);
  const resale = calc.waterfall.find((r) => r.key === "resale")?.amount ?? 0;
  const profit = calc.waterfall.find((r) => r.key === "profit")?.amount ?? 0;
  const purchase = sum(PURCHASE);
  const repairs = sum(REPAIRS);
  const other = sum(null);
  const pct = (v: number) => (resale ? Math.round((v / resale) * 100) : 0);
  const total = Math.max(1, purchase + repairs + other + Math.max(profit, 0));
  const parts = [
    { key: "purchase", label: t("ov.purchaseFees"), value: purchase, color: "var(--foreground)" },
    { key: "repairs", label: t("ov.repairs"), value: repairs, color: "var(--brand)" },
    { key: "other", label: t("ov.transportOther"), value: other, color: "var(--muted-foreground)" },
    ...(profit > 0 ? [{ key: "profit", label: t("ov.yourProfit"), value: profit, color: "var(--go-fill)" }] : []),
  ];
  return (
    <Card tone="ink" className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 1 }} data-testid="money-card">
      <div className="flex items-start justify-between gap-3">
        <TileTitle>{t("report.whereMoneyGoes")}</TileTitle>
        <span className="text-muted-foreground text-xs">
          {t("ov.resaleValue")}{" "}
          <span className="text-foreground num font-semibold">
            <CountTo value={resale} format={formatUsd} />
          </span>
        </span>
      </div>
      <div className="flex h-12 gap-[3px]" role="img" aria-label={t("report.whereMoneyGoes")}>
        {parts.map((p, i) => (
          <div
            key={p.key}
            className={cn(
              "num grid min-w-2 items-center overflow-hidden text-[0.8rem] font-semibold whitespace-nowrap",
              i === 0 ? "rounded-l-full rounded-r-xl" : i === parts.length - 1 ? "rounded-l-xl rounded-r-full" : "rounded-xl",
            )}
            style={{ width: `${(p.value / total) * 100}%`, background: p.color, color: p.key === "purchase" ? "var(--background)" : "#111" }}
          >
            <span className="px-2.5">{(p.value / total) * 100 > 12 ? shortUsd(p.value) : ""}</span>
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {parts.map((p) => (
          <div key={p.key} className="bg-surface-2 rounded-2xl px-4 py-3">
            <dt className="text-muted-foreground flex items-center gap-2 text-xs">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden="true" />
              {p.label}
            </dt>
            <dd className="num mt-1 text-xl font-medium tracking-tight">
              {formatUsd(p.value)} <span className="text-muted-foreground text-xs font-normal">{pct(p.value)}%</span>
            </dd>
          </div>
        ))}
        {profit <= 0 && (
          <div className="bg-stop-fill rounded-2xl px-4 py-3 text-[#111]">
            <dt className="text-xs">{t("ov.yourLoss")}</dt>
            <dd className="num mt-1 text-xl font-medium tracking-tight">{formatUsd(-profit)}</dd>
          </div>
        )}
      </dl>
      <Disclosure title={t("ov.everyLine")} testId="cost-lines">
        <ul className="divide-border divide-y text-sm">
          {calc.waterfall
            .filter((r) => r.key !== "resale" && r.key !== "profit" && r.amount !== 0)
            .map((r) => (
              <li key={r.key} className="flex justify-between py-1.5">
                <span className="text-muted-foreground">{t.dyn(`gen.waterfall.${r.key}`, undefined, r.label)}</span>
                <span className="num">{formatUsd(-r.amount)}</span>
              </li>
            ))}
          <li className="flex justify-between py-1.5 font-semibold">
            <span>{t("ov.allIn")}</span>
            <span className="num">{formatUsd(purchase + repairs + other)}</span>
          </li>
        </ul>
      </Disclosure>
    </Card>
  );
}

/** Worst, expected and best profit at the max bid on one track, with the three things that move it most. */
export function RangeTile() {
  const { calc, assumptions } = useReport();
  const t = useT();
  if (!calc || calc.maxBid === null) return null;
  const { worst, expected, best } = calc.scenarios;
  const w = worst.profitAtMaxBid;
  const e = expected.profitAtMaxBid;
  const b = best.profitAtMaxBid;
  if (w === null || e === null || b === null) return null;
  const lo = Math.min(w, 0);
  const hi = Math.max(b, 0);
  const span = Math.max(1, hi - lo);
  const pos = (v: number) => 6 + (88 * (v - lo)) / span;
  const rows = [
    { key: "worst", label: t("domain.scenario.worst"), v: w, roi: worst.roiAtMaxBidBps, dot: "var(--stop)", text: "text-stop" },
    { key: "expected", label: t("domain.scenario.expected"), v: e, roi: expected.roiAtMaxBidBps, dot: "var(--foreground)", text: "" },
    { key: "best", label: t("domain.scenario.best"), v: b, roi: best.roiAtMaxBidBps, dot: "var(--go)", text: "text-go" },
  ] as const;

  // What would move the profit, in dollars at this bid (about: the engine is not re-run for each).
  const rb = expected.repairBreakdown;
  const subtotal = rb.parts + rb.labor + rb.paintMaterials + rb.sublets;
  const contingencyBps = subtotal > 0 ? Math.round((rb.contingency / subtotal) * 10000) : 0;
  const resale10 = applyBps(expected.resale, 1000);
  const moves = [
    { key: "hidden", label: t("ov.moveHidden"), v: Math.min(0, w - e) },
    { key: "resale", label: t("ov.moveResale"), v: -(resale10 - applyBps(resale10, assumptions.sellingCostBps)) },
    { key: "parts", label: t("ov.moveParts"), v: -applyBps(applyBps(rb.parts, 2000), 10000 + contingencyBps) },
  ];
  const maxMove = Math.max(1, ...moves.map((m) => Math.abs(m.v)));
  return (
    <Card tone="paper" className="rise gap-6 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 0 }} data-testid="scenario-card">
      <div className="flex items-start justify-between gap-3">
        <TileTitle>{t("ov.rangeTitle", { amount: formatUsd(calc.maxBid) })}</TileTitle>
        <span className="text-muted-foreground text-xs">{t("ov.rangeHint")}</span>
      </div>
      <div className="relative mx-1 h-10" role="img" aria-label={t("ov.rangeHint")}>
        <div className="bg-foreground/10 absolute inset-x-0 top-4 h-2.5 rounded-full" />
        <div className="bg-foreground/20 absolute top-4 h-2.5 rounded-full" style={{ left: `${pos(w)}%`, width: `${pos(b) - pos(w)}%` }} />
        <div className="bg-foreground absolute top-2.5 h-6 w-0.5" style={{ left: `${pos(0)}%` }} />
        {rows.map((r) => (
          <span
            key={r.key}
            className="absolute top-[0.8rem] size-[1.1rem] -translate-x-1/2 rounded-full border-[3px] border-white"
            style={{ left: `${pos(r.v)}%`, background: r.dot }}
          />
        ))}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {rows.map((r) => (
          <div key={r.key}>
            <dt className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span className="size-2 rounded-full" style={{ background: r.dot }} aria-hidden="true" />
              {r.label}
            </dt>
            <dd className={cn("num mt-1 text-[1.35rem] leading-none font-medium tracking-tight sm:text-[1.7rem]", r.text)}>{formatUsd(r.v)}</dd>
            <dd className="text-muted-foreground mt-1.5 text-xs">{r.roi === null ? "—" : t("ov.returnPct", { pct: formatBps(r.roi) })}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-3 border-t pt-5">
        <TileTitle>{t("ov.movesTitle")}</TileTitle>
        {moves.map((m) => (
          <div key={m.key}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{m.label}</span>
              <span className="num font-semibold">≈ {formatUsd(m.v)}</span>
            </div>
            <div className="bg-foreground/10 h-2 overflow-hidden rounded-full">
              <div className="bg-stop-fill h-full rounded-full" style={{ width: `${Math.max(3, (Math.abs(m.v) / maxMove) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

const DONUT = [
  { key: "parts", color: "var(--foreground)" },
  { key: "labor", color: "color-mix(in oklab, var(--foreground) 70%, transparent)" },
  { key: "paintMaterials", color: "color-mix(in oklab, var(--foreground) 45%, transparent)" },
  { key: "sublets", color: "color-mix(in oklab, var(--foreground) 28%, transparent)" },
  { key: "contingency", color: "var(--brand)" },
] as const;

const SOURCE_KEY: Record<RepairLineItem["priceOrigin"], "ov.srcMarket" | "ov.srcReference" | "ov.srcAi" | "ov.srcUser" | "ov.srcFixture"> = {
  MARKET: "ov.srcMarket",
  REFERENCE: "ov.srcReference",
  AI_ESTIMATE: "ov.srcAi",
  USER: "ov.srcUser",
  FIXTURE: "ov.srcFixture",
};

/** The repair bill as a ring of what it is made of, and the five parts that cost most. */
export function RepairTiles({ onOpenTab }: { onOpenTab?: (tab: string) => void }) {
  const { calc, lineItems, assumptions } = useReport();
  const t = useT();
  if (!calc) return null;
  const e = calc.scenarios.expected;
  const b = e.repairBreakdown;
  const label = {
    parts: t("ov.rParts"),
    labor: t("ov.rLabor"),
    paintMaterials: t("ov.rPaint"),
    sublets: t("ov.rSublets"),
    contingency: t("ov.rReserve"),
  } as const;
  const total = Math.max(1, e.repair);
  const R = 62;
  const C = 2 * Math.PI * R;
  const arcs = DONUT.reduce<{ key: string; color: string; len: number; start: number }[]>((list, d) => {
    const prev = list[list.length - 1];
    const len = ((d.key === "paintMaterials" ? b.paintMaterials : b[d.key]) / total) * C;
    return [...list, { key: d.key, color: d.color, len, start: prev ? prev.start + prev.len : 0 }];
  }, []);
  const rates = {
    partsSourcePreference: assumptions.partsSourcePreference,
    partsDiscountBps: assumptions.partsDiscountBps,
    laborRate: assumptions.laborRate,
    paintMaterialsPerHour: assumptions.paintMaterialsPerHour,
  };
  const top = lineItems
    .filter((l) => l.included && l.kind === "PART" && (lineIncludedInScenario(l, "expected") || lineIncludedInScenario(l, "worst")))
    .map((l) => ({ l, cost: lineCost(l, lineIncludedInScenario(l, "expected") ? "expected" : "worst", rates) }))
    .sort((a, c) => c.cost - a.cost)
    .slice(0, 5);
  const topMax = Math.max(1, ...top.map((x) => x.cost));
  return (
    <div className="grid items-stretch gap-2.5 xl:grid-cols-2">
      <Card tone="ink" className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 2 }} data-testid="repair-card">
        <div className="flex items-start justify-between gap-3">
          <TileTitle>{t("ov.repairTitle")}</TileTitle>
          {onOpenTab && (
            <Button size="sm" variant="ghost" className="-mt-1 -mr-2 shrink-0" onClick={() => onOpenTab("repair")}>
              {t("ov.repairTabLink")} <ArrowRightIcon />
            </Button>
          )}
        </div>
        <div className="my-auto flex flex-wrap items-center justify-center gap-x-8 gap-y-4 py-2">
          <svg viewBox="0 0 170 170" className="size-44 shrink-0" role="img" aria-label={`${t("ov.repairTitle")}: ${formatUsd(e.repair)}`}>
            <g transform="rotate(-90 85 85)">
              {arcs.map((a) => (
                <circle
                  key={a.key}
                  cx="85"
                  cy="85"
                  r={R}
                  fill="none"
                  strokeWidth="22"
                  stroke={a.color}
                  strokeDasharray={`${Math.max(0, a.len - 2)} ${C}`}
                  strokeDashoffset={-a.start}
                />
              ))}
            </g>
            <text x="85" y="82" textAnchor="middle" className="fill-foreground num text-[19px] font-medium">
              {formatUsd(e.repair)}
            </text>
            <text x="85" y="102" textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {t("ov.repairsCenter")}
            </text>
          </svg>
          <ul className="grid min-w-[11rem] flex-1 gap-2.5 text-sm">
            {DONUT.map((s) => {
              const v = s.key === "paintMaterials" ? b.paintMaterials : b[s.key];
              return (
                <li key={s.key} className="flex items-center gap-2.5">
                  <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} aria-hidden="true" />
                  <span>{s.key === "contingency" ? <Term k="reserve">{label[s.key]}</Term> : label[s.key]}</span>
                  <span className="num ml-auto font-medium">{formatUsd(v)}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="text-muted-foreground num text-xs">
          <Term k="cases">
            {t("ov.bestExpectedWorst", {
              best: formatUsd(calc.scenarios.best.repair),
              expected: formatUsd(e.repair),
              worst: formatUsd(calc.scenarios.worst.repair),
            })}
          </Term>
        </p>
      </Card>
      <Card tone="ink" className="rise gap-2 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 3 }}>
        <TileTitle>{t("ov.biggestTitle")}</TileTitle>
        <ul className="divide-border divide-y">
          {top.map(({ l, cost }) => (
            <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4rem] items-center gap-3 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {trPart(t, l.partName)}
                  {l.origin === "HIDDEN_LIKELY" && (
                    <span className="bg-caution/20 text-caution ml-2 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold">{t("ov.hiddenTag")}</span>
                  )}
                </div>
                <div className="text-muted-foreground text-xs">{t(SOURCE_KEY[l.priceOrigin])}</div>
              </div>
              <div className="bg-foreground/10 h-1.5 overflow-hidden rounded-full" role="img" aria-label={`${Math.round(l.probability * 100)}%`}>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(4, l.probability * 100)}%`,
                    background: l.origin === "HIDDEN_LIKELY" ? "var(--caution-fill)" : "var(--foreground)",
                  }}
                />
              </div>
              <span className="num text-right text-sm font-medium" style={{ opacity: 0.4 + 0.6 * (cost / topMax) }}>
                {formatUsd(cost)}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-auto pt-2 text-xs">{t("ov.chanceNote")}</p>
      </Card>
    </div>
  );
}
