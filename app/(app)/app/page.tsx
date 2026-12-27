import type { Metadata } from "next";
import Link from "next/link";

import { FileSearchIcon } from "@/components/icons";
import { HeroScan } from "@/components/dashboard/hero-scan";
import { ScoreGauge } from "@/components/dashboard/charts";
import { ActivityChart, CountInt, CountUsd, LotCard, TileTitle, VerdictMix, type LotCardData } from "@/components/dashboard/widgets";
import { AnalyzeBar } from "@/components/input/analyze-bar";
import { MetalObject } from "@/components/metal-object";
import { EmptyState, PageContainer } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { lotPhoto, lotVisual } from "@/lib/analysis/visual";
import { defaultMarket, marketChoices } from "@/lib/analysis/marketCountry";
import { failStaleAnalyses } from "@/lib/analysis/stale";
import { requireUser } from "@/lib/auth/session";
import { DEMO_LOTS } from "@/lib/config/demo";
import { features } from "@/lib/config/env";
import { prisma } from "@/lib/db/prisma";
import type { DamageAssessment, NormalizedListing, VehicleInfo } from "@/lib/domain/schemas";
import { countryName } from "@/lib/geo/countries";
import { countdownLabel, damageLabel } from "@/lib/i18n/labels";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("dash.title") };
}

function title(l: NormalizedListing | null, fallback: string): string {
  if (!l) return fallback;
  return [l.year, l.make, l.model].filter(Boolean).join(" ") || fallback;
}

