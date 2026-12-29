import Link from "next/link";

import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { CookieSettingsLink } from "@/components/marketing/cookie-settings-link";
import { HeaderShell } from "@/components/marketing/header-shell";
import { legalConfig } from "@/lib/config/legal";
import { getT } from "@/lib/i18n/server";
import { waitlistOn } from "@/lib/waitlist";

export async function SiteHeader() {
  const t = await getT();
  const waitlist = await waitlistOn();
  const nav = [
    { href: "/#how-it-works", label: t("site.howItWorks") },
    { href: "/#sample", label: t("site.sampleReport") },
    { href: "/pricing", label: t("site.pricing") },
    { href: "/#faq", label: t("site.faq") },
  ];
  // The `group-data-[hero=true]/hdr:` classes apply only while the bar floats over the home page's indigo hero (see HeaderShell).
  // They are written out in full because Tailwind finds classes by reading the source text.
  return (
    <HeaderShell>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4">
        <Logo className="text-lg group-data-[hero=true]/hdr:[--logo:#fff] sm:text-2xl" />
        <nav aria-label={t("nav.main")} className="ml-4 hidden items-center gap-1 md:flex">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="text-muted-foreground hover:bg-accent hover:text-foreground rounded-md px-3 py-1.5 text-sm transition-colors group-data-[hero=true]/hdr:text-white/85 group-data-[hero=true]/hdr:hover:bg-white/10 group-data-[hero=true]/hdr:hover:text-white"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <LanguageSwitcher className="group-data-[hero=true]/hdr:bg-white/15 group-data-[hero=true]/hdr:[&_button]:text-white/75 group-data-[hero=true]/hdr:[&_button[aria-pressed=true]]:bg-white group-data-[hero=true]/hdr:[&_button[aria-pressed=true]]:text-[#111]" />
          <span className="hidden sm:inline-flex">
            <ThemeToggle className="group-data-[hero=true]/hdr:text-white group-data-[hero=true]/hdr:hover:bg-white/10 group-data-[hero=true]/hdr:hover:text-white" />
          </span>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden group-data-[hero=true]/hdr:text-white group-data-[hero=true]/hdr:hover:bg-white/10 group-data-[hero=true]/hdr:hover:text-white sm:inline-flex"
          >
            <Link href="/login">{t("common.signIn")}</Link>
          </Button>
          <Button asChild size="sm" className="px-3 sm:px-4">
            <Link href={waitlist ? "/waitlist" : "/app"}>{waitlist ? t("waitlist.ctaShort") : t("common.analyzeLot")}</Link>
          </Button>
        </div>
      </div>
    </HeaderShell>
  );
}

export async function SiteFooter() {
  const t = await getT();
  const waitlist = await waitlistOn();
  const product = [
    { href: "/#how-it-works", label: t("site.howItWorks") },
    { href: "/#sample", label: t("site.sampleReport") },
    { href: "/pricing", label: t("site.pricing") },
    { href: "/methodology", label: t("site.methodology") },
    { href: "/app/calculator", label: t("site.bidCalculator") },
    // on a phone the header has no room for "Sign in", and with the waitlist on its main button no longer leads there
    ...(waitlist ? [{ href: "/login", label: t("common.signIn") }] : []),
  ];
  const legal = [
    { href: "/terms", label: t("site.terms") },
    { href: "/privacy", label: t("site.privacy") },
    { href: "/refunds", label: t("site.refunds") },
    { href: "/dmca", label: t("legalFooter.dmca") },
  ];
  const operator = legalConfig();
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">{t("site.footerNote")}</p>
        </div>
        {[
          { title: t("site.product"), links: product },
          { title: t("site.legal"), links: legal },
        ].map((col) => (
          <div key={col.title} className="space-y-2 text-sm">
            <div className="font-medium">{col.title}</div>
            <ul className="text-muted-foreground space-y-1.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link className="hover:text-foreground" href={l.href}>
                    {l.label}
                  </Link>
                </li>
              ))}
              {col.title === t("site.legal") && (
                <li>
                  <CookieSettingsLink />
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
      <div className="text-muted-foreground space-y-1 border-t px-4 py-4 text-center text-xs">
        <p>© {new Date().getFullYear()} FlagBid</p>
        <p>{t("legalFooter.operator", { entity: operator.entity, address: operator.address })}</p>
      </div>
    </footer>
  );
}
