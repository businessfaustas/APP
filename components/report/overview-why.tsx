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
    <Card className="rise gap-4 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 2 }} data-testid="why-card">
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

/**
 * The score as a waterfall on a 0 to 100 scale: every reason takes its piece off the end of what was left (or adds one back), and the last
 * bar is what remains. The pieces are drawn where they fall, so they line up with the bar above them.
 */
export function ScoreBuiltTile() {
  const { calc, built } = useReport();
  const t = useT();
  const parts = useMemo(() => (calc && built ? scoreBreakdown(built.input, calc) : []), [calc, built]);
  if (!calc || parts.length === 0) return null;
  const at = (v: number) => Math.max(0, Math.min(100, v));
  const rows = parts.reduce<{ key: (typeof parts)[number]["key"]; n: number; gain: boolean; left: number; width: number; after: number }[]>((acc, p) => {
    const before = acc.at(-1)?.after ?? 100;
    const after = before + p.points;
    const [lo, hi] = [at(Math.min(before, after)), at(Math.max(before, after))];
    acc.push({ key: p.key, n: Math.round(Math.abs(p.points) * 10) / 10, gain: p.points > 0, left: Math.min(lo, 98), width: Math.max(2, hi - lo), after });
    return acc;
  }, []);
  return (
    <Card tone="ink" className="rise gap-6 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 4 }} data-testid="score-built">
      <div className="flex items-start justify-between gap-4">
        <TileTitle>
          <Term k="score">{t("ov.scoreBuiltTitle", { n: calc.dealScore })}</Term>
        </TileTitle>
        <div className="shrink-0 leading-none">
          <span className="display text-[3rem]">{calc.dealScore}</span>
          <span className="text-muted-foreground ml-1 text-sm">/100</span>
        </div>
      </div>
      <ul className="grid gap-3.5 text-sm">
        <li className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)] items-center gap-4">
          <span className="text-muted-foreground">{t("ov.scoreStart")}</span>
          <div className="h-3 rounded-full bg-white/16" aria-hidden="true" />
        </li>
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)] items-center gap-4">
            <span>{t(`ov.sc.${r.key}`, { n: r.n })}</span>
            <div className="screen-in relative h-3 overflow-hidden rounded-full" aria-hidden="true">
              <div
                className="grow-x absolute inset-y-0 rounded-full"
                style={{
                  left: `${r.left}%`,
                  width: `${r.width}%`,
                  background: r.gain ? "var(--go-fill)" : "rgb(255 255 255 / 0.62)",
                  ["--i" as string]: 2 + i * 2,
                }}
              />
            </div>
          </li>
        ))}
        <li className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)] items-center gap-4">
          <span className="font-medium">{t("ov.scoreTile")}</span>
          <div className="screen-in relative h-3 overflow-hidden rounded-full" aria-hidden="true">
            <div
              className="grow-x absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#c93a08] to-[#ff7d42]"
              style={{ width: `${at(calc.dealScore)}%`, ["--i" as string]: 3 + rows.length * 2 }}
            />
          </div>
        </li>
      </ul>
    </Card>
  );
}
