import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/components/page-header";
import { SetupForm } from "@/components/setup/setup-form";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { countryName, EXPORT_COUNTRIES, normalizeCountry, otherCountryOptions } from "@/lib/geo/countries";
import { bpsToPercent, draftFor, type OtherCountryDraft } from "@/lib/geo/estimate";
import { getT } from "@/lib/i18n/server";
import { OTHER_COUNTRY, suggestedResale } from "@/lib/setup/derive";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("setup.title") };
}

export default async function SetupPage() {
  const user = await requireUser();
  const t = await getT();
  const [row, profiles, account] = await Promise.all([
    prisma.userSettings.findUnique({ where: { userId: user.id }, select: { homeZip: true, exportProfileId: true } }),
    prisma.exportProfile.findMany({ where: { ownerUserId: null }, select: { countryCode: true } }),
    prisma.user.findUnique({ where: { id: user.id }, select: { country: true } }),
  ]);
  const priced = new Set(profiles.map((p) => p.countryCode));
  // The Baltics, Poland and Germany in their usual order, then any other country an admin added a profile for.
  const listed = [...EXPORT_COUNTRIES.filter((c) => priced.has(c)), ...[...priced].filter((c) => !(EXPORT_COUNTRIES as readonly string[]).includes(c)).sort()];
  const exportCountries = listed.map((code) => ({ code, name: countryName(code, t.locale) }));

  // A buyer who already made an estimated profile gets its figures back; otherwise the sign-up country starts the "other country" inputs.
  const own = row?.exportProfileId
    ? await prisma.exportProfile.findFirst({ where: { id: row.exportProfileId, ownerUserId: user.id } })
    : null;
  const country = normalizeCountry(account?.country);
  let initialOther: OtherCountryDraft | null = null;
  let suggested = suggestedResale(country, priced);
  if (own) {
    initialOther = { country: own.countryCode, duty: bpsToPercent(own.dutyBps), vat: bpsToPercent(own.vatBps), freight: String(own.oceanFreight) };
    suggested = OTHER_COUNTRY;
  } else if (suggested === OTHER_COUNTRY && country) {
    initialOther = draftFor(country);
  }

  return (
    <PageContainer className="max-w-2xl">
      <PageHeader title={t("setup.title")} description={t("setup.intro")} />
      <SetupForm
        exportCountries={exportCountries}
        otherCountries={otherCountryOptions(t.locale, ["US", ...priced])}
        suggested={suggested}
        initialOther={initialOther}
        initialZip={row?.homeZip && row.homeZip !== "77002" ? row.homeZip : ""}
      />
    </PageContainer>
  );
}
