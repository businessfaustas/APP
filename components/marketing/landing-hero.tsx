import { ArrowRightIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { preload } from "react-dom";

import { Showcase, type ShowcaseData } from "@/components/marketing/showcase";
import { Button } from "@/components/ui/button";
import type { Translator } from "@/lib/i18n/translate";
import { rulerLayout, tickLabel } from "@/lib/marketing/ruler";
import { cn, formatUsd } from "@/lib/utils";

const STATS = [1, 2, 3, 4] as const;
const FONT_LATIN = "/fonts/bricolage-grotesque-latin-800-normal.woff2";
const FONT_LATIN_EXT = "/fonts/bricolage-grotesque-latin-ext-800-normal.woff2";

/** The headline with `pill` (a phrase inside it) set in a black rotated pill; the text read aloud and indexed is still the whole title. */
function Headline({ title, pill }: { title: string; pill: string }) {
  const at = pill ? title.indexOf(pill) : -1;
  if (at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="mx-[0.04em] inline-block -rotate-[1.4deg] rounded-[0.26em] bg-[#07080d] px-[0.22em] pb-[0.05em] text-white shadow-[0_18px_40px_-14px_rgba(0,0,0,0.6)]">
        {pill}
      </span>
      {title.slice(at + pill.length)}
    </>
  );
}

/**
 * The price ruler: $0 to just past the break-even bid, the stretch up to the max bid in solid white (safe) and the stretch from
 * there to break-even hatched (risk). A flag is planted at the max bid. Both amounts come from the demo lot's real calculation.
 * Everything is placed by percentage of the width, so it scales with the page; the picture is described once, in the label.
 */
function PriceRuler({ t, maxBid, breakEven }: { t: Translator; maxBid: number | null; breakEven: number | null }) {
  const r = rulerLayout(maxBid, breakEven);
  const mid = r.maxBidPct !== null && r.breakEvenPct !== null ? (r.maxBidPct + r.breakEvenPct) / 2 : null;
  return (
    <div role="img" aria-label={t("landing.rulerAlt", { max: formatUsd(maxBid), breakEven: formatUsd(breakEven) })} className="absolute inset-0">
      <div className="absolute inset-x-0 bottom-9 h-0.5 bg-white/45" />
      {r.maxBidPct !== null && (
        <div className="grow-x absolute bottom-[calc(2.25rem-2px)] left-0 h-1.5 rounded-full bg-white" style={{ width: `${r.maxBidPct}%` }} />
      )}
      {r.maxBidPct !== null && r.breakEvenPct !== null && (
        <div
          className="grow-x absolute bottom-[calc(2.25rem-2px)] h-1.5 bg-[repeating-linear-gradient(135deg,#ffffffa6_0_3px,transparent_3px_8px)]"
          style={{ left: `${r.maxBidPct}%`, width: `${r.breakEvenPct - r.maxBidPct}%`, ["--i" as string]: 3 }}
        />
      )}
      {r.ticks.map((v, i) => {
        const left = `${(v / r.scale) * 100}%`;
        const last = i === r.ticks.length - 1;
        return (
          <div key={v}>
            <span className="absolute bottom-[calc(2.25rem-4px)] h-2.5 w-px bg-white/70" style={{ left }} />
            <span
              className={cn("absolute bottom-2 font-mono text-[0.65rem] text-white/80", i === 0 ? "" : last ? "-translate-x-full" : "-translate-x-1/2")}
              style={{ left }}
            >
              {tickLabel(v)}
            </span>
          </div>
        );
      })}
      {r.maxBidPct !== null && maxBid !== null && (
        <div className="absolute bottom-9 h-[4.5rem]" style={{ left: `${r.maxBidPct}%` }}>
          <span className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-white" />
          <div className="absolute top-0 left-0 w-max bg-[#07080d] py-1.5 pr-7 pl-3 [clip-path:polygon(0_0,100%_0,calc(100%-14px)_50%,100%_100%,0_100%)]">
            <div className="font-mono text-[0.58rem] tracking-[0.14em] text-[#90a1ff] uppercase">{t("report.maxBid")}</div>
            <div className="hero-display mt-1 text-xl leading-none text-white sm:text-2xl">{formatUsd(maxBid)}</div>
          </div>
        </div>
      )}
      {mid !== null && (
        // On a phone the label starts at the flag and the arrows are dropped, so a longer word (Lithuanian "RIZIKOS ZONA") stays in the hatched stretch.
        <span
          className="absolute bottom-[3rem] left-[calc(var(--start)+0.6rem)] font-mono text-[0.62rem] tracking-[0.1em] whitespace-nowrap text-white/90 uppercase sm:left-[var(--mid)] sm:-translate-x-1/2 sm:tracking-[0.14em]"
          style={{ ["--start" as string]: `${r.maxBidPct}%`, ["--mid" as string]: `${mid}%` }}
        >
          {t("landing.rulerRisk")}
          <span className="hidden sm:inline"> ▸ ▸ ▸</span>
        </span>
      )}
      {r.breakEvenPct !== null && breakEven !== null && (
        <>
          <span className="absolute bottom-9 h-[6.2rem] w-0 border-l-2 border-dashed border-white/80 lg:h-[2.1rem]" style={{ left: `${r.breakEvenPct}%` }} />
          <span className="absolute bottom-[calc(2.25rem-5px)] size-2.5 -translate-x-1/2 rounded-full bg-white" style={{ left: `${r.breakEvenPct}%` }} />
          <span
            className="absolute bottom-[8.6rem] font-mono text-[0.62rem] tracking-[0.14em] whitespace-nowrap text-white uppercase lg:bottom-[4.1rem]"
            style={{ right: `calc(${100 - r.breakEvenPct}% - 1.25rem)` }}
          >
            {t("report.breakEven")} · {formatUsd(breakEven)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The top of the home page: an indigo field (the same in light and dark mode) with the promise in big type, the analysis showcase,
 * and a price ruler along the bottom with a flag planted at the demo lot's max bid and the car stopping there.
 * The header floats over it (see HeaderShell), so the section reaches up under the 4rem bar.
 */
export function LandingHero({ t, showcase, maxBid, breakEven }: { t: Translator; showcase: ShowcaseData; maxBid: number | null; breakEven: number | null }) {
  preload(FONT_LATIN, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  if (t.locale === "lt") preload(FONT_LATIN_EXT, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <section id="hero" className="relative isolate -mt-16 overflow-hidden text-white">
      <div aria-hidden="true" className="indigo-field absolute inset-0 -z-10" />
      <div aria-hidden="true" className="absolute -top-[26rem] -left-[18rem] -z-10 size-[56rem] rounded-full border border-white/15" />
      <div aria-hidden="true" className="absolute -top-[17rem] -left-[10rem] -z-10 size-[39rem] rounded-full border border-white/15" />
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
          <div className="rise mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-3" style={{ ["--i" as string]: 3 }}>
            <Button
              asChild
              size="lg"
              className="h-13 rounded-full bg-[#07080d] px-7 text-base text-white shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] hover:bg-black"
            >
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
        </div>

        <div className="relative mt-10 lg:mt-6">
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_26rem] lg:pb-28">
            <dl className="rise order-2 grid grid-cols-2 gap-x-6 gap-y-4 lg:order-1 lg:grid-cols-1 lg:gap-y-3 lg:pt-2" style={{ ["--i" as string]: 5 }}>
              {STATS.map((n) => (
                <div key={n} className="flex flex-col gap-0.5 lg:flex-row lg:items-baseline lg:gap-4">
                  <dd className="hero-display text-3xl lg:w-28 lg:text-[1.7rem]">{t(`landing.stat${n}Value`)}</dd>
                  <dt className="text-sm text-white/85">{t(`landing.stat${n}Label`)}</dt>
                </div>
              ))}
            </dl>
            {/* On wide screens the showcase keeps the layout it is designed for (34rem) and is scaled down to the 26rem slot. */}
            <div className="relative order-1 lg:order-2 lg:aspect-[5/4] lg:w-[26rem] lg:justify-self-end">
              <Showcase data={showcase} className="rise lg:absolute lg:top-0 lg:left-0 lg:w-[34rem] lg:origin-top-left lg:scale-[0.7647]" />
            </div>
          </div>

          <div className="relative mt-8 h-44 lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:h-32">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[2.1rem] left-[1%] h-7 w-[44%] rounded-[50%] bg-[#0a0a46]/60 blur-lg lg:h-9 lg:blur-xl"
            />
            <Image
              src="/cars/coupe-crashed.webp"
              alt=""
              width={900}
              height={284}
              sizes="(min-width: 1024px) 48vw, 50vw"
              className="rise pointer-events-none absolute bottom-[2.4rem] -left-[1%] w-[50%] drop-shadow-[0_12px_12px_rgba(10,10,60,0.5)] lg:drop-shadow-[0_22px_22px_rgba(10,10,60,0.55)]"
              style={{ ["--i" as string]: 4 }}
            />
            <PriceRuler t={t} maxBid={maxBid} breakEven={breakEven} />
          </div>
        </div>
      </div>
    </section>
  );
}
