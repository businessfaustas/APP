"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { toast } from "sonner";

import { applyAssumptionPatch, type UserOverrides } from "@/lib/analysis/overrides";
import type { AnalysisView } from "@/lib/analysis/view";
import { assumptionsFromSettings, buildCalc, isFrameRuleLine, withExitStrategy, type Assumptions } from "@/lib/calc/build";
import { calculate } from "@/lib/calc/calculator";
import type { CalcInput, CalcSettings, CalculationResult } from "@/lib/calc/types";
import type { RepairLineItem } from "@/lib/domain/schemas";
import { useT } from "@/lib/i18n/client";

interface ReportState {
  view: AnalysisView;
  assumptions: Assumptions;
  defaults: Assumptions;
  lineItems: RepairLineItem[];
  calc: CalculationResult | null;
  /** The engine inputs behind `calc` (for charts that need the profit at other bids). */
  built: { input: CalcInput; settings: CalcSettings } | null;
  dirty: boolean;
  saving: boolean;
  marketMissing: boolean;
  setAssumption: <K extends keyof Assumptions>(key: K, value: Assumptions[K]) => void;
  updateLine: (id: string, patch: Partial<RepairLineItem>) => void;
  addLine: (line: RepairLineItem) => void;
  removeLine: (id: string) => void;
  /** The buyer says the AI's frame-damage suspicion is wrong (or takes that back): flag, verdict and the frame-pull line follow. */
  setFrameDismissed: (on: boolean) => void;
  reset: () => void;
  save: () => Promise<void>;
  saveDefaults: () => Promise<void>;
}

const Ctx = createContext<ReportState | null>(null);

export function useReport(): ReportState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useReport must be used inside <ReportProvider>");
  return v;
}

/** Keys that differ from the defaults (what gets saved as report overrides). */
function diffAssumptions(a: Assumptions, d: Assumptions): Partial<Assumptions> {
  const out: Partial<Assumptions> = {};
  for (const k of Object.keys(a) as (keyof Assumptions)[]) {
    if (a[k] !== d[k]) (out as Record<string, unknown>)[k] = a[k];
  }
  return out;
}

const SETTINGS_KEYS = [
  "buyerType",
  "laborRate",
  "paintMaterialsPerHour",
  "partsSourcePreference",
  "partsDiscountBps",
  "rebuiltFactorBps",
  "targetProfitBps",
  "targetProfitMin",
  "transportCentsPerMile",
  "transportMin",
  "titleRegInspection",
  "storageDays",
  "storagePerDay",
  "holdingCostPerDay",
  "holdingDaysExpected",
  "sellingCostBps",
  "sellingCostFixed",
  "salesTaxBps",
  "brokerFee",
  "contingencyOverrideBps",
  "exitStrategy",
  "vatRecoverable",
] as const;

export function ReportProvider({ view, children }: { view: AnalysisView; children: React.ReactNode }) {
  const t = useT();
  const [defaults, setDefaults] = useState(() => assumptionsFromSettings(view.settings));
  const [saved, setSaved] = useState<UserOverrides>(view.overrides);
  const originalLines = useMemo(() => view.repair?.lineItems ?? [], [view.repair]);
  const [assumptions, setAssumptions] = useState(() => applyAssumptionPatch(defaults, view.overrides.assumptions));
  const [lineItems, setLineItems] = useState<RepairLineItem[]>(() => view.overrides.lineItems ?? originalLines);
  const [saving, setSaving] = useState(false);

  const marketMissing = view.market?.provider === "NONE" && assumptions.mvCleanOverride === null;

  const built = useMemo(() => {
    if (!view.base) return null;
    return buildCalc({ ...view.base, lineItems }, assumptions);
  }, [view.base, lineItems, assumptions]);
  const calc = useMemo(() => (built ? calculate(built.input, built.settings) : null), [built]);

  const savedAssumptions = useMemo(() => applyAssumptionPatch(defaults, saved.assumptions), [defaults, saved.assumptions]);
  const savedLines = saved.lineItems ?? originalLines;
  const dirty = JSON.stringify(assumptions) !== JSON.stringify(savedAssumptions) || JSON.stringify(lineItems) !== JSON.stringify(savedLines);

  const setAssumption = useCallback(<K extends keyof Assumptions>(key: K, value: Assumptions[K]) => {
    // switching the resale strategy also moves a rebuilt-title share that is still the other strategy's starting point
    setAssumptions((a) => (key === "exitStrategy" ? withExitStrategy(a, value as Assumptions["exitStrategy"]) : { ...a, [key]: value }));
  }, []);

  const updateLine = useCallback((id: string, patch: Partial<RepairLineItem>) => {
    setLineItems((items) => items.map((l) => (l.id === id ? { ...l, ...patch, userEdited: true } : l)));
  }, []);
  const addLine = useCallback((line: RepairLineItem) => setLineItems((items) => [...items, line]), []);
  const removeLine = useCallback((id: string) => setLineItems((items) => items.filter((l) => l.id !== id)), []);

  const setFrameDismissed = useCallback((on: boolean) => {
    setAssumptions((a) => ({ ...a, frameDismissed: on }));
    setLineItems((items) => items.map((l) => (isFrameRuleLine(l) ? { ...l, included: !on } : l)));
  }, []);

  const reset = useCallback(() => {
    setAssumptions(defaults);
    setLineItems(originalLines);
  }, [defaults, originalLines]);

  const save = useCallback(async () => {
    setSaving(true);
    const body: UserOverrides = {
      assumptions: diffAssumptions(assumptions, defaults),
      lineItems: JSON.stringify(lineItems) === JSON.stringify(originalLines) ? null : lineItems,
    };
    try {
      const res = await fetch(`/api/analyses/${view.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userOverrides: body }),
      });
      if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? t("report.saveFailed"));
      setSaved(body);
      toast.success(t("report.savedToReport"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("report.saveFailed"));
    } finally {
      setSaving(false);
    }
  }, [assumptions, defaults, lineItems, originalLines, view.id, t]);

  const saveDefaults = useCallback(async () => {
    setSaving(true);
    const patch: Record<string, unknown> = {};
    // a car kept for oneself (or a margin typed for this report) must not overwrite the buyer's resale profit target
    const keys =
      view.settings.buyPurpose === "PERSONAL" || view.settings.buyPurpose === "CUSTOM"
        ? SETTINGS_KEYS.filter((k) => k !== "targetProfitBps" && k !== "targetProfitMin")
        : SETTINGS_KEYS;
    for (const k of keys) patch[k] = assumptions[k];
    try {
      const res = await fetch("/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
      if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? t("report.saveFailed"));
      const nextDefaults: Assumptions = { ...defaults };
      for (const k of keys) (nextDefaults as unknown as Record<string, unknown>)[k] = assumptions[k];
      setDefaults(nextDefaults);
      toast.success(t("report.savedDefaults"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("report.saveFailed"));
    } finally {
      setSaving(false);
    }
  }, [assumptions, defaults, view.settings.buyPurpose, t]);

  const value: ReportState = {
    view,
    assumptions,
    defaults,
    lineItems,
    calc,
    built,
    dirty,
    saving,
    marketMissing,
    setAssumption,
    updateLine,
    addLine,
    removeLine,
    setFrameDismissed,
    reset,
    save,
    saveDefaults,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
