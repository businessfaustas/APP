"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** The header is 4rem (h-16) tall; the home page hero slides up under it, and this is how far the hero must still reach down to count. */
const HEADER_PX = 64;

/**
 * The site header bar. On the home page it floats transparent over the indigo hero (its children switch to light text through
 * the `group-data-[hero=true]/hdr:` variants) and turns into the normal frosted bar once the hero has been scrolled past.
 * Everywhere else it is the normal bar. The first render of the home page is the floating one, so there is no flash.
 */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const onHome = usePathname() === "/";
  const [heroInView, setHeroInView] = useState(true);

  useEffect(() => {
    if (!onHome) return;
    const hero = document.getElementById("hero");
    if (!hero) return;
    const watcher = new IntersectionObserver(([entry]) => setHeroInView(entry?.isIntersecting ?? true), { rootMargin: `-${HEADER_PX}px 0px 0px 0px` });
    watcher.observe(hero);
    return () => watcher.disconnect();
  }, [onHome]);

  const overHero = onHome && heroInView;
  return (
    <header
      data-hero={overHero ? "true" : "false"}
      className={cn(
        "group/hdr sticky top-0 z-40 border-b backdrop-blur-xl transition-colors",
        overHero ? "border-transparent bg-transparent text-white backdrop-blur-none" : "bg-background/80 supports-[backdrop-filter]:bg-background/60",
      )}
    >
      {children}
    </header>
  );
}
