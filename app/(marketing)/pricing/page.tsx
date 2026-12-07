import type { Metadata } from "next";

import { PricingTable } from "@/components/marketing/pricing-table";
import { IndigoField } from "@/components/ui/indigo-field";
import { JsonLd } from "@/components/seo/json-ld";
import { BRAND_NAME } from "@/lib/brand";
import { appUrl } from "@/lib/config/deployment";
import { getT } from "@/lib/i18n/server";
import { breadcrumbSchema, faqSchema } from "@/lib/seo/schema";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("pricing.title"), description: t("pricing.subtitle"), alternates: { canonical: "/pricing" } };
}

const NOTES = ["n1", "n2", "n3", "n4"] as const;

export default async function PricingPage() {
  const t = await getT();
  const base = appUrl();
  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:py-14">
      <JsonLd
        data={[
          breadcrumbSchema([
            { name: BRAND_NAME, url: base },
            { name: t("pricing.title"), url: `${base}/pricing` },
          ]),
          faqSchema(NOTES.map((n) => ({ q: t(`pricing.${n}q`), a: t(`pricing.${n}a`) }))),
        ]}
      />
      <IndigoField className="rounded-3xl px-6 py-12 text-center">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{t("pricing.title")}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg text-white/90">{t("pricing.subtitle")}</p>
      </IndigoField>
      <PricingTable />
      <div className="mx-auto grid max-w-4xl gap-x-10 gap-y-6 sm:grid-cols-2">
        {NOTES.map((n) => (
          <div key={n}>
            <h2 className="font-medium">{t(`pricing.${n}q`)}</h2>
            <p className="text-muted-foreground mt-1 text-sm">{t(`pricing.${n}a`)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
