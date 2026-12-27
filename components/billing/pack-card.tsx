import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { GiftIcon, TicketIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { BUNDLE_ORDER, PACKS, pricePerReport, SINGLE_PACK, type PackId, type PackInfo } from "@/lib/billing/plans";
import type { Translator } from "@/lib/i18n/translate";
import { cn, formatEur } from "@/lib/utils";

/**
 * The pack shelf, shared by the pricing page (links) and the billing page (checkout buttons): the packs as tiles in a row, the popular one
 * orange, the others white and black in turn, a Total / Per car switch on top (radio buttons and CSS, so it works without script) and,
 * under the packs, the free trial and the single car check. Each pack has the same report; the bigger ones add reports and a lower price
 * per car, and that is all the cards claim.
 */

type Tone = "paper" | "ink" | "accent";
const TONES: Record<PackId, Tone> = { PACK_1: "ink", PACK_5: "paper", PACK_10: "ink", PACK_30: "accent", PACK_100: "paper" };

/** The buy button for a tile: orange on black, black on white and on orange. */
export const CTA_ON_INK = "h-12 w-full rounded-full bg-brand! text-[#111]! font-medium hover:brightness-105";
export const CTA_ON_LIGHT = "h-12 w-full rounded-full bg-[#111]! bg-none! text-white! font-medium hover:bg-black!";
export const ctaFor = (tone: Tone) => (tone === "ink" ? CTA_ON_INK : CTA_ON_LIGHT);

const WHO = { 5: "who5", 10: "who10", 30: "who30", 100: "who100" } as const;
type WhoKey = keyof typeof WHO;

/** Share saved per car against buying the cars one at a time, as a whole percent. */
export function savingPct(pack: PackInfo): number {
  return Math.round((1 - pricePerReport(pack) / pricePerReport(PACKS[SINGLE_PACK])) * 100);
}

/** The biggest saving on offer, for the line above the cards. */
export function bestSavingPct(): number {
  return Math.max(...BUNDLE_ORDER.map((id) => savingPct(PACKS[id])));
}

// The switch: pm-per checked → the per-car view. Everything below reads it through the stage (group/stage).
const TOTAL_ONLY = "group-has-[#pm-per:checked]/stage:hidden";
const PER_ONLY = "hidden group-has-[#pm-per:checked]/stage:inline";

function PriceSwitch({ t }: { t: Translator }) {
  const label = "relative z-10 cursor-pointer rounded-full px-5 py-2 text-sm font-medium text-white/70 transition-colors select-none hover:text-white";
  return (
    <fieldset className="flex flex-wrap items-center justify-center gap-3">
      <legend className="sr-only">{t("pricing.modeLabel")}</legend>
      <div className="dark inline-flex items-center rounded-full bg-[#0f0f0f] p-1">
        <input type="radio" name="price-mode" id="pm-total" defaultChecked className="peer/total sr-only" />
        <input type="radio" name="price-mode" id="pm-per" className="peer/per sr-only" />
        <label htmlFor="pm-total" className={cn(label, "peer-checked/total:bg-brand peer-checked/total:text-[#111] peer-focus-visible/total:ring-2")}>
          {t("pricing.modeTotal")}
        </label>
        <label htmlFor="pm-per" className={cn(label, "peer-checked/per:bg-brand peer-checked/per:text-[#111] peer-focus-visible/per:ring-2")}>
          {t("pricing.modePerCar")}
        </label>
      </div>
      <span className="bg-card flex items-center gap-2.5 rounded-full border px-4 py-2 text-sm">
        <span aria-hidden="true" className="bg-brand size-2" />
        {t("pricing.saveBanner", { pct: bestSavingPct() })}
      </span>
    </fieldset>
  );
}

/** Wraps the cards and carries the Total / Per car switch above them. */
export function PackStage({ t, children }: { t: Translator; children: ReactNode }) {
  return (
    <div className="group/stage space-y-2.5">
      <div className="pb-3">
        <PriceSwitch t={t} />
      </div>
      {children}
    </div>
  );
}

function Feature({ children, tone }: { children: ReactNode; tone: Tone }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-snug">
      <span className={cn("mt-px grid size-5 shrink-0 place-items-center rounded-full", tone === "ink" ? "bg-brand text-[#111]" : "bg-[#111] text-white")}>
        <CheckIcon className="size-3" strokeWidth={3.5} aria-hidden="true" />
      </span>
      <span>{children}</span>
    </li>
  );
}

