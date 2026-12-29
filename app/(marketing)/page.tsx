import { ArrowRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FEATURE_ICONS, IconPlate, STEP_ICONS } from "@/components/marketing/feature-icons";
import { PricingTable } from "@/components/marketing/pricing-table";
import { WaitlistForm } from "@/components/marketing/waitlist-form";
import { SampleReport } from "@/components/marketing/sample-report";
import { JsonLd } from "@/components/seo/json-ld";
import { PACK_ORDER, PACKS, PLANS } from "@/lib/billing/plans";
import { BRAND_NAME } from "@/lib/brand";
import { appUrl } from "@/lib/config/deployment";
import { legalConfig } from "@/lib/config/legal";
import { faqSchema, organizationSchema, softwareApplicationSchema, websiteSchema } from "@/lib/seo/schema";
import { LandingHero } from "@/components/marketing/landing-hero";
import { IndigoField } from "@/components/ui/indigo-field";
import { Button } from "@/components/ui/button";
import { runDemoFixtureOffline } from "@/lib/demo/offline";
import { demoShowcase } from "@/lib/demo/showcase";
import { getT } from "@/lib/i18n/server";
import { waitlistOn } from "@/lib/waitlist";
import { TONE_DOT, TONE_VARS, toneAt, type Tone } from "@/lib/ui/tones";
import { cn } from "@/lib/utils";

const STEPS = [1, 2, 3] as const;
const STEP_TONES: Record<(typeof STEPS)[number], Tone> = { 1: "indigo", 2: "violet", 3: "cyan" };

/** A low orange light at one side of a section, so the page is not one flat dark or light fill (literal classes: Tailwind reads the source). */
const GLOWS = {
  a: "bg-[radial-gradient(44rem_22rem_at_0%_100%,color-mix(in_oklab,var(--brand)_13%,transparent),transparent_72%)]",
  d: "bg-[radial-gradient(44rem_22rem_at_100%_0%,color-mix(in_oklab,var(--brand)_13%,transparent),transparent_72%)]",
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

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: { absolute: t("site.metaTitle") }, description: t("site.metaDescription"), alternates: { canonical: "/" } };
}

export default async function LandingPage() {
  const t = await getT();
  const waitlist = await waitlistOn();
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
      <LandingHero t={t} showcase={demoShowcase(t, now)} maxBid={sample.calc.maxBid} breakEven={sample.calc.breakEvenBid} waitlist={waitlist} />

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

      <IndigoField as="section" id="sample" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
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
          {waitlist ? (
            <>
              <p className="max-w-xl text-pretty text-white/90">{t("waitlist.body")}</p>
              <WaitlistForm />
            </>
          ) : (
            <>
              <Button asChild size="lg" className="h-13">
                <Link href="/app">
                  {t("common.analyzeLot")} <ArrowRightIcon />
                </Link>
              </Button>
              <p className="text-sm text-white/85">{t("landing.freeNote")}</p>
            </>
          )}
        </IndigoField>
      </section>
    </>
  );
}
