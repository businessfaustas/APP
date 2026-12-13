"use client";

import {
  BookOpenIcon,
  CalculatorIcon,
  CreditCardIcon,
  EyeIcon,
  ArrowUpRightIcon,
  GaugeIcon,
  HistoryIcon,
  LayoutGridIcon,
  LogOutIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export interface ShellUser {
  name: string | null;
  email: string;
  role: "USER" | "ADMIN";
  plan: string;
  creditsRemaining: number;
  isDemo: boolean;
}

type NavKey = "dashboard" | "compare" | "calculator" | "watchlist" | "history" | "journal" | "settings" | "billing";
type NavItem = { href: string; key: NavKey; icon: typeof GaugeIcon; exact?: boolean };

const ITEMS: Record<NavKey, NavItem> = {
  dashboard: { href: "/app", key: "dashboard", icon: GaugeIcon, exact: true },
  compare: { href: "/app/compare", key: "compare", icon: LayoutGridIcon },
  calculator: { href: "/app/calculator", key: "calculator", icon: CalculatorIcon },
  watchlist: { href: "/app/watchlist", key: "watchlist", icon: EyeIcon },
  history: { href: "/app/history", key: "history", icon: HistoryIcon },
  journal: { href: "/app/journal", key: "journal", icon: BookOpenIcon },
  settings: { href: "/app/settings", key: "settings", icon: SettingsIcon },
  billing: { href: "/app/billing", key: "billing", icon: CreditCardIcon },
};

const GROUPS = [
  { label: null, items: [ITEMS.dashboard] },
  { label: "groupAnalyze", items: [ITEMS.compare, ITEMS.calculator] },
  { label: "groupTrack", items: [ITEMS.watchlist, ITEMS.history, ITEMS.journal] },
  { label: "groupAccount", items: [ITEMS.settings, ITEMS.billing] },
] as const;

const MOBILE_NAV = [ITEMS.dashboard, ITEMS.compare, ITEMS.watchlist, ITEMS.history, ITEMS.settings];

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string | null, email: string): string {
  const source = (name ?? email).trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

const ACTIVE_PILL = "bg-[linear-gradient(135deg,var(--brand),oklch(0.55_0.22_300))] text-white shadow-[0_10px_24px_-10px_var(--brand)]";

function NavLink({ item, active, label }: { item: NavItem; active: boolean; label: string }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground relative flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-all",
        active && cn(ACTIVE_PILL, "font-semibold hover:bg-transparent hover:text-white"),
      )}
    >
      <item.icon className={cn("size-[17px] shrink-0", active ? "opacity-100" : "opacity-75")} />
      {label}
    </Link>
  );
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[288px_1fr]">
      {/* Desktop sidebar: a floating glass panel */}
      <div className="hidden p-3 pr-0 md:block">
        <aside className="bg-sidebar surface sticky top-3 isolate flex h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-[2rem] border backdrop-blur-xl">
          <div className="px-6 pt-6 pb-4">
            <Logo href="/app" className="text-2xl" />
          </div>
          <div className="px-4 pb-2">
            <Button asChild className="w-full" size="lg">
              <Link href="/app">
                <PlusIcon /> {t("nav.newAnalysis")}
              </Link>
            </Button>
          </div>
          <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-3" aria-label={t("nav.main")}>
            {GROUPS.map((g, i) => (
              <div key={i} className="space-y-1">
                {g.label && <div className="label px-4 pb-1">{t(`nav.${g.label}`)}</div>}
                {g.items.map((item) => (
                  <NavLink key={item.href} item={item} active={isActive(pathname, item.href, item.exact)} label={t(`nav.${item.key}`)} />
                ))}
              </div>
            ))}
            {user.role === "ADMIN" && (
              <div className="space-y-1">
                <NavLink item={{ href: "/admin", key: "dashboard", icon: ShieldIcon }} active={pathname.startsWith("/admin")} label={t("nav.admin")} />
              </div>
            )}
          </nav>
          <div className="space-y-3 p-4">
            <Link
              href="/app/billing"
              className="dark group relative isolate flex items-end justify-between gap-3 overflow-hidden rounded-3xl px-5 py-4 text-white transition-transform hover:-translate-y-0.5"
              style={{ background: "linear-gradient(140deg, oklch(0.46 0.2 275), oklch(0.34 0.19 300))" }}
            >
              <span aria-hidden="true" className="absolute -top-10 -right-8 -z-10 size-32 rounded-full bg-white/15 blur-2xl" />
              <span className="min-w-0">
                <span className="block text-xs font-medium text-white/80">{t("billing.creditsLeft")}</span>
                <span className="display block text-[2.4rem]">{user.creditsRemaining}</span>
              </span>
              <span className="flex items-center gap-1 pb-1.5 text-xs font-semibold text-white/90">
                {t(`pricing.plans.${planId(user.plan)}.name`)}
                <ArrowUpRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
            <div className="flex items-center gap-3 px-1">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                style={{ background: "linear-gradient(135deg, oklch(0.56 0.21 275), oklch(0.6 0.2 320))" }}
              >
                {initials(user.name, user.email)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{user.name ?? user.email}</div>
                <div className="flex items-center gap-1.5">
                  {user.isDemo ? (
                    <Badge variant="info">{t("common.demo")}</Badge>
                  ) : (
                    <span className="text-muted-foreground truncate text-xs">{user.email}</span>
                  )}
                </div>
              </div>
              <form action="/api/auth/logout" method="post">
                <button
                  type="submit"
                  aria-label={t("common.signOut")}
                  title={t("common.signOut")}
                  className="text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground inline-flex size-9 cursor-pointer items-center justify-center rounded-full"
                >
                  <LogOutIcon className="size-4" />
                </button>
              </form>
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile top bar */}
      <header className="bg-background/70 sticky top-0 z-30 flex items-center justify-between gap-2 border-b px-4 py-2.5 backdrop-blur-xl md:hidden">
        <Logo href="/app" className="text-lg" />
        <div className="flex items-center gap-1">
          <Link href="/app/billing" className="num bg-muted rounded-full px-3 py-1.5 text-xs font-semibold">
            {t("common.creditsN", { n: user.creditsRemaining })}
          </Link>
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="min-w-0 pb-28 md:pb-10">{children}</main>

      {/* Mobile bottom nav */}
      <nav
        className="pb-safe bg-card/85 surface fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 gap-1 rounded-full border p-1.5 backdrop-blur-xl md:hidden"
        aria-label={t("nav.main")}
      >
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "text-muted-foreground flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition-all",
                active && cn(ACTIVE_PILL, "font-semibold"),
              )}
            >
              <item.icon className="size-5" />
              {t(`nav.${item.key}`)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function planId(plan: string): "FREE" | "PRO" | "BUSINESS" {
  return plan === "PRO" || plan === "BUSINESS" ? plan : "FREE";
}
