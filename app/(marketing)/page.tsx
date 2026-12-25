import { ArrowRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ClipboardCheckIcon } from "@/components/icons";
import { FEATURE_ICONS, IconPlate, STEP_ICONS } from "@/components/marketing/feature-icons";
import { PricingTable } from "@/components/marketing/pricing-table";
import { JsonLd } from "@/components/seo/json-ld";
import { PACK_ORDER, PACKS, PLANS } from "@/lib/billing/plans";
import { BRAND_NAME } from "@/lib/brand";
import { appUrl } from "@/lib/config/deployment";
import { legalConfig } from "@/lib/config/legal";
import { faqSchema, organizationSchema, softwareApplicationSchema, websiteSchema } from "@/lib/seo/schema";
import { LandingHero } from "@/components/marketing/landing-hero";
import { IndigoField } from "@/components/ui/indigo-field";
import { BidLadder, ScoreMeter } from "@/components/report/deal-card";
import { ChecklistItems, RiskFlagsList } from "@/components/report/overview-tab";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DEFAULT_SETTINGS } from "@/lib/calc/build";
import type { ScenarioKey } from "@/lib/calc/types";
import { runDemoFixtureOffline } from "@/lib/demo/offline";
import { demoShowcase } from "@/lib/demo/showcase";
import { titleLabel } from "@/lib/i18n/labels";
import { getT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";
import { TONE_DOT, TONE_VARS, toneAt, type Tone } from "@/lib/ui/tones";
import { cn, formatNumber, formatUsd } from "@/lib/utils";

const STEPS = [1, 2, 3] as const;
const STEP_TONES: Record<(typeof STEPS)[number], Tone> = { 1: "indigo", 2: "violet", 3: "cyan" };

/** Soft coloured lights behind a section, so the page is not one flat dark or light fill (literal classes: Tailwind reads the source). */
const GLOWS = {
  a: "bg-[radial-gradient(38rem_18rem_at_8%_0%,color-mix(in_oklab,var(--violet)_24%,transparent),transparent_70%),radial-gradient(34rem_18rem_at_100%_100%,color-mix(in_oklab,var(--cyan)_20%,transparent),transparent_70%)]",
  b: "bg-[radial-gradient(38rem_18rem_at_100%_0%,color-mix(in_oklab,var(--pink)_20%,transparent),transparent_70%),radial-gradient(34rem_18rem_at_0%_100%,color-mix(in_oklab,var(--primary)_24%,transparent),transparent_70%)]",
  c: "bg-[radial-gradient(40rem_20rem_at_50%_0%,color-mix(in_oklab,var(--primary)_26%,transparent),transparent_70%),radial-gradient(30rem_16rem_at_90%_100%,color-mix(in_oklab,var(--violet)_18%,transparent),transparent_70%)]",
  d: "bg-[radial-gradient(34rem_16rem_at_0%_0%,color-mix(in_oklab,var(--caution)_14%,transparent),transparent_70%),radial-gradient(34rem_16rem_at_100%_100%,color-mix(in_oklab,var(--pink)_15%,transparent),transparent_70%)]",
} as const;

function SectionGlow({ variant }: { variant: keyof typeof GLOWS }) {
  return <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10", GLOWS[variant])} />;
}

/** The small coloured label above a section title. */
function Eyebrow({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="eyebrow inline-flex items-center gap-2">
      <i className={cn("size-1.5 rounded-full", TONE_DOT[tone])} aria-hidden="true" />
      {children}
    </span>
  );
}
const FEATURES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const FAQ = [1, 2, 3, 4, 5, 6] as const;

type Sample = ReturnType<typeof runDemoFixtureOffline>;

function SampleSummaryCard({ sample, t, className }: { sample: Sample; t: Translator; className?: string }) {
  const { listing, calc } = sample;
  return (
    <Card className={className}>
      <CardContent className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">
              {listing.year} {listing.make === "AUDI" ? "Audi" : listing.make} {listing.model} {listing.trim}
            </div>
            <div className="text-muted-foreground text-xs">
              {listing.location.yardName} · {titleLabel(t, listing.titleCategory)} · {t("landing.sampleDamage")} · {formatNumber(listing.odometer)}{" "}
              {t("domain.mi")}
            </div>
          </div>
          <VerdictBadge verdict={calc.verdict} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <div className="text-muted-foreground text-xs">{t("report.maxBid")}</div>
            <div className="num text-2xl font-semibold tracking-tight">{formatUsd(calc.maxBid)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">{t("report.comfortBid")}</div>
            <div className="num text-lg font-medium">{formatUsd(calc.comfortBid)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">{t("report.breakEven")}</div>
            <div className="num text-lg font-medium">{formatUsd(calc.breakEvenBid)}</div>
          </div>
        </div>
        <BidLadder calc={calc} currentBid={listing.currentBid} />
        <ScoreMeter score={calc.dealScore} />
      </CardContent>
    </Card>
  );
}

function SampleReport({ sample, t }: { sample: Sample; t: Translator }) {
  const { listing, assembled, calc } = sample;
  const flags = assembled.flags.filter((f) => f.level !== "INFO").concat(assembled.flags.filter((f) => f.level === "INFO").slice(0, 2));
  const keys: ScenarioKey[] = ["best", "expected", "worst"];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="min-w-0 space-y-5">
        <SampleSummaryCard sample={sample} t={t} />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("landing.scenariosTitle", { amount: formatUsd(calc.maxBid) })}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("landing.scenariosCaption")}</caption>
              <thead>
                <tr className="text-muted-foreground border-b text-left text-xs">
                  <th scope="col" className="py-2 font-medium" />
                  {keys.map((k) => (
                    <th key={k} scope="col" className="py-2 pl-3 text-right font-medium">
                      {t(`domain.scenario.${k}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="num">
                <tr className="border-b">
                  <th scope="row" className="text-muted-foreground py-2 text-left font-normal">
                    {t("report.resale")}
                  </th>
                  {keys.map((k) => (
                    <td key={k} className="py-2 pl-3 text-right">
                      {formatUsd(calc.scenarios[k].resale)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <th scope="row" className="text-muted-foreground py-2 text-left font-normal">
                    {t("report.repair")}
                  </th>
                  {keys.map((k) => (
                    <td key={k} className="py-2 pl-3 text-right">
                      {formatUsd(calc.scenarios[k].repair)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <th scope="row" className="text-muted-foreground py-2 text-left font-normal">
                    {t("landing.bidFeesOther")}
                  </th>
                  {keys.map((k) => {
                    const s = calc.scenarios[k];
                    return (
                      <td key={k} className="py-2 pl-3 text-right">
                        {formatUsd(s.totalCostAtMaxBid === null ? null : s.totalCostAtMaxBid - s.repair)}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row" className="py-2 text-left font-medium">
                    {t("report.profit")}
                  </th>
                  {keys.map((k) => {
                    const p = calc.scenarios[k].profitAtMaxBid;
                    return (
                      <td key={k} className={cn("py-2 pl-3 text-right font-semibold", p !== null && p < 0 ? "text-stop" : "text-go")}>
                        {formatUsd(p)}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
            <p className="text-muted-foreground mt-4 text-xs">
              {t("landing.sampleNote", { bid: formatUsd(listing.currentBid), rate: formatUsd(DEFAULT_SETTINGS.laborRate) })}
            </p>
          </CardContent>
        </Card>
      </div>
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("landing.whatWeFlagged")}</CardTitle>
          </CardHeader>
          <CardContent>
            <RiskFlagsList flags={flags} interactive={false} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheckIcon className="text-primary size-4" aria-hidden="true" /> {t("landing.inspectFirst")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <ChecklistItems items={assembled.checklist.slice(0, 3)} />
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: { absolute: t("site.metaTitle") }, description: t("site.metaDescription"), alternates: { canonical: "/" } };
}

export default async function LandingPage() {
  const t = await getT();
  const now = new Date();
  const sample = runDemoFixtureOffline("audi-a3", now);
  const base = appUrl();
  const structured = [
    organizationSchema({
      name: BRAND_NAME,
      url: base,
      logo: `${base}/icons/icon-512.png`,
      email: legalConfig().isPlaceholder ? undefined : legalConfig().supportEmail,
    }),
    websiteSchema({ name: BRAND_NAME, url: base, description: t("site.metaDescription") }),
    softwareApplicationSchema({
      name: BRAND_NAME,
      url: base,
      description: t("site.metaDescription"),
      offers: [
        { name: "Free", price: 0, description: `${PLANS.FREE.monthlyCredits} free reports` },
        ...PACK_ORDER.map((id) => ({
          name: `${PACKS[id].reports} ${PACKS[id].reports === 1 ? "report" : "reports"}`,
          price: PACKS[id].price,
          description: "Prepaid credits that never expire",
        })),
      ],
    }),
    faqSchema(FAQ.map((n) => ({ q: t(`landing.q${n}`), a: t(`landing.a${n}`) }))),
  ];
  return (
    <>
      <JsonLd data={structured} />
      <LandingHero t={t} showcase={demoShowcase(t, now)} maxBid={sample.calc.maxBid} breakEven={sample.calc.breakEvenBid} />

      <section id="how-it-works" className="relative isolate scroll-mt-16 overflow-hidden border-b">
        <SectionGlow variant="a" />
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-20">
          <div className="max-w-2xl space-y-3">
            <Eyebrow tone="indigo">{t("site.howItWorks")}</Eyebrow>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{t("landing.howTitle")}</h2>
            <p className="text-muted-foreground text-lg">{t("landing.howBody")}</p>
          </div>
          <ol className="grid gap-5 md:grid-cols-3">
            {STEPS.map((n) => {
              const Icon = STEP_ICONS[n];
              return (
                <li
                  key={n}
                  className={cn("reveal surface tone-tint top-line bg-card group relative overflow-hidden rounded-2xl border p-6", TONE_VARS[STEP_TONES[n]])}
                >
                  <span
                    className="display pointer-events-none absolute -top-3 right-3 text-8xl text-[color-mix(in_oklab,var(--t)_16%,transparent)] select-none"
                    aria-hidden="true"
                  >
                    {n}
                  </span>
                  <div className="mb-5 flex items-center gap-4">
                    <IconPlate>
                      <Icon />
                    </IconPlate>
                    <span className="eyebrow">{t("landing.step", { n })}</span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight">{t(`landing.step${n}Title`)}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{t(`landing.step${n}Body`)}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <IndigoField as="section" id="sample" flip className="scroll-mt-16">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
              <Eyebrow tone="violet">{t("site.sampleReport")}</Eyebrow>
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{t("landing.sampleTitle")}</h2>
              <p className="text-muted-foreground text-lg">{t("landing.sampleBody")}</p>
              <Link href="/methodology" className="inline-block text-sm underline underline-offset-4">
                {t("landing.methodLink")}
              </Link>
            </div>
            <Button asChild variant="outline" className="rounded-full border-white/40 bg-white/5 text-white hover:bg-white/15 hover:text-white">
              <Link href="/app">
                {t("landing.analyzeYourOwn")} <ArrowRightIcon />
              </Link>
            </Button>
          </div>
          <SampleReport sample={sample} t={t} />
        </div>
      </IndigoField>

      <section className="relative isolate overflow-hidden border-b">
        <SectionGlow variant="a" />
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-20">
          <div className="max-w-2xl space-y-3">
            <Eyebrow tone="cyan">{t("landing.featuresEyebrow")}</Eyebrow>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{t("landing.featuresTitle")}</h2>
            <p className="text-muted-foreground text-lg">{t("landing.featuresBody")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((n) => {
              const Icon = FEATURE_ICONS[n];
              return (
                <div
                  key={n}
                  className={cn(
                    "reveal surface surface-link tone-tint top-line bg-card group relative overflow-hidden rounded-2xl border p-5",
                    TONE_VARS[toneAt(n - 1)],
                  )}
                >
                  <div className="mb-4 flex items-start justify-between">
                    <IconPlate>
                      <Icon />
                    </IconPlate>
                    <span className="text-muted-foreground font-mono text-xs tracking-widest" aria-hidden="true">
                      {String(n).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="font-semibold tracking-tight">{t(`landing.f${n}Title`)}</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{t(`landing.f${n}Body`)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <IndigoField as="section" id="pricing" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-20">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <Eyebrow tone="pink">{t("site.pricing")}</Eyebrow>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{t("landing.pricingTitle")}</h2>
            <p className="text-muted-foreground text-lg">{t("landing.pricingBody")}</p>
          </div>
          <PricingTable />
        </div>
      </IndigoField>

      <section id="faq" className="relative isolate scroll-mt-16 overflow-hidden border-b">
        <SectionGlow variant="d" />
        <div className="mx-auto max-w-3xl space-y-8 px-4 py-20">
          <div className="space-y-3">
            <Eyebrow tone="amber">{t("site.faq")}</Eyebrow>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{t("landing.faqTitle")}</h2>
          </div>
          <div className="surface bg-card divide-y rounded-2xl border">
            {FAQ.map((n) => (
              <details key={n} className="group px-6 py-4.5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {t(`landing.q${n}`)}
                  <span
                    aria-hidden="true"
                    className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-full transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="text-muted-foreground mt-3 text-sm leading-relaxed">{t(`landing.a${n}`)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-20">
        <IndigoField className="mx-auto flex max-w-6xl flex-col items-center gap-6 rounded-3xl px-6 py-16 text-center">
          <h2 className="font-display max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{t("landing.ctaTitle")}</h2>
          <Button
            asChild
            size="lg"
            className="h-13 rounded-full bg-[#07080d] px-7 text-base text-white shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] hover:bg-black"
          >
            <Link href="/app">
              {t("common.analyzeLot")} <ArrowRightIcon />
            </Link>
          </Button>
          <p className="text-sm text-white/85">{t("landing.freeNote")}</p>
        </IndigoField>
      </section>
    </>
  );
}
