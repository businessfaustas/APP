"use client";

import type { VerdictValue } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const INK: Record<VerdictValue, string> = {
  GO: "text-go",
  BE_CAUTIOUS: "text-caution",
  WALK_AWAY: "text-stop",
};

/**
 * The verdict. Small, it is a flat outlined tag with a square marker (lists, tables, cards). Large, it is a stamp, like the ones
 * auction yards press on a lot sheet: a double border, heavy capitals and a slight tilt. No icon, no pill, no glow.
 */
export function VerdictBadge({ verdict, size = "sm", className }: { verdict: VerdictValue; size?: "sm" | "lg"; className?: string }) {
  const t = useT();
  return (
    <span
      data-testid="verdict-badge"
      data-verdict={verdict}
      className={cn(
        "inline-flex items-center font-extrabold whitespace-nowrap uppercase",
        INK[verdict],
        size === "lg"
          ? "-rotate-[3deg] rounded-[4px] border-[3px] border-double border-current px-3 py-1.5 text-[1.05rem] tracking-[0.07em] sm:px-3.5 sm:text-xl"
          : "gap-1.5 rounded-[3px] border border-current/40 px-1.5 py-0.5 text-[0.7rem] tracking-[0.06em]",
        className,
      )}
    >
      {size === "sm" && <span aria-hidden="true" className="size-1.5 bg-current" />}
      {t(`domain.verdict.${verdict}`)}
    </span>
  );
}
