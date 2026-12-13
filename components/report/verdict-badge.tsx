"use client";

import type { VerdictValue } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const FILL = { GO: "bg-go-fill", BE_CAUTIOUS: "bg-caution-fill", WALK_AWAY: "bg-stop-fill" } as const;

/** The verdict as a solid pill in the verdict's colour with black text: green, amber or red. */
export function VerdictBadge({ verdict, size = "sm", className }: { verdict: VerdictValue; size?: "sm" | "lg"; className?: string }) {
  const t = useT();
  return (
    <span
      data-testid="verdict-badge"
      data-verdict={verdict}
      className={cn(
        "inline-flex items-center rounded-full font-semibold whitespace-nowrap text-[#111] uppercase",
        FILL[verdict],
        size === "lg" ? "px-5 py-2.5 text-base tracking-[0.04em]" : "px-2.5 py-1 text-[0.68rem] tracking-[0.05em]",
        className,
      )}
    >
      {t(`domain.verdict.${verdict}`)}
    </span>
  );
}
