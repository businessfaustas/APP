"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { BidLoader } from "@/components/icons";
import { TileTitle } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { CarVisual } from "@/components/vehicle/car-art";
import { lotVisual } from "@/lib/analysis/visual";
import { countryName } from "@/lib/geo/countries";
import { milesToKm } from "@/lib/geo/markets";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { median } from "@/lib/providers/market/stats";
import { cn, formatNumber, formatUsd, shortUsd } from "@/lib/utils";

import { useReport } from "./report-context";

type TagKey = "tagClosest" | "tagLowKm" | "tagCheapest" | "tagMid";

interface Ad {
  key: string;
  tag: TagKey;
  /** What the ad asks, as advertised (local currency in the buyer's country). */
  price: string;
  usd: string | null;
  mileage: string | null;
  where: string | null;
  url: string | null;
  photo: string | null;
}

interface Region {
  code: string;
  label: string;
  big: number;
  low: number;
  high: number;
  medianAsking: string | null;
  source: string;
  confidence: number;
  dots: number[];
  count: number;
  ads: Ad[];
  dest: boolean;
}

interface Candidate<T> {
  item: T;
  price: number;
  km: number | null;
}

/** Up to four ads that tell different stories: nearest in mileage, fewest kilometres, cheapest, and the middle of the range. */
function pickAds<T>(all: Candidate<T>[], lotKm: number | null): { item: T; tag: TagKey }[] {
  const med = median(all.map((c) => c.price));
  const roles: { tag: TagKey; best: (a: Candidate<T>, b: Candidate<T>) => number; ok: (c: Candidate<T>) => boolean }[] = [
    {
      tag: "tagClosest",
      ok: (c) => lotKm !== null && c.km !== null,
      best: (a, b) => Math.abs((a.km ?? 0) - (lotKm ?? 0)) - Math.abs((b.km ?? 0) - (lotKm ?? 0)),
    },
    { tag: "tagLowKm", ok: (c) => c.km !== null, best: (a, b) => (a.km ?? 0) - (b.km ?? 0) },
    { tag: "tagCheapest", ok: () => true, best: (a, b) => a.price - b.price },
    { tag: "tagMid", ok: () => true, best: (a, b) => Math.abs(a.price - med) - Math.abs(b.price - med) },
  ];
  const used = new Set<Candidate<T>>();
  const picked: { item: T; tag: TagKey }[] = [];
  for (const r of roles) {
    const c = all.filter((x) => !used.has(x) && r.ok(x)).sort(r.best)[0];
    if (!c) continue;
    used.add(c);
    picked.push({ item: c.item, tag: r.tag });
  }
  return picked;
}

const httpsOnly = (u: string | null | undefined) => (u && /^https:\/\//i.test(u) ? u : null);

function siteOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * The ad's own picture: the one the data came with, else the one on the ad's page, read when the card is shown (see the ad-photo route).
 * Until it arrives, or when the site gives none, the card says "No preview available" (a drawn car would pass for that ad's car).
 */
function useAdPhoto(ad: Ad): string | null {
  const { view } = useReport();
  const lookup = !ad.photo && ad.url !== null && !view.readOnly;
  const { data } = useQuery({
    queryKey: ["ad-photo", view.id, ad.url],
    enabled: lookup,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`/api/analyses/${view.id}/ad-photo?u=${encodeURIComponent(ad.url ?? "")}`);
      return res.ok ? ((await res.json()) as { photo: string | null }).photo : null;
    },
  });
  return httpsOnly(ad.photo ?? data);
}

