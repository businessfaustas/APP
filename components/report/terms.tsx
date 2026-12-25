"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { SearchIcon } from "@/components/icons";
import { useT } from "@/lib/i18n/client";
import { cn, formatBps, formatUsd } from "@/lib/utils";

import { useReport } from "./report-context";

/** The words the report uses that not everyone knows. Each has a `terms.<key>` entry in the dictionaries. */
export const TERM_KEYS = [
  "roi",
  "clean",
  "salvage",
  "rebuilt",
  "max",
  "safe",
  "breakeven",
  "cases",
  "hidden",
  "reserve",
  "l2s",
  "adas",
  "fees",
  "headroom",
  "score",
] as const;
export type TermKey = (typeof TERM_KEYS)[number];

export type RailTab = "whatif" | "terms";

interface TermsState {
  tab: RailTab;
  setTab: (t: RailTab) => void;
  /** The phone's list of terms, a drawer. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** The term the reader just asked about (`n` changes on every request, so asking twice scrolls twice). */
  active: { key: TermKey; n: number } | null;
  openTerm: (key: TermKey) => void;
}

const Ctx = createContext<TermsState | null>(null);

/** Null outside a report (the landing page sample), where a term is just text. */
export function useTerms(): TermsState | null {
  return useContext(Ctx);
}

export function TermsProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<RailTab>("whatif");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [active, setActive] = useState<TermsState["active"]>(null);
  const openTerm = useCallback((key: TermKey) => {
    setActive((a) => ({ key, n: (a?.n ?? 0) + 1 }));
    // The side column only exists from the large breakpoint up; below it the list is a drawer.
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) setTab("terms");
    else setDrawerOpen(true);
  }, []);
  const value = useMemo(() => ({ tab, setTab, drawerOpen, setDrawerOpen, active, openTerm }), [tab, drawerOpen, active, openTerm]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** A word in the report that opens its explanation: dotted underline, one tap. */
export function Term({ k, children, className }: { k: TermKey; children: ReactNode; className?: string }) {
  const terms = useTerms();
  if (!terms) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      onClick={() => terms.openTerm(k)}
      className={cn(
        "cursor-help rounded-[2px] border-b border-dotted border-current font-[inherit] text-[length:inherit] leading-[inherit] tracking-[inherit] underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        className,
      )}
      data-term={k}
    >
      {children}
    </button>
  );
}

/** "In this report: …" for the terms that have a number in this lot. */
function useHere(): Partial<Record<TermKey, string>> {
  const { view, calc, assumptions } = useReport();
  const t = useT();
  return useMemo(() => {
    const out: Partial<Record<TermKey, string>> = {};
    if (!calc) return out;
    const e = calc.scenarios.expected;
    if (e.profitAtMaxBid !== null && e.totalCostAtMaxBid !== null && e.roiAtMaxBidBps !== null)
      out.roi = t("terms.roi.here", { profit: formatUsd(e.profitAtMaxBid), cost: formatUsd(e.totalCostAtMaxBid), roi: formatBps(e.roiAtMaxBidBps) });
    const clean = assumptions.mvCleanOverride ?? view.market?.mvClean.expected;
    if (clean) out.clean = t("terms.clean.here", { value: formatUsd(clean) });
    out.rebuilt = t("terms.rebuilt.here", { pct: formatBps(assumptions.rebuiltFactorBps, 0) });
    if (calc.maxBid !== null) out.max = t("terms.max.here", { value: formatUsd(calc.maxBid) });
    if (calc.comfortBid !== null) out.safe = t("terms.safe.here", { value: formatUsd(calc.comfortBid) });
    if (calc.breakEvenBid !== null) out.breakeven = t("terms.breakeven.here", { value: formatUsd(calc.breakEvenBid) });
    if (calc.feesAtMaxBid && calc.maxBid !== null) out.fees = t("terms.fees.here", { fees: formatUsd(calc.feesAtMaxBid.total), bid: formatUsd(calc.maxBid) });
    if (calc.headroomBps !== null) out.headroom = t("terms.headroom.here", { pct: formatBps(calc.headroomBps, 0) });
    return out;
  }, [view.market, calc, assumptions, t]);
}

