import { CheckIcon, GiftIcon, SparklesIcon, TicketIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { BUNDLE_ORDER, PACKS, pricePerReport, SINGLE_PACK, type PackId, type PackInfo } from "@/lib/billing/plans";
import type { Translator } from "@/lib/i18n/translate";
import { cn, formatEur } from "@/lib/utils";

/**
 * The pack shelf, shared by the pricing page (links) and the billing page (checkout buttons).
 * A dark stage with soft coloured light behind it; on it the packs as frosted glass cards, the popular one filled with a violet
 * gradient and glowing, white pill buttons, and a Total / Per car switch that changes the big number on every card (a pair of
 * radio buttons and CSS, so it works without any script). Each card has its name and who it is for, the price, the buy button,
 * key features and, from the second pack on, what it adds to the pack before. Only true things are listed: every pack has the same
 * report, so the bigger ones add reports and a lower price per car, nothing else.
 *
 * The stage is dark in both themes on purpose (like the hero above it), so the text on it is white and does not follow the theme.
 */

const WHO = { 5: "who5", 10: "who10", 30: "who30", 100: "who100" } as const;
type WhoKey = keyof typeof WHO;

const STAGE_BG = [
  "radial-gradient(50% 42% at 88% 0%, rgba(139,108,255,0.38), transparent 70%)",
  "radial-gradient(62% 48% at 50% 108%, rgba(58,92,255,0.55), transparent 70%)",
  "radial-gradient(38% 40% at 0% 55%, rgba(34,195,230,0.2), transparent 70%)",
  "linear-gradient(180deg, #0b0c22 0%, #07081a 100%)",
].join(", ");

const GRID_LINES = "linear-gradient(rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.055) 1px, transparent 1px)";

const GLASS_BG = "linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 55%, rgba(255,255,255,0.015) 100%)";
const FEATURED_BG = [
  "radial-gradient(110% 70% at 15% 0%, rgba(168,140,255,0.85) 0%, rgba(168,140,255,0) 62%)",
  "linear-gradient(180deg, #5b4ff0 0%, #4639d4 38%, #231d73 100%)",
].join(", ");

/** The buy buttons on the stage: a white pill, and a quieter glass one. Pass to <Button>; the ! beats the button's own colours. */
export const CTA_SOLID = "h-11 w-full rounded-full bg-white! text-zinc-900! font-semibold shadow-lg shadow-black/25 hover:bg-white/90!";
export const CTA_GLASS = "h-11 rounded-full border border-white/25 bg-white/10! text-white! font-semibold hover:bg-white/20!";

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
  const label =
    "relative z-10 cursor-pointer rounded-full px-5 py-2 text-sm font-semibold text-white/70 transition-colors select-none hover:text-white peer-focus-visible/total:ring-2 peer-checked/total:bg-white peer-checked/total:text-zinc-900";
  return (
    <fieldset className="flex flex-col items-center gap-4">
      <legend className="sr-only">{t("pricing.modeLabel")}</legend>
      <div className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] p-1 backdrop-blur-md">
        <input type="radio" name="price-mode" id="pm-total" defaultChecked className="peer/total sr-only" />
        <input type="radio" name="price-mode" id="pm-per" className="peer/per sr-only" />
        <label htmlFor="pm-total" className={label}>
          {t("pricing.modeTotal")}
        </label>
        <label
          htmlFor="pm-per"
          className="relative z-10 cursor-pointer rounded-full px-5 py-2 text-sm font-semibold text-white/70 transition-colors select-none peer-checked/per:bg-white peer-checked/per:text-zinc-900 peer-focus-visible/per:ring-2 hover:text-white"
        >
          {t("pricing.modePerCar")}
        </label>
      </div>
      <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-sm font-medium text-white/90 backdrop-blur-md">
        <SparklesIcon className="size-3.5 text-[#a99bff]" aria-hidden="true" />
        {t("pricing.saveBanner", { pct: bestSavingPct() })}
      </span>
    </fieldset>
  );
}

