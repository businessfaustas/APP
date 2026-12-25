"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import {
  BookOpenIcon,
  CalculatorIcon,
  CarFrontIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  RouteIcon,
  ScanSearchIcon,
  SlidersHorizontalIcon,
  TrendingUpIcon,
  WrenchIcon,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AnalysisView } from "@/lib/analysis/view";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { formatUsd } from "@/lib/utils";

import { AnalysisProgress, NeedsInputForm } from "./analysis-progress";
import { CostsTab } from "./costs-tab";
import { DamageTab } from "./damage-tab";
import { DealCard } from "./deal-card";
import { MarketTab } from "./market-tab";
import { OverviewTab } from "./overview-tab";
import { RepairTab } from "./repair-tab";
import { ReportHeader } from "./report-header";
import { ReportProvider, useReport } from "./report-context";
import { VerdictBadge } from "./verdict-badge";
import { LogisticsTab, VehicleTab } from "./vehicle-tab";
import { TermsList, TermsProvider, useTerms } from "./terms";
import { WhatIfActions, WhatIfControls, WhatIfHeading } from "./what-if-panel";
import { cn } from "@/lib/utils";

export function Disclaimer() {
  const t = useT();
  return (
    <p className="text-muted-foreground text-xs" data-testid="disclaimer">
      {t("report.disclaimer")}{" "}
      <Link href="/methodology" className="underline underline-offset-2">
        {t("report.methodLink")}
      </Link>
    </p>
  );
}

