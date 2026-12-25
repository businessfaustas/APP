"use client";

import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useMemo } from "react";

import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/icons";
import { selfCheck, type SelfCheckResult } from "@/lib/calc/selfCheck";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

import { useReport } from "./report-context";

/** The audit of the numbers on screen (it follows every What-if change), or null while there is nothing to audit. */
export function useNumbersCheck(): SelfCheckResult | null {
  const { built, calc } = useReport();
  return useMemo(() => (built && calc ? selfCheck(built.input, built.settings, calc) : null), [built, calc]);
}

/**
 * A second, independent calculation checks the first. Passing is one quiet line (open it to see each check); failing is a
 * warning above everything else, because a person will place a real bid on these figures.
 */
export function NumbersCheck({ result }: { result: SelfCheckResult | null }) {
  const t = useT();
  if (!result) return null;
  const list = (
    <ul className="space-y-1.5">
      {result.checks.map((c) => (
        <li key={c.key} className="flex items-start gap-2 text-sm leading-snug" data-testid={`numbers-check-${c.key}`} data-ok={c.ok}>
          {c.ok ? (
            <CheckIcon className="text-go mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <XIcon className="text-stop mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            <span className={cn(!c.ok && "font-medium")}>{t.dyn(`report.check.${c.key}`, undefined, c.key)}</span>
            {!c.ok && c.detail && <span className="text-muted-foreground block text-xs">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
  if (!result.ok) {
    return (
      <div role="alert" className="border-stop bg-stop-soft rounded-2xl border-2 p-4 sm:p-5" data-testid="numbers-check" data-ok="false">
        <div className="text-stop flex items-center gap-2 font-semibold">
          <ShieldAlertIcon className="size-5 shrink-0" aria-hidden="true" />
          {t("report.numbersFailTitle")}
        </div>
        <p className="mt-1.5 mb-3 text-sm leading-snug">{t("report.numbersFailBody")}</p>
        {list}
      </div>
    );
  }
  return (
    <details className="group text-sm" data-testid="numbers-check" data-ok="true">
      <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none items-center gap-2 px-1 [&::-webkit-details-marker]:hidden">
        <ShieldCheckIcon className="text-go size-4 shrink-0" aria-hidden="true" />
        <span>{t("report.numbersOk", { n: result.checks.length })}</span>
        <ChevronDownIcon className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-3 space-y-3 px-1">
        <p className="text-muted-foreground text-xs leading-snug">{t("report.numbersOkHint")}</p>
        {list}
      </div>
    </details>
  );
}
