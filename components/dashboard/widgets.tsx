"use client";

import Link from "next/link";

import { CountTo } from "@/components/motion/count-to";
import { DayColumns } from "@/components/report/viz";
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

/** A dashboard figure for the ruled strip: a label, the number (counts up from zero when the page opens) and a short line. */
export function KpiTile({
  label,
  value,
  format = "int",
  sub,
  href,
}: {
  label: string;
  value: number | null;
  format?: Fmt;
  sub?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="label">{label}</div>
      <div className="display mt-2 text-[2.6rem] sm:text-5xl">{value === null ? "—" : <CountTo value={value} from={0} format={FORMAT[format]} />}</div>
      {sub && <div className="text-muted-foreground mt-1.5 text-xs">{sub}</div>}
    </>
  );
  const cls = "bg-card block p-4 sm:p-5";
  return href ? (
    <Link href={href} className={cn(cls, "hover:bg-accent/40 transition-colors")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Analyses per day for the last two weeks. */
export function ActivityChart({ days }: { days: { date: string; label: string; count: number }[] }) {
  const t = useT();
  return <DayColumns days={days} ariaLabel={t("dash.activitySub")} valueLabel={(n) => t("dash.analysesN", { n })} />;
}

const VERDICTS = [
  { key: "GO", color: "var(--go)", cls: "text-go" },
  { key: "BE_CAUTIOUS", color: "var(--caution)", cls: "text-caution" },
  { key: "WALK_AWAY", color: "var(--stop)", cls: "text-stop" },
] as const;

/** How the finished reports split between GO, caution and walk away: a count and a thin rule for each, no coloured segments. */
export function VerdictMix({ counts }: { counts: Partial<Record<"GO" | "BE_CAUTIOUS" | "WALK_AWAY", number>> }) {
  const t = useT();
  const total = VERDICTS.reduce((a, v) => a + (counts[v.key] ?? 0), 0);
  if (total === 0) return <p className="text-muted-foreground text-sm">{t("dash.noData")}</p>;
  return (
    <ul className="space-y-4" aria-label={t("dash.verdictMix")}>
      {VERDICTS.map((v, i) => {
        const n = counts[v.key] ?? 0;
        const share = (n / total) * 100;
        return (
          <li key={v.key}>
            <div className="flex items-baseline gap-3">
              <span className={cn("flex-1 text-[0.8rem] font-extrabold tracking-[0.06em] uppercase", v.cls)}>{t(`domain.verdict.${v.key}`)}</span>
              <span className="num text-muted-foreground text-xs">{Math.round(share)}%</span>
              <span className="display w-14 text-right text-[1.9rem]">{n}</span>
            </div>
            <div className="bg-foreground/12 mt-1 h-1.5">
              <div className="grow-x h-full" style={{ width: `${share}%`, background: v.color, ["--i" as string]: i }} />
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

/** A recent lot as a picture card: the car, its verdict and the number that matters. */
export function LotCard({ lot, index = 0 }: { lot: LotCardData; index?: number }) {
  const t = useT();
  return (
    <Link
      href={`/app/analyses/${lot.id}`}
      className="rise group hover:border-foreground/40 bg-card block overflow-hidden rounded-xl border transition-colors"
      style={{ ["--i" as string]: index }}
      data-testid="lot-card"
    >
      <div className="relative">
        <CarVisual
          {...lot.visual}
          fallback="placeholder"
          label={lot.title}
          scanning={lot.status === "RUNNING" || lot.status === "QUEUED"}
          className="aspect-[16/9] w-full transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 left-3">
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
          <span className="bg-background/85 num absolute top-3 right-3 rounded-[3px] px-1.5 py-0.5 text-xs font-bold backdrop-blur">{lot.dealScore}</span>
        )}
      </div>
      <div className="flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="truncate font-medium">{lot.title}</div>
          <div className="text-muted-foreground truncate text-xs">{lot.meta}</div>
        </div>
        {lot.status === "COMPLETED" && (
          <div className="shrink-0 text-right">
            <div className="text-muted-foreground text-[11px]">{t("report.max")}</div>
            <div className="num font-semibold">{lot.maxBid !== null ? formatUsd(lot.maxBid) : "—"}</div>
          </div>
        )}
      </div>
    </Link>
  );
}
