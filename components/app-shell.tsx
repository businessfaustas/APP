"use client";

import {
  CalculatorIcon,
  Columns2Icon,
  EyeIcon,
  HistoryIcon,
  HouseIcon,
  LogOutIcon,
  type LucideIcon,
  NotebookPenIcon,
  PlusIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogoArt } from "@/components/brand";
import { requestNewAnalysis } from "@/components/input/new-analysis-event";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
type NavItem = { href: string; key: NavKey; icon: LucideIcon; exact?: boolean };

const ITEMS: Record<NavKey, NavItem> = {
  dashboard: { href: "/app", key: "dashboard", icon: HouseIcon, exact: true },
  compare: { href: "/app/compare", key: "compare", icon: Columns2Icon },
  calculator: { href: "/app/calculator", key: "calculator", icon: CalculatorIcon },
  watchlist: { href: "/app/watchlist", key: "watchlist", icon: EyeIcon },
  history: { href: "/app/history", key: "history", icon: HistoryIcon },
  journal: { href: "/app/journal", key: "journal", icon: NotebookPenIcon },
  settings: { href: "/app/settings", key: "settings", icon: SlidersHorizontalIcon },
  billing: { href: "/app/billing", key: "billing", icon: WalletIcon },
};

const MOBILE_NAV = [ITEMS.dashboard, ITEMS.compare, ITEMS.watchlist, ITEMS.history, ITEMS.settings];

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string | null, email: string): string {
  const source = (name ?? email).trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/**
 * The app's frame: no sidebar. A top bar of three pieces on the grey canvas: the logo on a white tile, a metal bar of icons (the page you
 * are on opens into an orange key with its name; the others show theirs under the bar) and, on the right, the credits, the New analysis button and the account. On a phone the
 * same black pill sits at the bottom.
 */
function NavPill({ item, active, label }: { item: NavItem; active: boolean; label: string }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav focus-visible:ring-ring relative flex h-10 items-center rounded-full text-sm font-medium whitespace-nowrap transition-[padding,background-color,color] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] outline-none focus-visible:ring-2 motion-reduce:transition-none",
        active ? "nav-key text-brand-foreground px-2.5 lg:px-4" : "text-muted-foreground hover:text-foreground px-2.5 hover:bg-white/8 lg:px-3",
      )}
    >
      <item.icon className="size-[1.15rem] shrink-0" strokeWidth={active ? 2.1 : 1.6} />
      {/* the name unrolls from the icon (a grid column from 0 to 1fr), and stays readable to a screen reader while it is closed.
          On a tablet there is only room for the icons. */}
      <span
        className={cn(
          "grid transition-[grid-template-columns] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none",
          active ? "grid-cols-[0fr] lg:grid-cols-[1fr]" : "grid-cols-[0fr]",
        )}
      >
        <span className="min-w-0 overflow-hidden">
          <span className="pl-2">{label}</span>
        </span>
      </span>
      {/* the name of a closed one, under the bar, while the mouse or the keyboard is on it */}
      <span
        aria-hidden="true"
        className={cn(
          "metal text-foreground pointer-events-none absolute top-full left-1/2 mt-3 -translate-x-1/2 -translate-y-1 rounded-full border px-3 py-1.5 text-xs opacity-0 transition duration-200 group-hover/nav:translate-y-0 group-hover/nav:opacity-100 group-focus-visible/nav:translate-y-0 group-focus-visible/nav:opacity-100",
          active && "lg:hidden",
        )}
      >
        {label}
      </span>
    </Link>
  );
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  const all = [ITEMS.dashboard, ITEMS.compare, ITEMS.calculator, ITEMS.watchlist, ITEMS.history, ITEMS.journal, ITEMS.settings, ITEMS.billing];
  return (
    <div className="min-h-dvh">
      <header className="bg-background sticky top-0 z-40 px-3 pt-3 pb-2 sm:px-4">
        <div className="mx-auto flex max-w-[1280px] items-center gap-2.5">
          <Link href="/app" aria-label="flagbid" className="bg-card flex h-12 shrink-0 items-center rounded-full border px-5">
            <LogoArt className="text-xl" />
          </Link>

          <nav className="dark metal hidden h-12 items-center gap-0.5 rounded-full border p-1 md:flex" aria-label={t("nav.main")}>
            {all.map((item) => (
              <NavPill key={item.href} item={item} active={isActive(pathname, item.href, item.exact)} label={t(`nav.${item.key}`)} />
            ))}
            {user.role === "ADMIN" && (
              <NavPill item={{ href: "/admin", key: "dashboard", icon: ShieldIcon }} active={pathname.startsWith("/admin")} label={t("nav.admin")} />
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/app/billing"
              className="bg-card flex h-12 items-center gap-2.5 rounded-full border px-4 text-sm"
              title={t("billing.creditsLeft")}
              aria-label={`${t("billing.creditsLeft")}: ${user.creditsRemaining}`}
            >
              <span aria-hidden="true" className="bg-brand size-2 rounded-full" />
              <span className="num font-medium">{user.creditsRemaining}</span>
              <span className="text-muted-foreground hidden xl:inline">{t(`pricing.plans.${planId(user.plan)}.name`)}</span>
            </Link>
            <Button asChild className="hidden h-12 w-12 p-0 md:inline-flex xl:w-auto xl:px-5" aria-label={t("nav.newAnalysis")}>
              <Link
                href="/app"
                onClick={(e) => {
                  // Already on the dashboard: the link would go nowhere, so empty the analyze box and put the cursor in it.
                  if (pathname === "/app") {
                    e.preventDefault();
                    requestNewAnalysis();
                  }
                }}
              >
                <PlusIcon />
                <span className="hidden xl:inline">{t("nav.newAnalysis")}</span>
              </Link>
            </Button>
            <div className="bg-card hidden h-12 items-center gap-1 rounded-full border px-2 xl:flex">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
            <div className="bg-card hidden h-12 items-center gap-1 rounded-full border px-1.5 xl:flex">
              <span
                className="bg-foreground text-background grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold"
                title={user.name ?? user.email}
              >
                {initials(user.name, user.email)}
              </span>
              {user.isDemo && (
                <Badge variant="info" className="hidden xl:inline-flex">
                  {t("common.demo")}
                </Badge>
              )}
              <form action="/api/auth/logout" method="post">
                <button
                  type="submit"
                  aria-label={t("common.signOut")}
                  title={t("common.signOut")}
                  className="text-muted-foreground hover:bg-foreground/10 hover:text-foreground inline-flex size-9 cursor-pointer items-center justify-center rounded-full"
                >
                  <LogOutIcon className="size-4" />
                </button>
              </form>
            </div>
            {/* below 1280px the account, language and theme fold into one menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={user.name ?? user.email}
                  className="bg-card grid size-12 cursor-pointer place-items-center rounded-full border xl:hidden"
                >
                  <span className="bg-foreground text-background grid size-9 place-items-center rounded-full text-xs font-semibold">
                    {initials(user.name, user.email)}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-3xl p-3">
                <div className="px-2 pt-1 pb-3">
                  <div className="truncate text-sm font-medium">{user.name ?? user.email}</div>
                  {user.isDemo ? (
                    <Badge variant="info" className="mt-1">
                      {t("common.demo")}
                    </Badge>
                  ) : (
                    <div className="text-muted-foreground truncate text-xs">{user.email}</div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 border-y py-3">
                  <LanguageSwitcher />
                  <ThemeToggle />
                </div>
                <form action="/api/auth/logout" method="post" className="pt-2">
                  <button type="submit" className="hover:bg-foreground/[0.06] flex w-full cursor-pointer items-center gap-2.5 rounded-full px-3 py-2.5 text-sm">
                    <LogOutIcon className="size-4" />
                    {t("common.signOut")}
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="min-w-0 pb-28 md:pb-10">{children}</main>

      {/* phone: the same black pill at the bottom, with language and theme in the top bar's place */}
      <nav className="dark metal pb-safe fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 gap-1 rounded-full border p-1.5 md:hidden" aria-label={t("nav.main")}>
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-medium transition-colors",
                active ? "nav-key text-brand-foreground" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" strokeWidth={active ? 2.1 : 1.6} />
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
