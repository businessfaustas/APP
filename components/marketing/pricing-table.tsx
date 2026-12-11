import Link from "next/link";

import { FreeTrialCard, PackCard, packSequence, SaveBanner, SingleCheck } from "@/components/billing/pack-card";
import { Button } from "@/components/ui/button";
import { FEATURED_PACK, PACKS, PLANS } from "@/lib/billing/plans";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";

export async function PricingTable() {
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  return (
    <div className="space-y-8">
      <SaveBanner t={t} />
      <div className="grid gap-5 pt-5 sm:grid-cols-2 lg:grid-cols-4" data-testid="pack-grid">
        {packSequence().map(({ id, prev }) => {
          const p = PACKS[id];
          const featured = id === FEATURED_PACK;
          return (
            <PackCard
              key={id}
              pack={p}
              prev={prev}
              featured={featured}
              t={t}
              intl={intl}
              action={
                <Button asChild size="lg" variant={featured ? "default" : "outline"} className="w-full">
                  <Link href="/app/billing">{t("pricing.buyPack", { n: p.reports })}</Link>
                </Button>
              }
            />
          );
        })}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <FreeTrialCard
          t={t}
          reports={PLANS.FREE.monthlyCredits}
          action={
            <Button asChild>
              <Link href="/app">{t("pricing.freeCta")}</Link>
            </Button>
          }
        />
        <SingleCheck
          t={t}
          intl={intl}
          action={
            <Button asChild variant="outline">
              <Link href="/app/billing">{t("pricing.buySingle")}</Link>
            </Button>
          }
        />
      </div>
      <p className="text-muted-foreground text-center text-sm">{t("pricing.packsNote")}</p>
    </div>
  );
}
