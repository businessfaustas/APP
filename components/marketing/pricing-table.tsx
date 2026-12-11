import { CheckIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BUNDLE_ORDER, FEATURED_PACK, PACKS, PLANS, pricePerReport, SINGLE_PACK } from "@/lib/billing/plans";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";
import { cn, formatEur } from "@/lib/utils";

const PACK_FEATURES = ["packF1", "packF2", "packF3"] as const;

/** Share saved per car against buying the cars one at a time, as a whole percent. */
function savingPct(id: (typeof BUNDLE_ORDER)[number]): number {
  const base = pricePerReport(PACKS[SINGLE_PACK]);
  return Math.round((1 - pricePerReport(PACKS[id]) / base) * 100);
}

export async function PricingTable() {
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  return (
    <div className="space-y-12">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="pack-grid">
          {BUNDLE_ORDER.map((id) => {
            const p = PACKS[id];
            const featured = id === FEATURED_PACK;
            const save = savingPct(id);
            return (
              <Card key={id} className={cn("relative flex flex-col", featured && "ring-primary ring-2")} data-testid={`pack-${p.reports}`}>
                {featured && <Badge className="absolute -top-2.5 left-6">{t("pricing.bestValue")}</Badge>}
                <CardHeader>
                  <CardTitle className="text-lg">{t("pricing.packName", { n: p.reports })}</CardTitle>
                  <CardDescription className="flex items-center gap-2">
                    {t("pricing.perCar", { price: formatEur(pricePerReport(p), intl) })}
                    {save > 0 && <Badge variant="go">{t("pricing.save", { pct: save })}</Badge>}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-5">
                  <div className="display text-[3.2rem]">{formatEur(p.price, intl)}</div>
                  <ul className="flex-1 space-y-2 text-sm">
                    {PACK_FEATURES.map((k) => (
                      <li key={k} className="flex gap-2">
                        <CheckIcon className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        {t(`pricing.${k}`)}
                      </li>
                    ))}
                  </ul>
                  <Button asChild variant={featured ? "default" : "outline"} className="w-full">
                    <Link href="/app/billing">{t("pricing.buyPack", { n: p.reports })}</Link>
                  </Button>
                  <p className="text-muted-foreground text-xs leading-relaxed">{t("renewal.pack", { price: formatEur(p.price, intl) })}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <div data-testid="pack-1" className="bg-card flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border p-4 sm:p-5">
          <div className="min-w-0">
            <div className="font-semibold">{t("pricing.singleTitle")}</div>
            <div className="text-muted-foreground text-sm">{t("pricing.singleBody")}</div>
          </div>
          <div className="flex items-center gap-4">
            <span className="display text-[2.4rem]">{formatEur(PACKS[SINGLE_PACK].price, intl)}</span>
            <Button asChild variant="outline">
              <Link href="/app/billing">{t("pricing.buySingle")}</Link>
            </Button>
          </div>
          <p className="text-muted-foreground basis-full text-xs leading-relaxed">{t("renewal.pack", { price: formatEur(PACKS[SINGLE_PACK].price, intl) })}</p>
        </div>
        <p className="text-muted-foreground text-center text-sm">{t("pricing.packsNote")}</p>
        <p className="text-center text-sm">
          <Link href="/app" className="text-primary font-medium underline-offset-4 hover:underline">
            {t("pricing.freeTrial", { n: PLANS.FREE.monthlyCredits })}
          </Link>
        </p>
      </div>
    </div>
  );
}
