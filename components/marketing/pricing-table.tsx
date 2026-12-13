import Link from "next/link";

import { FreeTrialCard, PackCard, PackStage, packSequence, SingleCheck } from "@/components/billing/pack-card";
import { Button } from "@/components/ui/button";
import { PACKS, PLANS } from "@/lib/billing/plans";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";

export async function PricingTable() {
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  return (
    <div className="space-y-6">
      <PackStage t={t}>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" data-testid="pack-grid">
          {packSequence().map(({ id, prev }) => {
            const p = PACKS[id];
            return (
              <PackCard
                key={id}
                pack={p}
                prev={prev}
                t={t}
                intl={intl}
                action={(cls) => (
                  <Button asChild size="lg" className={cls}>
                    <Link href="/app/billing">{t("pricing.buyPack", { n: p.reports })}</Link>
                  </Button>
                )}
              />
            );
          })}
        </div>
        <div className="grid gap-2.5 lg:grid-cols-2">
          <FreeTrialCard
            t={t}
            intl={intl}
            reports={PLANS.FREE.monthlyCredits}
            action={(cls) => (
              <Button asChild className={cls}>
                <Link href="/app">{t("pricing.freeCta")}</Link>
              </Button>
            )}
          />
          <SingleCheck
            t={t}
            intl={intl}
            action={(cls) => (
              <Button asChild className={cls}>
                <Link href="/app/billing">{t("pricing.buySingle")}</Link>
              </Button>
            )}
          />
        </div>
      </PackStage>
      <p className="text-muted-foreground text-center text-sm">{t("pricing.packsNote")}</p>
    </div>
  );
}
