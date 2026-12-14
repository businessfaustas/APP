"use client";

import { useMemo, useState } from "react";

import { Card } from "@/components/ui/card";
import { CarVisual } from "@/components/vehicle/car-art";
import { auctionPhotoUrl, lotVisual } from "@/lib/analysis/visual";
import type { AnalysisView } from "@/lib/analysis/view";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

import { useReport } from "./report-context";

/** The lot's own photos: our stored copies first, else the links the auction published (never on a shared report). */
export function lotPhotoUrls(view: Pick<AnalysisView, "photos" | "listing" | "readOnly">): string[] {
  const stored = view.photos.map((p) => p.url).filter((u) => u && !u.startsWith("/demo-photos/"));
  if (stored.length > 0) return stored;
  if (view.readOnly) return [];
  const urls = (view.listing?.photoUrls ?? []).filter((u) => /^https:\/\//i.test(u));
  const first = auctionPhotoUrl(urls);
  return first ? [first, ...urls.filter((u) => u !== first)].slice(0, 12) : [];
}

const THUMBS = 4;

/** The car, large, next to the price: the lot's photo with a strip of the others, or the illustration when there is none. */
export function HeroPhoto({ onOpenTab }: { onOpenTab?: (tab: string) => void }) {
  const { view, calc } = useReport();
  const t = useT();
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const l = view.listing;
  const urls = useMemo(() => lotPhotoUrls(view).filter((u) => !broken.has(u)), [view, broken]);
  const current = urls[Math.min(index, Math.max(0, urls.length - 1))] ?? null;
  const title = [l?.year, l?.make, l?.model].filter(Boolean).join(" ") || t("report.vehicle");
  const visual = lotVisual({ listing: l, vehicle: view.vehicle, damage: view.damage, verdict: calc?.verdict ?? view.calc?.verdict, photo: current });
  const extra = urls.length - THUMBS;
  return (
    <Card tone="ink" className="h-full gap-0 overflow-hidden p-0" data-testid="hero-photo">
      <div className="relative min-h-[15rem] flex-1">
        <CarVisual {...visual} label={title} className="absolute inset-0" />
        {urls.length > 0 && (
          <span className="num absolute top-3.5 left-3.5 rounded-full bg-[#f3f2ee] px-3 py-1 text-xs font-semibold text-[#111]">
            {t("ov.photosN", { n: urls.length })}
          </span>
        )}
      </div>
      {urls.length > 1 && (
        <div className="grid grid-cols-5 gap-1.5 p-3" role="group" aria-label={t("ov.openPhotos")}>
          {urls.slice(0, THUMBS).map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={t("ov.photoNofM", { n: i + 1, m: urls.length })}
              aria-pressed={index === i}
              className={cn(
                "bg-surface-2 aspect-[4/3] overflow-hidden rounded-xl outline-offset-0 transition-opacity",
                index === i ? "outline-brand outline-2" : "opacity-80 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" loading="lazy" className="size-full object-cover" onError={() => setBroken((b) => new Set(b).add(u))} />
            </button>
          ))}
          {extra > 0 && (
            <button
              type="button"
              onClick={() => onOpenTab?.("damage")}
              className="bg-surface-2 hover:bg-muted num grid aspect-[4/3] place-items-center rounded-xl text-sm font-semibold"
              aria-label={t("ov.openPhotos")}
            >
              +{extra}
            </button>
          )}
        </div>
      )}
    </Card>
  );
}
