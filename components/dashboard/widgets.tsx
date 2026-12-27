"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { DayBars, scoreFill, type Day } from "@/components/dashboard/charts";
import { CountTo } from "@/components/motion/count-to";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Badge } from "@/components/ui/badge";
import { CarVisual } from "@/components/vehicle/car-art";
import type { LotVisual } from "@/lib/analysis/visual";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

/** A tile's title: just its name. `onAccent` is for a title on the orange tile. */
export function TileTitle({ children, className, onAccent }: { children: ReactNode; className?: string; onAccent?: boolean }) {
  return <div className={cn("flex items-center gap-2.5 text-sm font-medium", onAccent && "text-[#111]", className)}>{children}</div>;
}

/** A whole number that counts up from zero when the page opens (a client piece, so a server page can use it without passing a function). */
export function CountInt({ value }: { value: number }) {
  return <CountTo value={value} from={0} format={(n) => String(n)} />;
}

/** An amount in dollars that counts up from zero when the page opens. */
export function CountUsd({ value }: { value: number }) {
  return <CountTo value={value} from={0} format={formatUsd} />;
}

/** Analyses per day for the last two weeks. */
export function ActivityChart({ days, className }: { days: Day[]; className?: string }) {
  const t = useT();
  return <DayBars days={days} ariaLabel={t("dash.activitySub")} valueLabel={(n) => t("dash.analysesN", { n })} className={className} />;
}

const VERDICTS = [
  { key: "GO", color: "var(--go-fill)" },
  { key: "BE_CAUTIOUS", color: "var(--caution-fill)" },
  { key: "WALK_AWAY", color: "var(--stop-fill)" },
] as const;

/** How the finished reports split between GO, caution and walk away: a plate for each, with its share as the bar along the bottom. */
export function VerdictMix({ counts, className }: { counts: Partial<Record<"GO" | "BE_CAUTIOUS" | "WALK_AWAY", number>>; className?: string }) {
  const t = useT();
  const total = VERDICTS.reduce((a, v) => a + (counts[v.key] ?? 0), 0);
  if (total === 0) return <p className="text-muted-foreground text-center text-sm">{t("dash.noData")}</p>;
  return (
    <ul className={cn("grid grid-cols-3 gap-2", className)} aria-label={t("dash.verdictMix")}>
      {VERDICTS.map((v, i) => {
        const n = counts[v.key] ?? 0;
        const share = Math.round((n / total) * 100);
        return (
          <li key={v.key} className="plate rounded-2xl p-3.5">
            <div className="text-muted-foreground truncate text-[11px] font-medium">{t(`domain.verdict.${v.key}`)}</div>
            <div className="mt-2 flex items-baseline justify-between gap-1">
              <span className="display text-[1.9rem]">{n}</span>
              <span className="num text-muted-foreground text-xs">{share}%</span>
            </div>
            <div className="screen-in mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
              {n > 0 && <div className="grow-x h-full rounded-full" style={{ width: `${share}%`, background: v.color, ["--i" as string]: 3 + i }} />}
            </div>
          </li>
        );
      })}
    </ul>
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

/** A recent lot as a photo tile: the car fills it, the verdict and score sit on it as pills, and the name and maximum bid are on a black plate. */
export function LotCard({ lot, index = 0 }: { lot: LotCardData; index?: number }) {
  const t = useT();
  return (
    <Link
      href={`/app/analyses/${lot.id}`}
      className="rise group bg-card relative block overflow-hidden rounded-[1.75rem] border transition-transform hover:-translate-y-0.5"
      style={{ ["--i" as string]: index }}
      data-testid="lot-card"
    >
      <div className="relative">
        <CarVisual
          {...lot.visual}
          fallback="placeholder"
          label={lot.title}
          scanning={lot.status === "RUNNING" || lot.status === "QUEUED"}
          className="aspect-[4/3.1] w-full transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 left-3">
          {lot.status === "COMPLETED" && lot.verdict ? (
            <VerdictBadge verdict={lot.verdict} />
          ) : lot.status === "FAILED" ? (
            <Badge variant="stop">{t("dash.failed")}</Badge>
          ) : lot.needsInput ? (
            <Badge variant="caution">{t("dash.needsDetails")}</Badge>
          ) : (
            <Badge variant="info" className="bg-[#0f0f0f] text-white">
              {t("dash.running")}
            </Badge>
          )}
        </div>
        {lot.dealScore !== null && lot.status === "COMPLETED" && (
          <span
            className="num absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-white text-sm font-semibold text-[#111]"
            style={{ boxShadow: `0 0 0 3px ${scoreFill(lot.dealScore)}` }}
            title={t("report.dealScore")}
          >
            {lot.dealScore}
          </span>
        )}
        <div className="dark absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-3 rounded-[1.2rem] bg-[#0f0f0f] px-4 py-3 text-white">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{lot.title}</div>
            <div className="truncate text-xs text-white/60">{lot.meta}</div>
          </div>
          {lot.status === "COMPLETED" && (
            <div className="shrink-0 text-right">
              <div className="text-[10px] leading-none text-white/60">{t("report.max")}</div>
              <div className="num text-brand mt-0.5 text-sm leading-tight font-medium">{lot.maxBid !== null ? formatUsd(lot.maxBid) : "—"}</div>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
