import { ArrowRightIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { preload } from "react-dom";

import { HeroStats } from "@/components/marketing/hero-stats";
import { Showcase, type ShowcaseData } from "@/components/marketing/showcase";
import { WaitlistForm } from "@/components/marketing/waitlist-form";
import { Button } from "@/components/ui/button";
import type { Translator } from "@/lib/i18n/translate";
import { rulerLayout, tickLabel } from "@/lib/marketing/ruler";
import { cn, formatUsd } from "@/lib/utils";

const FONT_LATIN = "/fonts/bricolage-grotesque-latin-800-normal.woff2";
const FONT_LATIN_EXT = "/fonts/bricolage-grotesque-latin-ext-800-normal.woff2";

/** The headline with `pill` (a phrase inside it) set in an orange rotated key; the text read aloud and indexed is still the whole title. */
function Headline({ title, pill }: { title: string; pill: string }) {
  const at = pill ? title.indexOf(pill) : -1;
  if (at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="mx-[0.04em] inline-block -rotate-[1.4deg] rounded-[0.26em] bg-gradient-to-b from-[#ff8448] to-[#ff5f22] px-[0.22em] pb-[0.05em] text-[#111]">
        {pill}
      </span>
      {title.slice(at + pill.length)}
    </>
  );
}

/**
 * The price ruler the car stands on: the same groove as the bid scale of a report. Filled up to the max bid, hatched from there to the
 * break-even bid, with a white key standing at the max bid. Both amounts come from the demo lot's real calculation. Everything is placed
 * by percentage of the width, so it scales with the page; the picture is described once, in the label.
 */
function PriceRuler({ t, maxBid, breakEven }: { t: Translator; maxBid: number | null; breakEven: number | null }) {
  const r = rulerLayout(maxBid, breakEven);
  return (
    <div role="img" aria-label={t("landing.rulerAlt", { max: formatUsd(maxBid), breakEven: formatUsd(breakEven) })} className="absolute inset-0">
      <div className="screen-in absolute inset-x-0 bottom-8 h-3 overflow-hidden rounded-full">
        {r.maxBidPct !== null && (
          <div className="grow-x absolute inset-y-0 left-0 bg-gradient-to-r from-[#b93205] to-[#ff7434]" style={{ width: `${r.maxBidPct}%` }} />
        )}
        {r.maxBidPct !== null && r.breakEvenPct !== null && (
          <div
            className="grow-x absolute inset-y-0 border-r-2 border-[#ff6a2b] bg-[repeating-linear-gradient(115deg,rgb(255_106_43/0.45)_0_2px,transparent_2px_7px)]"
            style={{ left: `${r.maxBidPct}%`, width: `${r.breakEvenPct - r.maxBidPct}%`, ["--i" as string]: 6 }}
          />
        )}
      </div>
      {r.ticks.map((v, i) => (
        <span
          key={v}
          className={cn(
            "num absolute bottom-1.5 text-[0.7rem] text-white/65",
            i === 0 ? "" : i === r.ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
            i % 2 === 1 && "hidden sm:inline",
          )}
          style={{ left: `${(v / r.scale) * 100}%` }}
        >
          {tickLabel(v)}
        </span>
      ))}
      {r.maxBidPct !== null && maxBid !== null && (
        <>
          <span className="absolute top-3 bottom-[1.65rem] w-1.5 -translate-x-1/2 rounded-full bg-white lg:top-6" style={{ left: `${r.maxBidPct}%` }} />
          <div className="absolute top-2 text-right whitespace-nowrap lg:top-5" style={{ right: `calc(${100 - r.maxBidPct}% + 0.9rem)` }}>
            <div className="text-xs text-white/75">{t("report.maxBid")}</div>
            <div className="display mt-1 text-3xl text-white">{formatUsd(maxBid)}</div>
          </div>
        </>
      )}
      {r.breakEvenPct !== null && breakEven !== null && (
        <div className="absolute bottom-14 text-right whitespace-nowrap" style={{ right: `${100 - r.breakEvenPct}%` }}>
          <div className="text-xs text-white/75">{t("report.breakEven")}</div>
          <div className="num text-sm font-medium text-white">{formatUsd(breakEven)}</div>
        </div>
      )}
    </div>
  );
}

/**
 * The top of the home page: an indigo field (the same in light and dark mode) with the promise in big type, the analysis showcase,
 * and a price ruler along the bottom with a flag planted at the demo lot's max bid and the car stopping there.
 * The header floats over it (see HeaderShell), so the section reaches up under the 4rem bar.
 */
export function LandingHero({
  t,
  showcase,
  maxBid,
  breakEven,
  waitlist = false,
}: {
  t: Translator;
  showcase: ShowcaseData;
  maxBid: number | null;
  breakEven: number | null;
  /** Not open yet: the buttons give way to the waitlist form. */
  waitlist?: boolean;
}) {
  preload(FONT_LATIN, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  if (t.locale === "lt") preload(FONT_LATIN_EXT, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <section id="hero" className="relative isolate -mt-16 overflow-hidden text-white">
      <div aria-hidden="true" className="indigo-field absolute inset-0 -z-10" />
      <div aria-hidden="true" className="grain absolute inset-0 -z-10" />

      <div className="relative mx-auto max-w-6xl px-4 pt-20 sm:pt-[4.75rem]">
        <div className="mx-auto text-center">
          <p className="rise font-mono text-[0.7rem] tracking-[0.18em] text-white/80 uppercase">Copart · IAAI · Bid.cars</p>
          <h1
            className="hero-display rise mt-3 text-[2.6rem] leading-[0.96] text-balance sm:text-5xl md:text-6xl xl:text-[3.8rem]"
            style={{ ["--i" as string]: 1 }}
          >
            <Headline title={t("landing.heroTitle")} pill={t("landing.heroPill")} />
          </h1>
          <p className="rise mx-auto mt-3 max-w-5xl text-base text-pretty text-white/90 sm:text-[1.05rem]" style={{ ["--i" as string]: 2 }}>
            {t("landing.heroBody")}
          </p>
          {waitlist ? (
            <div className="rise mt-5 space-y-3" style={{ ["--i" as string]: 3 }}>
              <p className="mx-auto max-w-xl text-sm font-medium text-pretty text-white">{t("waitlist.heroNote")}</p>
              <WaitlistForm />
              <Link href="#sample" className="inline-block text-sm text-white/85 underline underline-offset-4 hover:text-white">
                {t("landing.seeSample")}
              </Link>
            </div>
          ) : (
            <div className="rise mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-3" style={{ ["--i" as string]: 3 }}>
              <Button asChild size="lg" className="h-13">
                <Link href="/app">
                  {t("common.analyzeLot")} <ArrowRightIcon />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-13 rounded-full border-white/40 bg-white/5 px-7 text-base text-white hover:bg-white/15 hover:text-white"
              >
                <Link href="#sample">{t("landing.seeSample")}</Link>
              </Button>
              <p className="rise max-w-[16rem] px-2 text-center text-sm text-white/85 sm:text-left" style={{ ["--i" as string]: 4 }}>
                {t("landing.freeNote")}
              </p>
            </div>
          )}
        </div>

        <div className="relative mt-10 lg:mt-6">
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_26rem] lg:pb-28">
            <HeroStats t={t} className="order-2 lg:order-1 lg:max-w-[33rem]" />
            {/* On wide screens the showcase keeps the layout it is designed for (34rem) and is scaled down to the 26rem slot. */}
            <div className="relative order-1 lg:order-2 lg:aspect-[5/4] lg:w-[26rem] lg:justify-self-end">
              <Showcase data={showcase} className="rise lg:absolute lg:top-0 lg:left-0 lg:w-[34rem] lg:origin-top-left lg:scale-[0.7647]" />
            </div>
          </div>

          <div className="relative mt-8 h-44 lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:h-32">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[2.1rem] left-[1%] h-7 w-[44%] rounded-[50%] bg-black/70 blur-lg lg:h-9 lg:blur-xl"
            />
            <Image
              src="/cars/coupe-crashed.webp"
              alt=""
              width={900}
              height={284}
              sizes="(min-width: 1024px) 48vw, 50vw"
              className="rise pointer-events-none absolute bottom-[2.4rem] -left-[1%] w-[50%] drop-shadow-[0_12px_12px_rgba(0,0,0,0.6)] lg:drop-shadow-[0_22px_22px_rgba(0,0,0,0.65)]"
              style={{ ["--i" as string]: 4 }}
            />
            <PriceRuler t={t} maxBid={maxBid} breakEven={breakEven} />
          </div>
        </div>
      </div>
    </section>
  );
}
