import { CheckIcon, GiftIcon, SparklesIcon, TicketIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { BUNDLE_ORDER, PACKS, pricePerReport, SINGLE_PACK, type PackId, type PackInfo } from "@/lib/billing/plans";
import type { Translator } from "@/lib/i18n/translate";
import { cn, formatEur } from "@/lib/utils";

/**
 * The pack shelf, shared by the pricing page (links) and the billing page (checkout buttons): tier cards side by side, the popular
 * one raised and outlined in a gradient, each with its name and a line on who it is for, the price, the buy button, a list of
 * key features and, from the second card on, "includes everything in the previous pack, and…" with what the bigger pack adds.
 * Only things that are true of the packs are listed: every pack has the same report, so the bigger ones add reports and a lower
 * price per car, nothing else.
 */

const WHO = { 5: "who5", 10: "who10", 30: "who30", 100: "who100" } as const;
type WhoKey = keyof typeof WHO;

const GRADIENT = "linear-gradient(160deg, #5b63ee 0%, #a06bf0 55%, #22c3e6 100%)";

/** Share saved per car against buying the cars one at a time, as a whole percent. */
export function savingPct(pack: PackInfo): number {
  return Math.round((1 - pricePerReport(pack) / pricePerReport(PACKS[SINGLE_PACK])) * 100);
}

/** The biggest saving on offer, for the banner above the cards. */
export function bestSavingPct(): number {
  return Math.max(...BUNDLE_ORDER.map((id) => savingPct(PACKS[id])));
}

function Feature({ children, tone }: { children: ReactNode; tone?: boolean }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-snug">
      <span
        className={cn("mt-px grid size-5 shrink-0 place-items-center rounded-full", tone ? "text-white" : "bg-primary/12 text-primary")}
        style={tone ? { background: GRADIENT } : undefined}
      >
        <CheckIcon className="size-3" strokeWidth={3} aria-hidden="true" />
      </span>
      <span>{children}</span>
    </li>
  );
}

/** The strip above the cards, like the "save with a yearly plan" one: what the bigger packs save. */
export function SaveBanner({ t }: { t: Translator }) {
  return (
    <div className="flex justify-center">
      <span className="bg-foreground text-background inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium">
        <SparklesIcon className="size-3.5" aria-hidden="true" />
        {t("pricing.saveBanner", { pct: bestSavingPct() })}
      </span>
    </div>
  );
}

