import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";
import { waitlistOn } from "@/lib/waitlist";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { formatDate } from "@/lib/utils";

/** Date the page's content last changed (also in the sitemap). */
const UPDATED = "2026-12-15";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("method.metaTitle"), description: t("method.metaDescription"), alternates: { canonical: "/methodology" } };
}

type Key = Parameters<Awaited<ReturnType<typeof getT>>>[0];

export default async function MethodologyPage() {
  const t = await getT();
  const waitlist = await waitlistOn();
  const k = (key: string) => key as Key;
  const section = (n: number, paragraphs: string[], bullets: string[] = [], middle?: string) => (
    <section key={n} className="space-y-3">
      <h2>{t(k(`method.s${n}Title`))}</h2>
      {paragraphs.slice(0, 1).map((p) => (
        <p key={p}>{t(k(p))}</p>
      ))}
      {bullets.length > 0 && (
        <ul>
          {bullets.map((b) => (
            <li key={b}>{t(k(b))}</li>
          ))}
        </ul>
      )}
      {middle && <p>{t(k(middle))}</p>}
      {paragraphs.slice(1).map((p) => (
        <p key={p}>{t(k(p))}</p>
      ))}
    </section>
  );
  return (
    <article className="mx-auto max-w-3xl px-4 py-16" data-testid="methodology">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{t("method.title")}</h1>
      <p className="text-muted-foreground mt-2 text-sm">{t("method.updated", { date: formatDate(UPDATED, INTL_LOCALE[t.locale]) })}</p>
      <p className="mt-6 text-base leading-relaxed">{t("method.intro")}</p>
      <div className="text-muted-foreground [&_h2]:text-foreground mt-8 space-y-8 text-sm leading-relaxed [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {section(1, ["method.s1P1", "method.s1P2"], ["method.s1B1", "method.s1B2", "method.s1B3"])}
        {section(2, ["method.s2P1", "method.s2P2"])}
        {section(3, ["method.s3P1", "method.s3P2"])}
        {section(4, ["method.s4P1", "method.s4P2"], ["method.s4B1", "method.s4B2", "method.s4B3"])}
        {section(5, ["method.s5P1", "method.s5P2"], ["method.s5B1", "method.s5B2", "method.s5B3", "method.s5B4", "method.s5B5"])}
        {section(6, ["method.s6P1", "method.s6P2"], ["method.s6B1", "method.s6B2", "method.s6B3"])}
        {section(7, ["method.s7P1", "method.s7P2"])}
        {section(8, ["method.s8P1", "method.s8P2"])}
        {section(9, [], ["method.s9B1", "method.s9B2", "method.s9B3", "method.s9B4", "method.s9B5"], "method.s9P1")}
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild>
          <Link href={waitlist ? "/waitlist" : "/app"}>{waitlist ? t("waitlist.cta") : t("method.analyze")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/#sample">{t("method.backToSample")}</Link>
        </Button>
      </div>
    </article>
  );
}
