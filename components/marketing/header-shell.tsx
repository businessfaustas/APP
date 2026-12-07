"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** The header is 4rem (h-16) tall; the home page hero slides up under it, and this is how far the hero must still reach down to count. */
const HEADER_PX = 64;

/**
 * The site header bar. On the home page it floats transparent over the indigo hero (its children switch to light text through
 * the `group-data-[hero=true]/hdr:` variants), gets a tinted blurred back as soon as the page scrolls, and turns into the normal
 * frosted bar once the hero has been scrolled past.
 * Everywhere else it is the normal bar. The first render of the home page is the floating one, so there is no flash.
 */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const onHome = usePathname() === "/";
  const [heroInView, setHeroInView] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
        "group/hdr sticky top-0 z-40 border-b transition-colors",
        // at the very top it floats clear over the hero; once the page moves it gets a tinted, blurred back so text scrolling under it stays out of the way
        overHero
          ? scrolled
            ? "border-white/10 bg-[#2d2e8e]/80 text-white backdrop-blur-xl"
            : "border-transparent bg-transparent text-white"
          : "bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60",
      )}
    >
      {children}
    </header>
  );
}
