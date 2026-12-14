"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useMemo } from "react";

import { TileTitle } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { goBid, scoreBreakdown, verdictChecks, type CheckKey, type VerdictCheck } from "@/lib/calc/insights";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";
import { Term } from "./terms";

type T = ReturnType<typeof useT>;

/** What was measured and the limit it is held to, as one short line (the numbers come from the engine, only the words are here). */
function detail(t: T, c: VerdictCheck, max: number | null): string {
  switch (c.key) {
    case "hardStops":
      return c.ok ? t("ov.cs.hardNone") : t("ov.cs.yes");
    case "reachesTarget":
      return c.ok ? t("ov.cs.targetOk") : t("ov.cs.targetNo");
    case "belowMax":
      if (c.value === null) return t("ov.cs.noBidYet");
      return c.ok ? t("ov.cs.belowOk", { max: formatUsd(max) }) : t("ov.cs.belowNo", { max: formatUsd(max) });
    case "severity":
      return `${c.value} / 10 · ${t("ov.cs.limitN", { n: c.limit ?? 0 })}`;
    case "frameFlood":
      return c.ok ? t("ov.cs.noneSeen") : t("ov.cs.suspected");
    case "confidence":
      return `${c.value}% · ${t("ov.cs.needsPct", { n: c.limit ?? 0 })}`;
    case "headroom":
      return c.value === null ? t("ov.cs.noBidYet") : `${c.value}% · ${t("ov.cs.needsPct", { n: c.limit ?? 0 })}`;
    case "highFlags":
      return `${c.value} · ${t("ov.cs.limitN", { n: c.limit ?? 0 })}`;
    case "worstLoss":
      return `${c.value}% · ${t("ov.cs.limitPct", { n: c.limit ?? 0 })}`;
  }
}

const TERM_FOR: Partial<Record<CheckKey, "headroom" | "cases">> = { headroom: "headroom", worstLoss: "cases" };

/** The nine rules behind the verdict, each with what was measured and whether it passed. */
export function WhyTile() {
  const { calc, built } = useReport();
  const t = useT();
  const checks = useMemo(() => (calc && built ? verdictChecks(built.input, calc) : []), [calc, built]);
  if (!calc || checks.length === 0) return null;
  const bad = checks.filter((c) => !c.ok).length;
  return (
    <Card tone="paper" className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 2 }} data-testid="why-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <TileTitle>{t("ov.whyTitle")}</TileTitle>
        <span className={cn("text-xs font-semibold", bad ? "text-stop" : "text-go")}>
          {bad ? t("ov.checksSummary", { n: checks.length, bad }) : t("ov.checksAllClear", { n: checks.length })}
        </span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {checks.map((c) => {
          const k = TERM_FOR[c.key];
          const label = t(`ov.ck.${c.key}`);
          return (
            <li key={c.key} className={cn("flex items-center gap-3 rounded-2xl px-3.5 py-3", c.ok ? "bg-muted" : "bg-stop-soft")}>
              <span
                className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[#111]", c.ok ? "bg-go-fill" : "bg-stop-fill")}
                role="img"
                aria-label={c.ok ? t("ov.cs.passed") : t("ov.cs.failed")}
              >
                {c.ok ? <CheckIcon className="size-3.5" strokeWidth={3} /> : <XIcon className="size-3.5" strokeWidth={3} />}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium">{k ? <Term k={k}>{label}</Term> : label}</div>
                <div className="text-muted-foreground num text-xs">{detail(t, c, calc.maxBid)}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** For a "be cautious" or "walk away" verdict: the highest bid that would read Go, and what you would expect to make there. */
export function ToGoTile() {
  const { calc, built } = useReport();
  const t = useT();
  const go = useMemo(() => (calc && built ? goBid(built.input, built.settings, calc) : null), [calc, built]);
  if (!go) return null;
  return (
    <Card tone="accent" className="rise gap-2 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 3 }} data-testid="to-go-card">
      <TileTitle>{t("ov.toGoTitle")}</TileTitle>
      <div className="text-sm font-medium">{t("ov.toGoBid")}</div>
      <div className="display num text-5xl leading-none sm:text-6xl">{formatUsd(go.bid)}</div>
      <div className="text-sm font-medium">{t("ov.toGoProfit", { amount: formatUsd(go.expectedProfit) })}</div>
      <p className="mt-2 text-xs opacity-70">{t("ov.toGoNote")}</p>
    </Card>
  );
}

/** The score as 100 minus its reasons, one bar per reason. */
export function ScoreBuiltTile() {
  const { calc, built } = useReport();
  const t = useT();
  const parts = useMemo(() => (calc && built ? scoreBreakdown(built.input, calc) : []), [calc, built]);
  if (!calc || parts.length === 0) return null;
  const biggest = Math.max(1, ...parts.map((p) => Math.abs(p.points)));
  return (
    <Card tone="ink" className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 4 }} data-testid="score-built">
      <TileTitle>
        <Term k="score">{t("ov.scoreBuiltTitle", { n: calc.dealScore })}</Term>
      </TileTitle>
      <ul className="grid gap-3 text-sm">
        <li className="flex items-center justify-between">
          <span className="text-muted-foreground">{t("ov.scoreStart")}</span>
          <span className="num font-semibold">100</span>
        </li>
        {parts.map((p) => {
          const n = Math.round(Math.abs(p.points) * 10) / 10;
          return (
            <li key={p.key} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] items-center gap-3">
              <span>{t(`ov.sc.${p.key}`, { n })}</span>
              <div className="bg-foreground/10 h-2 overflow-hidden rounded-full" aria-hidden="true">
                <div
                  className="grow-x h-full rounded-full"
                  style={{ width: `${Math.max(4, (Math.abs(p.points) / biggest) * 100)}%`, background: p.points > 0 ? "var(--go-fill)" : "var(--brand)" }}
                />
              </div>
            </li>
          );
        })}
        <li className="flex items-center justify-between border-t pt-3">
          <span className="font-medium">{t("ov.scoreTile")}</span>
          <span className="num text-xl font-semibold">{calc.dealScore}</span>
        </li>
      </ul>
    </Card>
  );
}