/** One ad as a card: its picture (or the car drawn), what it asks, mileage and place, and a link to the ad itself. */
function AdCard({ ad, visual, label }: { ad: Ad; visual: ReturnType<typeof lotVisual>; label: string }) {
  const t = useT();
  const site = siteOf(ad.url);
  const photo = useAdPhoto(ad);
  return (
    <li className="bg-muted overflow-hidden rounded-[1.25rem]">
      <div className="relative">
        <CarVisual
          photo={photo}
          fallback="placeholder"
          body={visual.body}
          paint={visual.paint}
          seed={`${visual.seed} ${ad.key}`}
          label={label}
          className="aspect-[4/3] w-full"
        />
        <span className="absolute top-2.5 left-2.5 max-w-[56%] truncate rounded-full bg-[#f3f2ee] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[#111]">
          {t(`ov.mk.${ad.tag}`)}
        </span>
        {site && (
          <span className="absolute top-2.5 right-2.5 max-w-[40%] truncate rounded-full bg-[#111]/80 px-2.5 py-0.5 text-[0.7rem] font-medium text-white">
            {site}
          </span>
        )}
      </div>
      <div className="space-y-1 px-4 py-3.5">
        <div className="num flex items-baseline gap-2 text-xl font-medium tracking-tight">
          {ad.price}
          {ad.usd && <span className="text-muted-foreground text-xs font-normal">{ad.usd}</span>}
        </div>
        {ad.mileage && <div className="num text-muted-foreground text-xs">{ad.mileage}</div>}
        {ad.where && <div className="text-muted-foreground text-xs">{ad.where}</div>}
        {ad.url && (
          <a href={ad.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand mt-1 inline-flex items-center gap-1 text-xs font-semibold">
            {t("ov.mk.openAd")} <ExternalLinkIcon className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  );
}

/** The asking prices of the ads on one line, the median marked, and the dollar scale under it. */
function PriceStrip({ dots, median: med }: { dots: number[]; median: number }) {
  const t = useT();
  const lo = Math.min(...dots, med);
  const hi = Math.max(...dots, med);
  const pad = Math.max(1, (hi - lo) * 0.12);
  const a = Math.floor((lo - pad) / 1000) * 1000;
  const b = Math.ceil((hi + pad) / 1000) * 1000;
  const pos = (v: number) => `${(((v - a) / Math.max(1, b - a)) * 100).toFixed(2)}%`;
  return (
    <div className="relative mx-3 h-[4.5rem] self-end" role="img" aria-label={`${t("ov.mk.stripAria")}: ${dots.map((d) => shortUsd(d)).join(", ")}`}>
      <div className="bg-foreground/15 absolute inset-x-0 top-9 h-px" />
      {dots.map((d, i) => (
        <span
          key={`${d}-${i}`}
          className="bg-foreground/70 absolute top-[2.15rem] size-3 -translate-x-1/2 rounded-full border-2 border-white"
          style={{ left: pos(d) }}
        />
      ))}
      <span className="bg-brand absolute top-5 h-9 w-0.5" style={{ left: pos(med) }} />
      <span
        className="num absolute top-0 -translate-x-1/2 rounded-full bg-[#111] px-2.5 py-0.5 text-[0.7rem] font-semibold whitespace-nowrap text-white"
        style={{ left: pos(med) }}
      >
        {t("ov.mk.medianMark", { amount: formatUsd(med) })}
      </span>
      {[0, 0.5, 1].map((f) => (
        <span key={f} className="text-muted-foreground num absolute top-[3.4rem] -translate-x-1/2 text-[0.7rem]" style={{ left: `${f * 100}%` }}>
          {shortUsd(a + (b - a) * f)}
        </span>
      ))}
    </div>
  );
}

/**
 * Which country this report is priced for, and a way to price the same car for another one. The prices, import costs and
 * VAT all follow the country, so changing it starts a new analysis of the same lot (it costs a credit, like any analysis).
 */
function MarketPicker() {
  const { view } = useReport();
  const t = useT();
  const router = useRouter();
  const current = view.settings.exitStrategy === "EXPORT" && view.base?.exportProfile ? view.base.exportProfile.countryCode : "US";
  const choices = useMemo(() => {
    const codes = ["US", ...view.exportOptions.map((o) => o.profile.countryCode)];
    return [...new Set(codes)].filter((c) => c !== current).map((code) => ({ code, name: countryName(code, t.locale) }));
  }, [view.exportOptions, current, t.locale]);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const target = choices.find((c) => c.code === pick) ?? choices[0];
  if (view.readOnly || !target) return null;

  async function reprice() {
    if (!target) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/analyses/${view.id}/rerun`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ marketCountry: target.code }),
      });
      const body = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !body.id) {
        toast.error(body.error ? trText(t, body.error) : t("ov.mk.priceForFailed"));
        setBusy(false);
        return;
      }
      router.push(`/app/analyses/${body.id}`);
    } catch {
      toast.error(t("ov.mk.priceForFailed"));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="market-picker">
      <span className="text-sm font-medium">{t("ov.mk.pricedFor", { country: countryName(current, t.locale) })}</span>
      <span className="text-muted-foreground text-xs">{t("ov.mk.priceForLabel")}</span>
      <NativeSelect
        aria-label={t("ov.mk.priceForAria")}
        value={target.code}
        onChange={(e) => setPick(e.target.value)}
        className="h-9 w-auto rounded-full py-0 pr-3 pl-3.5 text-sm"
      >
        {choices.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </NativeSelect>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void reprice()}>
        {busy && <BidLoader />}
        {t("ov.mk.priceForButton", { country: target.name })}
      </Button>
      <p className="text-muted-foreground basis-full text-xs">{t("ov.mk.priceForHint")}</p>
    </div>
  );
}

/**
 * What the same car sells for undamaged where the buyer sells it: the researched ads of the export country when the report has them,
 * and the US dealer ads it is priced from. Each ad is shown with its own picture and a link, so the figure can be checked by eye.
 */
export function MarketTile() {
  const { view } = useReport();
  const t = useT();
  const dm = view.destinationMarket;
  const us = view.market;
  const l = view.listing;
  const lotKm = l?.odometer ? (l.odometerUnit === "mi" ? milesToKm(l.odometer) : l.odometer) : null;
  const visual = lotVisual({ listing: l, vehicle: view.vehicle, damage: null, verdict: null });
  const title = [l?.year, l?.make, l?.model].filter(Boolean).join(" ");

  const regions = useMemo<Region[]>(() => {
    const out: Region[] = [];
    // an AI estimate with no ads behind it is still what this report is priced with, so it is shown (and says so)
    if (dm) {
      const local = new Intl.NumberFormat(INTL_LOCALE[t.locale], { style: "currency", currency: dm.currency, maximumFractionDigits: 0 });
      const picked = pickAds(
        dm.listings.map((x) => ({ item: x, price: x.priceUsd, km: x.mileageKm })),
        lotKm,
      );
      out.push({
        code: dm.countryCode,
        label: countryName(dm.countryCode, t.locale),
        big: dm.grossClean.expected,
        low: dm.grossClean.worst,
        high: dm.grossClean.best,
        medianAsking: dm.listings.length > 0 ? local.format(median(dm.listings.map((x) => x.price))) : null,
        source: trText(t, dm.provider),
        confidence: dm.confidence,
        dots: dm.listings.map((x) => x.priceUsd),
        count: dm.listings.length,
        dest: true,
        ads: picked.map(({ item, tag }, i) => ({
          key: `${item.price}-${i}`,
          tag,
          price: local.format(item.price),
          usd: `≈ ${formatUsd(item.priceUsd)}`,
          mileage: item.mileageKm === null ? null : t("ov.mk.km", { n: formatNumber(item.mileageKm) }),
          where: [item.trim, item.location].filter(Boolean).join(" · ") || null,
          url: httpsOnly(item.url),
          photo: httpsOnly(item.photoUrl),
        })),
      });
    }
    if (us && us.comps.length > 0) {
      const lotMiles = l?.odometer ? (l.odometerUnit === "km" ? Math.round(l.odometer / 1.609344) : l.odometer) : null;
      const picked = pickAds(
        us.comps.map((x) => ({ item: x, price: x.price, km: x.mileage })),
        lotMiles,
      );
      out.push({
        code: "US",
        label: t("ov.mk.us"),
        big: us.mvClean.expected,
        low: us.mvClean.worst,
        high: us.mvClean.best,
        medianAsking: null,
        source: trText(t, us.provider),
        confidence: us.confidence,
        dots: us.comps.map((x) => x.price),
        count: us.comps.length,
        dest: false,
        ads: picked.map(({ item, tag }, i) => ({
          key: `${item.price}-${i}`,
          tag,
          price: formatUsd(item.price),
          usd: null,
          mileage: item.mileage === null ? null : t("ov.mk.mi", { n: formatNumber(item.mileage) }),
          where: [item.year, item.trim, [item.city, item.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || null,
          url: httpsOnly(item.url),
          photo: httpsOnly(item.photoUrl),
        })),
      });
    }
    return out;
  }, [dm, us, l, lotKm, t]);

  const [code, setCode] = useState<string | null>(null);
  const region = regions.find((r) => r.code === code) ?? regions[0];
  if (!region) return null;
  return (
    <Card tone="paper" className="rise gap-5 px-6 sm:px-8 sm:py-8" style={{ ["--i" as string]: 5 }} data-testid="market-tile">
      <TileTitle>{t("ov.mk.title")}</TileTitle>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {regions.length > 1 && (
          <div role="group" aria-label={t("ov.mk.switchAria")} className="bg-muted flex gap-1 rounded-full p-1">
            {regions.map((r) => (
              <button
                key={r.code}
                type="button"
                aria-pressed={r.code === region.code}
                onClick={() => setCode(r.code)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                  r.code === region.code ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        <span className="text-muted-foreground text-xs">
          {region.source} · {t("ov.mk.listingsRead", { n: region.count })} · {t("ov.mk.confidence", { pct: Math.round(region.confidence * 100) })}
        </span>
      </div>
      <div className="grid items-end gap-x-8 gap-y-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <div>
          <div className="text-muted-foreground text-xs">{t("ov.mk.sameCar", { country: region.label })}</div>
          <div className="display num mt-1 text-[2.6rem] leading-none sm:text-5xl">{formatUsd(region.big)}</div>
          <div className="text-muted-foreground mt-2 text-xs">
            {t("ov.mk.rangeLine", { low: formatUsd(region.low), high: formatUsd(region.high) })}
            {region.medianAsking && ` · ${t("ov.mk.medianAsking", { amount: region.medianAsking })}`}
          </div>
        </div>
        {region.dots.length > 0 && <PriceStrip dots={region.dots} median={median(region.dots)} />}
      </div>
      {region.ads.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" aria-label={t("ov.mk.adsAria")}>
          {region.ads.map((ad) => (
            <AdCard key={ad.key} ad={ad} visual={visual} label={title} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">{region.dest && region.count === 0 ? t("ov.mk.noAdsEstimate") : t("ov.mk.noAds")}</p>
      )}
      <MarketPicker />
      <p className="bg-muted rounded-2xl px-4 py-3 text-xs leading-relaxed">{region.dest ? t("ov.mk.calloutDest") : t("ov.mk.calloutUs")}</p>
    </Card>
  );
}
