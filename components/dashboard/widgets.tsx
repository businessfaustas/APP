"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { DotColumns, SegmentBar, scoreFill, type Day } from "@/components/dashboard/charts";
import { VerdictFlag } from "@/components/icons";
import { CountTo } from "@/components/motion/count-to";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CarVisual } from "@/components/vehicle/car-art";
import type { LotVisual } from "@/lib/analysis/visual";
import { useT } from "@/lib/i18n/client";
import { cn, formatUsd } from "@/lib/utils";

type Fmt = "int" | "usd";
const FORMAT: Record<Fmt, (n: number) => string> = {
  int: (n) => String(n),
  usd: formatUsd,
};

/** A tile's title: a small square in the accent, then the name. The square is the one decoration every tile shares. */
export function TileTitle({ children, className, onAccent }: { children: ReactNode; className?: string; onAccent?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5 text-sm font-medium", className)}>
      <span aria-hidden="true" className={cn("size-2 shrink-0", onAccent ? "bg-[#111]" : "bg-brand")} />
      {children}
    </div>
  );
}

/** A figure tile: its title, an optional pill, the number (counts up from zero when the page opens), a line under it and an optional picture. */
export function KpiTile({
  label,
  value,
  format = "int",
  sub,
  href,
  tone,
  chip,
  children,
  className,
}: {
  label: string;
  value: number | null;
  format?: Fmt;
  sub?: string;
  href?: string;
  tone?: "ink" | "paper" | "accent";
  chip?: string;
  children?: ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <TileTitle onAccent={tone === "accent"}>{label}</TileTitle>
        {chip && <span className="border-foreground/20 rounded-full border px-2.5 py-0.5 text-[11px]">{chip}</span>}
      </div>
      <div className="display mt-8 text-[3.2rem]">{value === null ? "—" : <CountTo value={value} from={0} format={FORMAT[format]} />}</div>
      {sub && <div className="text-muted-foreground mt-1.5 text-xs">{sub}</div>}
      {children && <div className="mt-5">{children}</div>}
    </>
  );
  const cls = cn("block px-6", className);
  return href ? (
    <Card tone={tone} className={cn(cls, "gap-0 transition-transform hover:-translate-y-0.5")} asChild>
      <Link href={href}>{body}</Link>
    </Card>
  ) : (
    <Card tone={tone} className={cn(cls, "gap-0")}>
      {body}
    </Card>
  );
}

/** A whole number that counts up from zero when the page opens (a client piece, so a server page can use it without passing a function). */
export function CountInt({ value }: { value: number }) {
  return <CountTo value={value} from={0} format={(n) => String(n)} />;
}

/** Analyses per day for the last two weeks, as columns of dots. */
export function ActivityChart({ days, compact }: { days: Day[]; compact?: boolean }) {
  const t = useT();
  return <DotColumns days={days} ariaLabel={t("dash.activitySub")} valueLabel={(n) => t("dash.analysesN", { n })} compact={compact} rows={compact ? 4 : 6} />;
}

const VERDICTS = [
  { key: "GO", color: "var(--go-fill)" },
  { key: "BE_CAUTIOUS", color: "var(--caution-fill)" },
  { key: "WALK_AWAY", color: "var(--stop-fill)" },
] as const;

/** How the finished reports split between GO, caution and walk away: one segmented bar and a row for each. */
export function VerdictMix({ counts }: { counts: Partial<Record<"GO" | "BE_CAUTIOUS" | "WALK_AWAY", number>> }) {
  const t = useT();
  const total = VERDICTS.reduce((a, v) => a + (counts[v.key] ?? 0), 0);
  if (total === 0) return <p className="text-muted-foreground text-sm">{t("dash.noData")}</p>;
  return (
    <div className="space-y-5">
      <SegmentBar
        slices={VERDICTS.map((v) => ({ key: v.key, label: t(`domain.verdict.${v.key}`), value: counts[v.key] ?? 0, color: v.color }))}
        ariaLabel={t("dash.verdictMix")}
      />
      <ul className="divide-border divide-y" aria-label={t("dash.verdictMix")}>
        {VERDICTS.map((v) => {
          const n = counts[v.key] ?? 0;
          return (
            <li key={v.key} className="flex items-center gap-3 py-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full text-[#111]" style={{ background: v.color }} aria-hidden="true">
                <VerdictFlag verdict={v.key} className="size-3.5" />
              </span>
              <span className="flex-1 text-sm">{t(`domain.verdict.${v.key}`)}</span>
              <span className="num text-muted-foreground text-xs">{Math.round((n / total) * 100)}%</span>
              <span className="display w-12 text-right text-2xl">{n}</span>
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