export function PackCard({
  pack,
  prev,
  featured,
  t,
  intl,
  action,
}: {
  pack: PackInfo;
  /** The next smaller pack, for "includes everything in…". */
  prev: PackInfo | null;
  featured: boolean;
  t: Translator;
  intl: string;
  /** The buy button or link. */
  action: ReactNode;
}) {
  const save = savingPct(pack);
  const who = WHO[pack.reports as WhoKey];
  const per = pricePerReport(pack);
  const style: CSSProperties | undefined = featured
    ? { background: `linear-gradient(var(--card), var(--card)) padding-box, ${GRADIENT} border-box`, border: "2px solid transparent" }
    : undefined;
  return (
    <div
      data-testid={`pack-${pack.reports}`}
      className={cn(
        "bg-card text-card-foreground relative flex flex-col gap-6 rounded-2xl border p-6 sm:p-7",
        featured && "shadow-primary/10 shadow-xl lg:-mt-5 lg:pt-9 lg:pb-8",
      )}
      style={style}
    >
      {featured && (
        <>
          <div aria-hidden="true" className="from-primary/12 pointer-events-none absolute inset-x-0 top-0 h-40 rounded-t-2xl bg-gradient-to-b to-transparent" />
          <Badge className="absolute -top-3 right-5 gap-1.5 text-white" style={{ background: GRADIENT }}>
            <SparklesIcon className="size-3" aria-hidden="true" />
            {t("pricing.mostPopular")}
          </Badge>
        </>
      )}
      <div className="relative space-y-1.5">
        <h3 className="text-2xl font-semibold tracking-tight">{t("pricing.packName", { n: pack.reports })}</h3>
        {who && <p className="text-muted-foreground text-sm leading-snug sm:min-h-[2.75em]">{t(`pricing.${who}`)}</p>}
      </div>
      <div className="relative space-y-2">
        <div className="flex items-baseline gap-2">
          <span className="display text-[3.6rem]">{formatEur(pack.price, intl)}</span>
          <span className="text-muted-foreground text-sm">{t("pricing.unitOnce")}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="text-muted-foreground">{t("pricing.perCar", { price: formatEur(per, intl) })}</span>
          {save > 0 && <Badge variant="go">{t("pricing.save", { pct: save })}</Badge>}
        </div>
      </div>
      <div className="relative space-y-3">
        {action}
        <p className="text-muted-foreground text-xs leading-relaxed">{t("renewal.pack", { price: formatEur(pack.price, intl) })}</p>
      </div>
      <div className="relative space-y-3">
        <div className="text-sm font-semibold">{t("pricing.featKey")}</div>
        <ul className="space-y-2.5">
          <Feature tone={featured}>{t("pricing.featReports", { n: pack.reports })}</Feature>
          <Feature tone={featured}>{t("pricing.incMax")}</Feature>
          <Feature tone={featured}>{t("pricing.incVerdict")}</Feature>
          <Feature tone={featured}>{t("pricing.incParts")}</Feature>
          <Feature tone={featured}>{t("pricing.incTools")}</Feature>
        </ul>
      </div>
      <div className="relative mt-auto space-y-3 border-t pt-5">
        {prev ? (
          <>
            <div className="text-sm font-semibold">{t("pricing.featMore", { prev: t("pricing.packName", { n: prev.reports }) })}</div>
            <ul className="space-y-2.5">
              <Feature tone={featured}>{t("pricing.featExtra", { n: pack.reports - prev.reports })}</Feature>
              <Feature tone={featured}>
                {t("pricing.featCheaper", { price: formatEur(pricePerReport(prev) - per, intl), prev: t("pricing.packName", { n: prev.reports }) })}
              </Feature>
              <Feature tone={featured}>{t("pricing.trustNever")}</Feature>
            </ul>
          </>
        ) : (
          <>
            <div className="text-sm font-semibold">{t("pricing.featAlways")}</div>
            <ul className="space-y-2.5">
              <Feature tone={featured}>{t("pricing.trustNever")}</Feature>
              <Feature tone={featured}>{t("pricing.trustOnce")}</Feature>
              <Feature tone={featured}>{t("pricing.trustRefund")}</Feature>
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/** The cards in order, each knowing the one before it. */
export function packSequence(): { id: PackId; prev: PackInfo | null }[] {
  return BUNDLE_ORDER.map((id, i) => ({ id, prev: i > 0 ? PACKS[BUNDLE_ORDER[i - 1]!] : null }));
}

/** The free trial, beside the single-car check: what the visitor can do before paying anything. */
export function FreeTrialCard({ t, reports, action }: { t: Translator; reports: number; action: ReactNode }) {
  return (
    <div data-testid="free-trial" className="bg-card tone-green flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border" style={{ borderColor: "var(--t)", color: "var(--t)" }}>
        <GiftIcon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="font-semibold">{t("pricing.freeTitle")}</div>
        <div className="text-muted-foreground text-sm">{t("pricing.freeBody", { n: reports })}</div>
      </div>
      <div className="flex items-center gap-4 sm:border-l sm:border-dashed sm:pl-6">{action}</div>
    </div>
  );
}

/** The single-car check, under the packs. */
export function SingleCheck({ t, intl, action }: { t: Translator; intl: string; action: ReactNode }) {
  const p = PACKS[SINGLE_PACK];
  return (
    <div data-testid="pack-1" className="bg-card tone-cyan flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border" style={{ borderColor: "var(--t)", color: "var(--t)" }}>
        <TicketIcon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="font-semibold">{t("pricing.singleTitle")}</div>
        <div className="text-muted-foreground text-sm">{t("pricing.singleBody")}</div>
      </div>
      <div className="flex items-center gap-4 sm:border-l sm:border-dashed sm:pl-6">
        <span className="display text-[2.6rem]">{formatEur(p.price, intl)}</span>
        {action}
      </div>
      <p className="text-muted-foreground basis-full text-xs leading-relaxed">{t("renewal.pack", { price: formatEur(p.price, intl) })}</p>
    </div>
  );
}