/** The list: a search box and every term as a row that opens. Used in the side column and in the phone's drawer. */
export function TermsList({ className }: { className?: string }) {
  const t = useT();
  const terms = useTerms();
  const here = useHere();
  const active = terms?.active ?? null;
  const [q, setQ] = useState("");
  // The list mounts when a word was tapped in the report (the side column or the phone's drawer was closed): start with that row open.
  const [open, setOpen] = useState<Set<TermKey>>(() => new Set(active ? [active.key] : []));
  const refs = useRef(new Map<TermKey, HTMLDetailsElement>());

  const entries = useMemo(
    () =>
      TERM_KEYS.map((k) => ({
        k,
        title: t.dyn(`terms.${k}.title`),
        body: t.dyn(`terms.${k}.body`),
        alias: t.has(`terms.${k}.alias`) ? t.dyn(`terms.${k}.alias`) : null,
      })),
    [t],
  );
  const needle = q.trim().toLowerCase();
  const shown = needle ? entries.filter((e) => `${e.title} ${e.body} ${e.alias ?? ""}`.toLowerCase().includes(needle)) : entries;

  // Asked about a word in the report: clear the search, open that row and bring it into view.
  const [seen, setSeen] = useState(active);
  if (active !== seen) {
    setSeen(active);
    if (active) {
      setQ("");
      setOpen((s) => new Set(s).add(active.key));
    }
  }
  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(() => refs.current.get(active.key)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
    return () => window.clearTimeout(id);
  }, [active]);

  return (
    <div className={cn("space-y-3", className)} data-testid="terms-list">
      <label className="relative block">
        <span className="sr-only">{t("terms.searchLabel")}</span>
        <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("terms.search")}
          className="bg-surface-2 placeholder:text-muted-foreground focus-visible:ring-ring/60 h-10 w-full rounded-full border pr-4 pl-10 text-sm outline-none focus-visible:ring-2"
        />
      </label>
      {shown.length === 0 ? (
        <p className="text-muted-foreground py-4 text-sm">{t("terms.none")}</p>
      ) : (
        <div className="divide-y border-y">
          {shown.map((e) => {
            const isActive = active?.key === e.k;
            return (
              <details
                key={e.k}
                id={`term-${e.k}`}
                ref={(el) => {
                  if (el) refs.current.set(e.k, el);
                  else refs.current.delete(e.k);
                }}
                open={open.has(e.k)}
                onToggle={(ev) => {
                  const isOpen = (ev.currentTarget as HTMLDetailsElement).open;
                  setOpen((s) => {
                    const next = new Set(s);
                    if (isOpen) next.add(e.k);
                    else next.delete(e.k);
                    return next;
                  });
                }}
                className={cn("group py-3", isActive && "bg-primary/10 -mx-3 rounded-2xl px-3")}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  {e.title}
                  <span className="text-muted-foreground text-lg leading-none group-open:hidden" aria-hidden="true">
                    +
                  </span>
                  <span className="text-muted-foreground hidden text-lg leading-none group-open:inline" aria-hidden="true">
                    −
                  </span>
                </summary>
                <div className="text-muted-foreground mt-2 space-y-2 text-sm leading-relaxed">
                  <p>{e.body}</p>
                  {here[e.k] && (
                    <p className="text-foreground">
                      <span className="text-muted-foreground">{t("terms.inThisReport", { text: "" })}</span>
                      <span className="num font-medium">{here[e.k]}</span>
                    </p>
                  )}
                  {e.alias && <span className="text-foreground inline-block rounded-full border px-2.5 py-0.5 text-xs">{e.alias}</span>}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
