import Link from "next/link";

import { LOGO_ASPECT, LOGO_DOT, LOGO_LETTERS, LOGO_VIEWBOX } from "@/components/brand-art";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The logo artwork. It is sized by its height (1.4 × the surrounding font size unless a
 * `h-*` class says otherwise). The letters are drawn in `--logo` (ink on light, paper on dark) and the dot of the i in
 * `--logo-dot` (orange), so it reads on both themes. On an orange tile pass `tone="onOrange"`: black letters, paper dot.
 * Anywhere else a class can still set either variable, e.g. `[--logo:#fff]` for white letters on a photo.
 */
export function LogoArt({ className, tone }: { className?: string; tone?: "onOrange" }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label={BRAND_NAME}
      className={cn("h-[1.4em] w-auto shrink-0 overflow-visible", tone === "onOrange" && "[--logo-dot:#f3f2ee] [--logo:#111111]", className)}
      style={{ aspectRatio: LOGO_ASPECT }}
    >
      <path d={LOGO_LETTERS} fillRule="evenodd" style={{ fill: "var(--logo, currentColor)" }} />
      <circle className="logo-dot" cx={LOGO_DOT.cx} cy={LOGO_DOT.cy} r={LOGO_DOT.r} style={{ fill: "var(--logo-dot, #ff5a1f)" }} />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center", className)}>
      <LogoArt />
    </Link>
  );
}