function MobileBar() {
  const { calc, marketMissing } = useReport();
  const t = useT();
  const terms = useTerms();
  if (!calc || marketMissing) return null;
  return (
    <div className="bg-background/95 fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-20 border-t px-4 py-2 backdrop-blur md:bottom-0 lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <VerdictBadge verdict={calc.verdict} />
        <div className="text-sm">
          {t("report.max")} <span className="num font-semibold">{calc.maxBid !== null ? formatUsd(calc.maxBid) : "—"}</span>
        </div>
        <Button size="icon" variant="outline" className="size-8" aria-label={t("ov.termsButton")} onClick={() => terms?.setDrawerOpen(true)}>
          <BookOpenIcon />
        </Button>
        <Drawer>
          <DrawerTrigger asChild>
            <Button size="sm" variant="outline">
              <SlidersHorizontalIcon /> {t("report.whatIf")}
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>{t("report.whatIf")}</DrawerTitle>
              <DrawerDescription>
                {t("report.maxBid")}: <span className="text-foreground font-semibold">{calc.maxBid !== null ? formatUsd(calc.maxBid) : "—"}</span> ·{" "}
                <VerdictBadge verdict={calc.verdict} />
              </DrawerDescription>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-6">
              <WhatIfControls compact />
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}

/** The side column: the What-if sliders, or the list of terms. */
function SideRail() {
  const { view } = useReport();
  const t = useT();
  const terms = useTerms();
  const tab = terms?.tab ?? "whatif";
  const tabButton = (id: "whatif" | "terms", children: React.ReactNode) => (
    <button
      key={id}
      type="button"
      role="tab"
      id={`rail-tab-${id}`}
      aria-selected={tab === id}
      aria-controls={`rail-panel-${id}`}
      onClick={() => terms?.setTab(id)}
      className={cn(
        "flex-1 rounded-full px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        tab === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
  return (
    <Card className="sticky top-6 max-h-[calc(100dvh-3rem)] gap-0 overflow-hidden py-0">
      <div role="tablist" className="bg-surface-2 m-2.5 flex gap-1 rounded-full p-1">
        {tabButton("whatif", t("ov.railWhatIf"))}
        {tabButton("terms", t("ov.railTerms"))}
      </div>
      {tab === "whatif" ? (
        <div role="tabpanel" id="rail-panel-whatif" aria-labelledby="rail-tab-whatif" className="flex min-h-0 flex-1 flex-col">
          <div className="border-y px-5 py-4">
            <WhatIfHeading />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <WhatIfControls actions={false} />
          </div>
          {!view.readOnly && (
            <div className="bg-card border-t px-5 py-4">
              <WhatIfActions />
            </div>
          )}
        </div>
      ) : (
        <div role="tabpanel" id="rail-panel-terms" aria-labelledby="rail-tab-terms" className="min-h-0 flex-1 overflow-y-auto border-t px-5 py-4">
          <TermsList />
        </div>
      )}
    </Card>
  );
}

/** The phone's list of terms. */
function TermsDrawer() {
  const t = useT();
  const terms = useTerms();
  if (!terms) return null;
  return (
    <Drawer open={terms.drawerOpen} onOpenChange={terms.setDrawerOpen}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{t("terms.title")}</DrawerTitle>
          <DrawerDescription>{t("terms.usedHere")}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-6">
          <TermsList />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** The report's sections. A filled bar with an icon on each, the current one in orange: it has to be obvious that these are tabs. */
const REPORT_TABS = [
  { value: "overview", label: "report.tabOverview", Icon: LayoutDashboardIcon },
  { value: "damage", label: "report.tabDamage", Icon: ScanSearchIcon },
  { value: "repair", label: "report.tabRepair", Icon: WrenchIcon },
  { value: "market", label: "report.tabMarket", Icon: TrendingUpIcon },
  { value: "costs", label: "report.tabCosts", Icon: CalculatorIcon },
  { value: "vehicle", label: "report.tabVehicle", Icon: CarFrontIcon },
  { value: "logistics", label: "report.tabLogistics", Icon: RouteIcon },
] as const;

const TAB_LIST =
  "bg-surface-2 border-foreground/20 h-auto w-full gap-1.5 rounded-[1.4rem] border-2 p-1.5 shadow-[0_6px_24px_-12px_rgb(0_0_0/0.6)] snap-x pr-8 sm:pr-1.5";
const TAB =
  "text-foreground/80 hover:bg-foreground/10 hover:text-foreground data-[state=active]:bg-brand data-[state=active]:text-[#111] data-[state=active]:[--ic-dot:#fff] data-[state=active]:[--ic-ground:var(--brand)] data-[state=active]:shadow-sm h-11 snap-start gap-1.5 rounded-2xl px-3.5 text-[0.92rem] font-semibold [&_svg]:size-[1.1rem] [&_svg]:opacity-100";

function CompletedReport() {
  const [tab, setTab] = useState("overview");
  const t = useT();
  return (
    <TermsProvider>
      <CompletedReportBody tab={tab} setTab={setTab} t={t} />
    </TermsProvider>
  );
}

function CompletedReportBody({ tab, setTab, t }: { tab: string; setTab: (tab: string) => void; t: ReturnType<typeof useT> }) {
  return (
    <div className="space-y-6 pb-16 lg:pb-0">
      <ReportHeader />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <DealCard />
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className={TAB_LIST} aria-label={t("report.tabsAria")}>
              {REPORT_TABS.map(({ value, label, Icon }) => (
                <TabsTrigger key={value} value={value} className={TAB}>
                  <Icon aria-hidden="true" />
                  {t(label)}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview">
              <OverviewTab onOpenTab={setTab} />
            </TabsContent>
            <TabsContent value="damage">
              <DamageTab />
            </TabsContent>
            <TabsContent value="repair">
              <RepairTab />
            </TabsContent>
            <TabsContent value="market">
              <MarketTab />
            </TabsContent>
            <TabsContent value="costs">
              <CostsTab />
            </TabsContent>
            <TabsContent value="vehicle">
              <VehicleTab />
            </TabsContent>
            <TabsContent value="logistics">
              <LogisticsTab />
            </TabsContent>
          </Tabs>
          <Disclaimer />
        </div>
        <aside className="hidden lg:block">
          <SideRail />
        </aside>
      </div>
      <MobileBar />
      <TermsDrawer />
    </div>
  );
}

function isActive(v: AnalysisView): boolean {
  return (v.status === "QUEUED" || v.status === "RUNNING") && !v.needsInput;
}

/** Polls while the analysis runs, then renders the full interactive report. */
export function ReportView({ initial }: { initial: AnalysisView }) {
  const [resumed, setResumed] = useState(0);
  const t = useT();
  const { data } = useQuery({
    queryKey: ["analysis", initial.id, resumed],
    queryFn: async () => {
      const res = await fetch(`/api/analyses/${initial.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error(t("report.loadFailed"));
      return (await res.json()) as AnalysisView;
    },
    initialData: resumed === 0 ? initial : undefined,
    refetchInterval: (q) => (q.state.data && !isActive(q.state.data) ? false : 1500),
  });
  const view = data ?? initial;

  if (view.status === "FAILED") {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <ClipboardListIcon className="text-stop size-5" /> {t("report.failedTitle")}
          </div>
          <p className="text-muted-foreground text-sm">
            {view.error ? trText(t, view.error) : t("report.unknownError")} {t("report.refunded")}
          </p>
          <Button asChild>
            <Link href="/app">{t("report.tryAgain")}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (view.needsInput) return <NeedsInputForm view={view} onResumed={() => setResumed((n) => n + 1)} />;
  if (view.status !== "COMPLETED") return <AnalysisProgress view={view} />;
  return (
    <ReportProvider key={view.id} view={view}>
      <CompletedReport />
    </ReportProvider>
  );
}

/** Read-only report (shared links). */
export function SharedReport({ view }: { view: AnalysisView }) {
  return (
    <ReportProvider view={view}>
      <CompletedReport />
    </ReportProvider>
  );
}
