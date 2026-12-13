"use client";

import { AlertTriangleIcon, CheckCircle2Icon, XOctagonIcon } from "lucide-react";

import type { VerdictValue } from "@/lib/calc/types";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const INK: Record<VerdictValue, string> = {
  GO: "text-go",
  BE_CAUTIOUS: "text-caution",
  WALK_AWAY: "text-stop",
};

const ICON = { GO: CheckCircle2Icon, BE_CAUTIOUS: AlertTriangleIcon, WALK_AWAY: XOctagonIcon } as const;
const COLOR = { GO: "var(--go)", BE_CAUTIOUS: "var(--caution)", WALK_AWAY: "var(--stop)" } as const;

/**
 * The verdict as a pill in the verdict's colour. Small, it is a tinted tag with a dot (lists, tables, cards); large, it carries an
 * icon and a soft glow, and is the answer the report is built around.
 */
export function VerdictBadge({ verdict, size = "sm", className }: { verdict: VerdictValue; size?: "sm" | "lg"; className?: string }) {
  const t = useT();
  const Icon = ICON[verdict];
  const color = COLOR[verdict];
  return (
    <span
      data-testid="verdict-badge"
      data-verdict={verdict}
      className={cn(
        "inline-flex items-center font-bold whitespace-nowrap uppercase backdrop-blur-sm",
        INK[verdict],
        size === "lg"
          ? "gap-2 rounded-full px-5 py-2.5 text-base tracking-[0.06em] sm:text-lg"
          : "gap-1.5 rounded-full px-2.5 py-1 text-[0.68rem] tracking-[0.07em]",
        className,
      )}
      style={{
        background: `color-mix(in oklab, ${color} ${size === "lg" ? 16 : 14}%, transparent)`,
        border: `1px solid color-mix(in oklab, ${color} 45%, transparent)`,
        boxShadow: size === "lg" ? `0 0 28px -4px color-mix(in oklab, ${color} 55%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.12)` : undefined,
      }}
    >
      {size === "lg" ? (
        <Icon aria-hidden="true" className="size-5" />
      ) : (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" style={{ boxShadow: "0 0 8px currentColor" }} />
      )}
      {t(`domain.verdict.${verdict}`)}
    </span>
  );
}
