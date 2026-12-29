import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WaitlistForm } from "@/components/marketing/waitlist-form";
import { IndigoField } from "@/components/ui/indigo-field";
import { getT } from "@/lib/i18n/server";
import { waitlistOn } from "@/lib/waitlist";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("waitlist.title"), description: t("waitlist.body"), robots: { index: false } };
}

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  const t = await getT();
  // once the site is open there is nothing to wait for
  if (!(await waitlistOn())) redirect("/");
  const { closed } = await searchParams;
  return (
    <div className="px-4 py-16 sm:py-24">
      <IndigoField className="mx-auto max-w-2xl rounded-3xl px-5 py-12 text-center sm:px-10 sm:py-16">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{t("waitlist.title")}</h1>
        <p className="mx-auto mt-4 max-w-md text-base text-pretty text-white/90">{closed ? t("waitlist.closedSignup") : t("waitlist.body")}</p>
        <WaitlistForm className="mt-8" />
      </IndigoField>
    </div>
  );
}