/** The dark stage the packs stand on, with the Total / Per car switch on top. Put the cards (and the rows below them) inside. */
export function PackStage({ t, children }: { t: Translator; children: ReactNode }) {
  return (
    <div
      className="group/stage relative isolate overflow-hidden rounded-[2rem] border border-white/10 px-4 py-10 text-white sm:px-8 sm:py-12"
      style={{ background: STAGE_BG }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ backgroundImage: GRID_LINES, backgroundSize: "44px 44px", maskImage: "radial-gradient(75% 62% at 50% 32%, #000 25%, transparent 78%)" }}
      />
      <div className="space-y-9">
        <PriceSwitch t={t} />
        {children}
      </div>
    </div>
  );
}

function Feature({ children, featured }: { children: ReactNode; featured?: boolean }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-snug text-white/90">
      <span
        className={cn("mt-px grid size-5 shrink-0 place-items-center rounded-full", featured ? "bg-white text-[#4639d4]" : "text-white")}
        style={featured ? undefined : { background: "linear-gradient(135deg, #5b63ee, #22b8e6)" }}
      >
        <CheckIcon className="size-3" strokeWidth={3.5} aria-hidden="true" />
      </span>
      <span>{children}</span>
    </li>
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
  /** The buy button or link (style it with CTA_SOLID). */
  action: ReactNode;
}) {
  const save = savingPct(pack);
  const who = WHO[pack.reports as WhoKey];
  const per = pricePerReport(pack);
  const total = formatEur(pack.price, intl);
  const perCar = formatEur(per, intl);
  const style: CSSProperties = {
    background: featured ? FEATURED_BG : GLASS_BG,
    boxShadow: featured
      ? "0 0 0 1px rgba(255,255,255,0.28), 0 30px 90px -24px rgba(120,100,255,0.85), inset 0 1px 0 rgba(255,255,255,0.4)"
      : "inset 0 1px 0 rgba(255,255,255,0.1)",
  };
  return (
    <div
      data-testid={`pack-${pack.reports}`}
      className={cn(
        "relative flex flex-col gap-6 overflow-hidden rounded-3xl border p-6 text-white backdrop-blur-md sm:p-7",
        featured ? "border-white/30 lg:-my-3 lg:py-9" : "border-white/12",
      )}
      style={style}
    >
      <span
        aria-hidden="true"
        className={cn(
          "display pointer-events-none absolute -top-5 -right-2 text-[9rem] leading-none select-none",
          featured ? "text-white/[0.1]" : "text-white/[0.045]",
        )}
      >
        {pack.reports}
      </span>
      <div className="relative space-y-1.5">
        {featured && (
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[0.72rem] font-bold text-[#4639d4]">
            <SparklesIcon className="size-3" aria-hidden="true" />
            {t("pricing.mostPopular")}
          </span>
        )}
        <div className="text-2xl font-semibold tracking-tight">{t("pricing.packName", { n: pack.reports })}</div>
        {who && <p className={cn("text-sm leading-snug sm:min-h-[2.75em]", featured ? "text-white/80" : "text-white/60")}>{t(`pricing.${who}`)}</p>}
      </div>
      <div className="relative space-y-2.5">
        <div className="flex items-baseline gap-2">
          <span className="display text-[3.5rem]">
            <span className={TOTAL_ONLY}>{total}</span>
            <span className={PER_ONLY}>{perCar}</span>
          </span>
          <span className={cn("text-sm whitespace-nowrap", featured ? "text-white/80" : "text-white/60")}>
            <span className={TOTAL_ONLY}>{t("pricing.unitOnce")}</span>
            <span className={PER_ONLY}>{t("pricing.unitPerCar")}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
          <span className={cn(featured ? "text-white/80" : "text-white/60")}>
            <span className={TOTAL_ONLY}>{t("pricing.perCar", { price: perCar })}</span>
            <span className={PER_ONLY}>{`${total} ${t("pricing.unitOnce")}`}</span>
          </span>
          {save > 0 && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[0.72rem] font-bold",
                featured ? "bg-white/20 text-white" : "border border-emerald-300/30 bg-emerald-400/15 text-emerald-300",
              )}
            >
              {t("pricing.save", { pct: save })}
            </span>
          )}
        </div>
      </div>
      <div className="relative space-y-3">
        {action}
        <p className={cn("text-xs leading-relaxed", featured ? "text-white/75" : "text-white/55")}>{t("renewal.pack", { price: total })}</p>
      </div>
      <div className="relative space-y-3">
        <div className="text-sm font-semibold">{t("pricing.featKey")}</div>
        <ul className="space-y-2.5">
          <Feature featured={featured}>{t("pricing.featReports", { n: pack.reports })}</Feature>
          <Feature featured={featured}>{t("pricing.incMax")}</Feature>
          <Feature featured={featured}>{t("pricing.incVerdict")}</Feature>
          <Feature featured={featured}>{t("pricing.incParts")}</Feature>
          <Feature featured={featured}>{t("pricing.incTools")}</Feature>
        </ul>
      </div>
      <div className="relative mt-auto space-y-3 border-t border-white/12 pt-5">
        {prev ? (
          <>
            <div className="text-sm font-semibold">{t("pricing.featMore", { prev: t("pricing.packName", { n: prev.reports }) })}</div>
            <ul className="space-y-2.5">
              <Feature featured={featured}>{t("pricing.featExtra", { n: pack.reports - prev.reports })}</Feature>
              <Feature featured={featured}>
                {t("pricing.featCheaper", { price: formatEur(pricePerReport(prev) - per, intl), prev: t("pricing.packName", { n: prev.reports }) })}
              </Feature>
              <Feature featured={featured}>{t("pricing.trustNever")}</Feature>
            </ul>
          </>
        ) : (
          <>
            <div className="text-sm font-semibold">{t("pricing.featAlways")}</div>
            <ul className="space-y-2.5">
              <Feature featured={featured}>{t("pricing.trustNever")}</Feature>
              <Feature featured={featured}>{t("pricing.trustOnce")}</Feature>
              <Feature featured={featured}>{t("pricing.trustRefund")}</Feature>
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

const ROW = "relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-white/12 p-5 text-white backdrop-blur-md sm:p-6";
const ROW_STYLE: CSSProperties = { background: GLASS_BG, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.1)" };

function RowIcon({ children, color }: { children: ReactNode; color: string }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/[0.06]" style={{ color }}>
      {children}
    </span>
  );
}

/** A row under the packs: what it is, then the price and the button on a dashed line, like a ticket. */
function Row({
  testId,
  icon,
  color,
  title,
  body,
  price,
  action,
  note,
}: {
  testId: string;
  icon: ReactNode;
  color: string;
  title: string;
  body: string;
  price: string;
  action: ReactNode;
  note?: string;
}) {
  return (
    <div data-testid={testId} className={ROW} style={ROW_STYLE}>
      <div className="flex items-start gap-4">
        <RowIcon color={color}>{icon}</RowIcon>
        <div className="min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="text-sm text-white/65">{body}</div>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-4 border-t border-dashed border-white/20 pt-4">
        <span className="display text-[2.6rem]">{price}</span>
        {action}
      </div>
      {note && <p className="min-h-[2.4em] text-xs leading-relaxed text-white/55">{note}</p>}
    </div>
  );
}

/** The free trial, beside the single-car check: what the visitor can do before paying anything. */
export function FreeTrialCard({ t, intl, reports, action }: { t: Translator; intl: string; reports: number; action: ReactNode }) {
  return (
    <Row
      testId="free-trial"
      icon={<GiftIcon className="size-5" aria-hidden="true" />}
      color="#5be0a8"
      title={t("pricing.freeTitle")}
      body={t("pricing.freeBody", { n: reports })}
      price={formatEur(0, intl)}
      action={action}
      note={t("renewal.trial")}
    />
  );
}

/** The single-car check, under the packs. */
export function SingleCheck({ t, intl, action }: { t: Translator; intl: string; action: ReactNode }) {
  const p = PACKS[SINGLE_PACK];
  return (
    <Row
      testId="pack-1"
      icon={<TicketIcon className="size-5" aria-hidden="true" />}
      color="#5fd4f2"
      title={t("pricing.singleTitle")}
      body={t("pricing.singleBody")}
      price={formatEur(p.price, intl)}
      action={action}
      note={t("renewal.pack", { price: formatEur(p.price, intl) })}
    />
  );
}