const DAY_MS = 86_400_000;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ input?: string }> }) {
  const user = await requireUser();
  await failStaleAnalyses({ userId: user.id }); // a run that was cut off must not stay on "Running"
  const sp = await searchParams;
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - 13 * DAY_MS);
  const completed = { userId: user.id, status: "COMPLETED" as const };

  const [recent, watch, counts, avg, goProfit, lastDays] = await Promise.all([
    prisma.analysis.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        status: true,
        verdict: true,
        maxBid: true,
        dealScore: true,
        createdAt: true,
        listingSnapshot: true,
        vehicleInfo: true,
        damage: true,
        inputValue: true,
        currentStep: true,
        listing: { select: { photos: { orderBy: { position: "asc" }, take: 1, select: { id: true, originalUrl: true, storagePath: true } } } },
      },
    }),
    prisma.watchlistItem.findMany({
      where: { userId: user.id, listing: { saleDate: { gte: new Date() } } },
      include: { listing: true },
      orderBy: { listing: { saleDate: "asc" } },
      take: 5,
    }),
    prisma.analysis.groupBy({ by: ["verdict"], where: completed, _count: true }),
    prisma.analysis.aggregate({ where: completed, _avg: { dealScore: true } }),
    prisma.analysis.aggregate({ where: { ...completed, verdict: "GO" }, _sum: { expectedProfit: true } }),
    prisma.analysis.findMany({ where: { userId: user.id, createdAt: { gte: since } }, select: { createdAt: true } }),
  ]);
  // Until they answer the three setup questions, reports are built on US defaults: say so, once, with a way to fix it.
  const settingsRow = await prisma.userSettings.findUnique({ where: { userId: user.id }, select: { onboardedAt: true, buyPurpose: true } });
  const needsSetup = !user.isDemo && settingsRow?.onboardedAt == null;
  // Where this car is sold decides which prices it is compared with: the buyer picks it next to the analyze box.
  const marketCodes = await marketChoices(user.id);
  const savedMarket = await defaultMarket(user.id, marketCodes);
  const markets = marketCodes.map((code) => ({ code, name: countryName(code, t.locale) }));
  const total = counts.reduce((a, c) => a + c._count, 0);
  const byVerdict = Object.fromEntries(counts.filter((c) => c.verdict).map((c) => [c.verdict, c._count])) as Partial<
    Record<"GO" | "BE_CAUTIOUS" | "WALK_AWAY", number>
  >;
  const goCount = byVerdict.GO ?? 0;
  const avgScore = avg._avg.dealScore === null ? null : Math.round(avg._avg.dealScore);

  const dayFmt = new Intl.DateTimeFormat(intl, { month: "short", day: "numeric", timeZone: "UTC" });
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since.getTime() + i * DAY_MS);
    const key = d.toISOString().slice(0, 10);
    return { date: key, label: dayFmt.format(d), count: lastDays.filter((a) => a.createdAt.toISOString().slice(0, 10) === key).length };
  });
  const recentDays = days.reduce((a, d) => a + d.count, 0);

  const lots: LotCardData[] = recent.map((a) => {
    const l = a.listingSnapshot as NormalizedListing | null;
    return {
      id: a.id,
      title: title(l, a.inputValue),
      meta: [l?.primaryDamage ? damageLabel(t, l.primaryDamage) : null, formatDate(a.createdAt, intl)].filter(Boolean).join(" · "),
      status: a.status,
      needsInput: a.currentStep === "NEEDS_INPUT",
      verdict: a.verdict,
      maxBid: a.maxBid,
      dealScore: a.dealScore,
      visual: lotVisual({
        listing: l,
        vehicle: a.vehicleInfo as VehicleInfo | null,
        damage: a.damage as DamageAssessment | null,
        verdict: a.verdict,
        photo: lotPhoto(a.listing?.photos[0], l),
      }),
    };
  });

  // The latest finished lot with a real photo of its own (a sample lot's drawn placeholder is not one).
  const heroLot = lots.find((l) => l.status === "COMPLETED" && l.visual.photo && !l.visual.photo.startsWith("/demo-photos/"));

  return (
    <PageContainer>
      {/* the first row: the orange tile with the analyze box and a car, and the black credits tile */}
      <div className="grid gap-2.5 lg:grid-cols-12">
        <Card tone="accent" className="ember rise relative overflow-hidden px-6 py-7 sm:px-9 sm:py-9 lg:col-span-8">
          <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-6">
              <TileTitle onAccent>{t("dash.title")}</TileTitle>
              <div>
                <h1 className="display text-[2.5rem] sm:text-[3.3rem]">{t("dash.heading")}</h1>
                <p className="mt-3 max-w-md text-[0.95rem] text-[#111]/90">{t("dash.body")}</p>
              </div>
              <AnalyzeBar
                demoLots={features.demoMode() ? DEMO_LOTS : []}
                initialInput={sp.input ?? ""}
                onAccent
                markets={markets}
                defaultMarket={savedMarket}
                defaultPurpose={settingsRow?.buyPurpose ?? "RESELL"}
              />
            </div>
            <HeroScan lot={heroLot?.visual.photo ? { id: heroLot.id, photo: heroLot.visual.photo, title: heroLot.title, maxBid: heroLot.maxBid } : null} />
          </div>
        </Card>

        <Card tone="ink" className="rise relative overflow-hidden px-6 lg:col-span-4" style={{ ["--i" as string]: 1 }}>
          <div className="flex items-center justify-between gap-3">
            <TileTitle>{t("billing.creditsLeft")}</TileTitle>
            <span className="plate rounded-full px-3 py-1 text-[11px]">{t(`pricing.plans.${user.plan}.name`)}</span>
          </div>
          <div className="display relative z-10 text-[5.5rem]">
            <CountInt value={user.creditsRemaining} />
          </div>
          <MetalObject
            object="tokens"
            sizes="380px"
            className="absolute top-11 right-3 w-36 lg:static lg:my-auto lg:w-[108%] lg:max-w-[24rem] lg:self-center"
          />
          <Button asChild className="relative z-10 mt-auto w-full" size="lg">
            <Link href="/app/billing">{t("nav.billing")}</Link>
          </Button>
        </Card>
      </div>

      {needsSetup && (
        <Card data-testid="setup-card" tone="ink" className="flex-col gap-3 px-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{t("setup.cardTitle")}</p>
            <p className="text-muted-foreground text-sm">{t("setup.cardBody")}</p>
          </div>
          <Button asChild>
            <Link href="/app/setup">{t("setup.cardButton")}</Link>
          </Button>
        </Card>
      )}

      {/* the second row: how much was analyzed, and how it came out */}
      <div className="grid gap-2.5 lg:grid-cols-12">
        <Card tone="ink" className="rise px-6 sm:px-8 sm:py-7 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <TileTitle>{t("dash.reports")}</TileTitle>
            <Link href="/app/history" className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-4">
              {t("dash.viewAll")}
            </Link>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="display text-[4rem]">
              <CountInt value={total} />
            </span>
            <span className="text-muted-foreground text-sm">{t("dash.recentN", { n: recentDays })}</span>
          </div>
          <ActivityChart days={days} className="mt-6 flex-1" />
        </Card>
        <Card tone="ink" className="rise items-stretch px-6 sm:px-8 sm:py-7 lg:col-span-5" style={{ ["--i" as string]: 1 }}>
          <div className="flex flex-1 items-center justify-center pt-1">
            <ScoreGauge value={avgScore} label={t("dash.avgScore")} sub={t("dash.scoreSub")} />
          </div>
          <VerdictMix counts={byVerdict} />
        </Card>
      </div>

      {/* the third row: what the good ones are worth, and what is coming up */}
      <div className="grid gap-2.5 lg:grid-cols-12">
        <Card tone="ink" className="rise relative overflow-hidden px-6 sm:px-8 sm:py-7 lg:col-span-7">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -bottom-32 size-80 rounded-full bg-[radial-gradient(closest-side,rgb(255_90_31/0.55),transparent)]"
          />
          <TileTitle>{t("dash.potentialProfit")}</TileTitle>
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="display text-[4rem]">
                <CountUsd value={goProfit._sum.expectedProfit ?? 0} />
              </div>
              <p className="text-muted-foreground mt-2 text-sm">{t("dash.profitSub")}</p>
            </div>
            <div className="w-full sm:w-60">
              <div className="flex items-baseline justify-between text-sm">
                <span>{t("dash.goDeals")}</span>
                <span className="num">
                  <span className="font-medium">{goCount}</span>
                  <span className="text-muted-foreground"> / {total}</span>
                </span>
              </div>
              <div className="screen-in mt-2.5 h-2.5 overflow-hidden rounded-full" aria-hidden="true">
                {goCount > 0 && (
                  <div className="grow-x bg-brand h-full rounded-full" style={{ width: `${Math.max(4, Math.round((goCount / total) * 100))}%` }} />
                )}
              </div>
            </div>
          </div>
        </Card>
        <Card tone="ink" className="rise px-6 sm:px-8 sm:py-7 lg:col-span-5" style={{ ["--i" as string]: 1 }}>
          <div className="flex items-center justify-between">
            <TileTitle>{t("dash.upcoming")}</TileTitle>
            <Link href="/app/watchlist" className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-4">
              {t("nav.watchlist")}
            </Link>
          </div>
          {watch.length === 0 ? (
            <p className="text-muted-foreground max-w-xs text-sm">{t("dash.noUpcoming")}</p>
          ) : (
            <ul className="-mx-3 space-y-0.5">
              {watch.map((w) => (
                <li key={w.id}>
                  <Link
                    href={w.analysisId ? `/app/analyses/${w.analysisId}` : "/app/watchlist"}
                    className="hover:bg-foreground/[0.06] flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm"
                  >
                    <span className="truncate">{[w.listing.year, w.listing.make, w.listing.model].filter(Boolean).join(" ")}</span>
                    <span className="num text-muted-foreground shrink-0 text-xs">{countdownLabel(t, w.listing.saleDate)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section className="space-y-3 pt-3">
        <div className="flex items-center justify-between">
          <TileTitle className="text-base">{t("dash.recent")}</TileTitle>
          <Link href="/app/history" className="text-sm underline underline-offset-4">
            {t("dash.viewAll")}
          </Link>
        </div>
        {lots.length === 0 ? (
          <Card>
            <CardContent>
              <EmptyState icon={<FileSearchIcon />} title={t("dash.noAnalyses")}>
                {features.demoMode() ? t("dash.pasteFirstDemo") : t("dash.pasteFirst")}
              </EmptyState>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {lots.slice(0, 4).map((lot, i) => (
              <LotCard key={lot.id} lot={lot} index={i} />
            ))}
          </div>
        )}
      </section>
    </PageContainer>
  );
}
