import Link from "next/link";

import { FreeTrialCard, PackCard, PackStage, packSequence, SingleCheck } from "@/components/billing/pack-card";
import { Button } from "@/components/ui/button";
import { PACKS, PLANS } from "@/lib/billing/plans";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";
import { waitlistOn } from "@/lib/waitlist";

export async function PricingTable() {
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  const waitlist = await waitlistOn();
  /** Where a buy button leads and what it says: the waitlist while nothing is on sale. */
  const to = (href: string, label: string) => (waitlist ? <Link href="/waitlist">{t("waitlist.cta")}</Link> : <Link href={href}>{label}</Link>);
  return (
    <div className="space-y-6">
      {waitlist && (
        <p className="bg-caution-soft text-foreground mx-auto max-w-2xl rounded-2xl px-4 py-3 text-center text-sm" data-testid="pricing-not-open">
          {t("waitlist.pricingNote")}
        </p>
      )}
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
                    {to("/app/billing", t("pricing.buyPack", { n: p.reports }))}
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
                {to("/app", t("pricing.freeCta"))}
              </Button>
            )}
          />
          <SingleCheck
            t={t}
            intl={intl}
            action={(cls) => (
              <Button asChild className={cls}>
                {to("/app/billing", t("pricing.buySingle"))}
              </Button>
            )}
          />
        </div>
      </PackStage>
      <p className="text-muted-foreground text-center text-sm">{t("pricing.packsNote")}</p>
    </div>
  );
}