/** One dot per report (up to 100): five is a short row, a hundred a full block. */
function Dots({ n, tone }: { n: number; tone: Tone }) {
  return (
    <div aria-hidden="true" className="grid w-[4.4rem] shrink-0 grid-cols-10 content-start gap-[2px] pt-1.5">
      {Array.from({ length: Math.min(n, 100) }, (_, i) => (
        <span key={i} className={cn("size-[0.3rem] rounded-full", tone === "ink" ? "bg-brand" : "bg-[#111]")} />
      ))}
    </div>
  );
}

export function PackCard({
  pack,
  prev,
  t,
  intl,
  action,
}: {
  pack: PackInfo;
  /** The next smaller pack, for "includes everything in…". */
  prev: PackInfo | null;
  t: Translator;
  intl: string;
  /** The buy button or link, given the class that suits this tile. */
  action: (className: string) => ReactNode;
}) {
  const tone = TONES[pack.id];
  const save = savingPct(pack);
  const who = WHO[pack.reports as WhoKey];
  const per = pricePerReport(pack);
  const total = formatEur(pack.price, intl);
  const perCar = formatEur(per, intl);
  return (
    <Card tone={tone} data-testid={`pack-${pack.reports}`} className="gap-6 px-6 sm:px-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          {tone === "accent" && (
            <span className="mb-2 inline-block rounded-full bg-[#111] px-3 py-1 text-[11px] font-medium text-white">{t("pricing.mostPopular")}</span>
          )}
          <div className="text-2xl font-medium tracking-tight">{t("pricing.packName", { n: pack.reports })}</div>
          {who && <p className="text-muted-foreground mt-1 text-sm leading-snug sm:min-h-[2.75em]">{t(`pricing.${who}`)}</p>}
        </div>
        <Dots n={pack.reports} tone={tone} />
      </div>
      <div className="space-y-2">
        <div className="flex items-baseline gap-2">
          <span className="display text-[3.7rem]">
            <span className={TOTAL_ONLY}>{total}</span>
            <span className={PER_ONLY}>{perCar}</span>
          </span>
          <span className="text-muted-foreground text-sm whitespace-nowrap">
            <span className={TOTAL_ONLY}>{t("pricing.unitOnce")}</span>
            <span className={PER_ONLY}>{t("pricing.unitPerCar")}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
          <span className="text-muted-foreground">
            <span className={TOTAL_ONLY}>{t("pricing.perCar", { price: perCar })}</span>
            <span className={PER_ONLY}>{`${total} ${t("pricing.unitOnce")}`}</span>
          </span>
          {save > 0 && <span className="bg-go-fill rounded-full px-2.5 py-0.5 text-[11px] font-medium text-[#111]">{t("pricing.save", { pct: save })}</span>}
        </div>
      </div>
      <div className="space-y-3">
        {action(ctaFor(tone))}
        <p className="text-muted-foreground text-xs leading-relaxed">{t("renewal.pack", { price: total })}</p>
      </div>
      <div className="space-y-3">
        <div className="text-sm font-medium">{t("pricing.featKey")}</div>
        <ul className="space-y-2.5">
          <Feature tone={tone}>{t("pricing.featReports", { n: pack.reports })}</Feature>
          <Feature tone={tone}>{t("pricing.incMax")}</Feature>
          <Feature tone={tone}>{t("pricing.incVerdict")}</Feature>
          <Feature tone={tone}>{t("pricing.incParts")}</Feature>
          <Feature tone={tone}>{t("pricing.incTools")}</Feature>
        </ul>
      </div>
      <div className="mt-auto space-y-3 border-t pt-5">
        {prev ? (
          <>
            <div className="text-sm font-medium">{t("pricing.featMore", { prev: t("pricing.packName", { n: prev.reports }) })}</div>
            <ul className="space-y-2.5">
              <Feature tone={tone}>{t("pricing.featExtra", { n: pack.reports - prev.reports })}</Feature>
              <Feature tone={tone}>
                {t("pricing.featCheaper", { price: formatEur(pricePerReport(prev) - per, intl), prev: t("pricing.packName", { n: prev.reports }) })}
              </Feature>
              <Feature tone={tone}>{t("pricing.trustNever")}</Feature>
            </ul>
          </>
        ) : (
          <>
            <div className="text-sm font-medium">{t("pricing.featAlways")}</div>
            <ul className="space-y-2.5">
              <Feature tone={tone}>{t("pricing.trustNever")}</Feature>
              <Feature tone={tone}>{t("pricing.trustOnce")}</Feature>
              <Feature tone={tone}>{t("pricing.trustRefund")}</Feature>
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}

/** The cards in order, each knowing the one before it. */
export function packSequence(): { id: PackId; prev: PackInfo | null }[] {
  return BUNDLE_ORDER.map((id, i) => ({ id, prev: i > 0 ? PACKS[BUNDLE_ORDER[i - 1]!] : null }));
}

/** A row under the packs: what it is, then the price and the button on a dashed line, like a ticket. */
function Row({
  testId,
  tone,
  icon,
  title,
  body,
  price,
  action,
  note,
}: {
  testId: string;
  tone: Tone;
  icon: ReactNode;
  title: string;
  body: string;
  price: string;
  action: ReactNode;
  note?: string;
}) {
  return (
    <Card tone={tone} data-testid={testId} className="gap-4 px-6">
      <div className="flex items-start gap-4">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", tone === "ink" ? "bg-brand text-[#111]" : "bg-[#111] text-white")}>
          {icon}
        </span>
        <div className="min-w-0">
          <div className="font-medium">{title}</div>
          <div className="text-muted-foreground text-sm">{body}</div>
        </div>
      </div>
      <div className="border-foreground/25 mt-auto flex items-center justify-between gap-4 border-t border-dashed pt-4">
        <span className="display text-[2.6rem]">{price}</span>
        {action}
      </div>
      {note && <p className="text-muted-foreground min-h-[2.4em] text-xs leading-relaxed">{note}</p>}
    </Card>
  );
}

/** The free trial, beside the single-car check: what the visitor can do before paying anything. */
export function FreeTrialCard({ t, intl, reports, action }: { t: Translator; intl: string; reports: number; action: (className: string) => ReactNode }) {
  return (
    <Row
      testId="free-trial"
      tone="paper"
      icon={<GiftIcon className="size-5" aria-hidden="true" />}
      title={t("pricing.freeTitle")}
      body={t("pricing.freeBody", { n: reports })}
      price={formatEur(0, intl)}
      action={action(CTA_ON_LIGHT.replace("w-full", "px-6"))}
      note={t("renewal.trial")}
    />
  );
}

/** The single-car check, under the packs. */
export function SingleCheck({ t, intl, action }: { t: Translator; intl: string; action: (className: string) => ReactNode }) {
  const p = PACKS[SINGLE_PACK];
  return (
    <Row
      testId="pack-1"
      tone="ink"
      icon={<TicketIcon className="size-5" aria-hidden="true" />}
      title={t("pricing.singleTitle")}
      body={t("pricing.singleBody")}
      price={formatEur(p.price, intl)}
      action={action(CTA_ON_INK.replace("w-full", "px-6"))}
      note={t("renewal.pack", { price: formatEur(p.price, intl) })}
    />
  );
}
