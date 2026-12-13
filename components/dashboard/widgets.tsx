"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { AreaChart, Donut, Sparkline, scoreColor, type Day } from "@/components/dashboard/charts";
import { CountTo } from "@/components/motion/count-to";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Badge } from "@/components/ui/badge";
import { CarVisual } from "@/components/vehicle/car-art";
import type { LotVisual } from "@/lib/analysis/visual";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

type Fmt = "int" | "usd";
const FORMAT: Record<Fmt, (n: number) => string> = {
  int: (n) => String(n),
  usd: formatUsd,
};

/**
 * A figure tile: a tinted icon, what it is, the number (counts up from zero when the page opens) and a line under it, with a small
 * curve or ring in the corner when there is something to draw.
 */
export function KpiTile({
  label,
  value,
  format = "int",
  sub,
  href,
  icon,
  tone = "indigo",
  spark,
  className,
}: {
  label: string;
  value: number | null;
  format?: Fmt;
  sub?: string;
  href?: string;
  icon?: ReactNode;
  tone?: "indigo" | "violet" | "cyan" | "green" | "amber";
  spark?: number[];
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {icon && (
            <span
              className="grid size-9 place-items-center rounded-2xl text-[color:var(--t)] [&_svg]:size-[18px]"
              style={{ background: "color-mix(in oklab, var(--t) 16%, transparent)" }}
            >
              {icon}
            </span>
          )}
          <span className="label">{label}</span>
        </div>
        {spark && spark.some((v) => v > 0) && <Sparkline values={spark} className="-mr-1" />}
      </div>
      <div className="display mt-5 text-[2.5rem] sm:text-[2.9rem]">{value === null ? "—" : <CountTo value={value} from={0} format={FORMAT[format]} />}</div>
      {sub && <div className="text-muted-foreground mt-1.5 text-xs">{sub}</div>}
    </>
  );
  const cls = cn("tone-tint tone-" + tone, "bg-card relative block overflow-hidden rounded-3xl border p-5 sm:p-6", className);
  return href ? (
    <Link href={href} className={cn(cls, "surface-link")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Analyses per day for the last two weeks. */
export function ActivityChart({ days }: { days: Day[] }) {
  const t = useT();
  return <AreaChart days={days} ariaLabel={t("dash.activitySub")} valueLabel={(n) => t("dash.analysesN", { n })} />;
}

const VERDICTS = [
  { key: "GO", color: "var(--go)", cls: "text-go" },
  { key: "BE_CAUTIOUS", color: "var(--caution)", cls: "text-caution" },
  { key: "WALK_AWAY", color: "var(--stop)", cls: "text-stop" },
] as const;

/** How the finished reports split between GO, caution and walk away: a ring with the total in the middle and a row for each. */
export function VerdictMix({ counts }: { counts: Partial<Record<"GO" | "BE_CAUTIOUS" | "WALK_AWAY", number>> }) {
  const t = useT();
  const total = VERDICTS.reduce((a, v) => a + (counts[v.key] ?? 0), 0);
  if (total === 0) return <p className="text-muted-foreground text-sm">{t("dash.noData")}</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
      <Donut
        slices={VERDICTS.map((v) => ({ key: v.key, label: t(`domain.verdict.${v.key}`), value: counts[v.key] ?? 0, color: v.color }))}
        total={total}
        totalLabel={t("dash.reports")}
        ariaLabel={t("dash.verdictMix")}
      />
      <ul className="min-w-44 flex-1 space-y-3" aria-label={t("dash.verdictMix")}>
        {VERDICTS.map((v) => {
          const n = counts[v.key] ?? 0;
          return (
            <li key={v.key} className="flex items-center gap-3">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: v.color, boxShadow: `0 0 10px ${v.color}` }} aria-hidden="true" />
              <span className={cn("flex-1 text-[0.78rem] font-bold tracking-[0.06em] uppercase", v.cls)}>{t(`domain.verdict.${v.key}`)}</span>
              <span className="num text-muted-foreground text-xs">{Math.round((n / total) * 100)}%</span>
              <span className="display w-10 text-right text-xl">{n}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface LotCardData {
  id: string;
  title: string;
  meta: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  needsInput: boolean;
  verdict: "GO" | "BE_CAUTIOUS" | "WALK_AWAY" | null;
  maxBid: number | null;
  dealScore: number | null;
  visual: LotVisual;
}

/** The deal score as a small ring around the number, in the colour of the score. */
function ScoreChip({ score }: { score: number }) {
  const color = scoreColor(score);
  return (
    <span className="relative grid size-11 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md">
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="white" strokeOpacity="0.2" strokeWidth="3" />
        <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${score} 100`} />
      </svg>
      <span className="num text-xs font-bold">{score}</span>
    </span>
  );
}

/** A recent lot as a picture card: the car fills the card, with its verdict, score and the number that matters laid over it. */
export function LotCard({ lot, index = 0 }: { lot: LotCardData; index?: number }) {
  const t = useT();
  return (
    <Link
      href={`/app/analyses/${lot.id}`}
      className="rise group bg-card surface-link relative block overflow-hidden rounded-3xl border"
      style={{ ["--i" as string]: index }}
      data-testid="lot-card"
    >
      <div className="relative">
        <CarVisual
          {...lot.visual}
          fallback="placeholder"
          label={lot.title}
          scanning={lot.status === "RUNNING" || lot.status === "QUEUED"}
          className="aspect-[4/3] w-full transition-transform duration-700 group-hover:scale-[1.05]"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute top-3.5 left-3.5">
          {lot.status === "COMPLETED" && lot.verdict ? (
            <VerdictBadge verdict={lot.verdict} />
          ) : lot.status === "FAILED" ? (
            <Badge variant="stop">{t("dash.failed")}</Badge>
          ) : lot.needsInput ? (
            <Badge variant="caution">{t("dash.needsDetails")}</Badge>
          ) : (
            <Badge variant="info">{t("dash.running")}</Badge>
          )}
        </div>
        {lot.dealScore !== null && lot.status === "COMPLETED" && (
          <div className="absolute top-3 right-3">
            <ScoreChip score={lot.dealScore} />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-white">
          <div className="min-w-0">
            <div className="truncate text-[0.95rem] font-semibold">{lot.title}</div>
            <div className="truncate text-xs text-white/70">{lot.meta}</div>
          </div>
          {lot.status === "COMPLETED" && (
            <div className="shrink-0 rounded-2xl border border-white/20 bg-white/12 px-3 py-1.5 text-right backdrop-blur-md">
              <div className="text-[10px] leading-none text-white/70">{t("report.max")}</div>
              <div className="num text-sm leading-tight font-bold">{lot.maxBid !== null ? formatUsd(lot.maxBid) : "—"}</div>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
