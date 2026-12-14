"use client";

import { ChevronLeftIcon, ChevronRightIcon, Maximize2Icon } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";

import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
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

/** The photo a little crisper and brighter than the auction's flat, dull originals. */
const ENHANCE = "[filter:contrast(1.06)_saturate(1.12)_brightness(1.05)]";

/**
 * The car, large, next to the price. The whole photo is shown (a blurred copy of it fills the rest of the tile, so nothing is cropped
 * away), with arrows, a strip of the other photos, and a click to see it full size. With no photo, the illustration.
 */
export function HeroPhoto() {
  const { view, calc } = useReport();
  const t = useT();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const l = view.listing;
  const urls = useMemo(() => lotPhotoUrls(view).filter((u) => !broken.has(u)), [view, broken]);
  const at = Math.min(index, Math.max(0, urls.length - 1));
  const current = urls[at] ?? null;
  const title = [l?.year, l?.make, l?.model].filter(Boolean).join(" ") || t("report.vehicle");
  const visual = lotVisual({ listing: l, vehicle: view.vehicle, damage: view.damage, verdict: calc?.verdict ?? view.calc?.verdict, photo: null });
  const extra = urls.length - THUMBS;
  const go = (d: number) => setIndex((at + d + urls.length) % urls.length);
  const dead = (u: string) => setBroken((b) => new Set(b).add(u));
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "ArrowRight") go(1);
  };
  const arrow =
    "absolute top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <Card tone="ink" className="h-full gap-0 overflow-hidden p-0" data-testid="hero-photo">
      <div className="relative min-h-[15rem] flex-1 overflow-hidden bg-[#0b0b0b]">
        {current ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-2xl saturate-150"
            />
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={t("ov.openPhotos")}
              className="absolute inset-0 flex cursor-zoom-in items-center justify-center p-3 outline-offset-[-4px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={current}
                src={current}
                alt={title}
                referrerPolicy="no-referrer"
                className={cn("fade-in max-h-full w-full rounded-2xl object-contain shadow-[0_18px_40px_-12px_rgb(0_0_0/0.75)]", ENHANCE)}
                onError={() => dead(current)}
              />
            </button>
            <span className="num pointer-events-none absolute top-3.5 left-3.5 rounded-full bg-[#f3f2ee] px-3 py-1 text-xs font-semibold text-[#111]">
              {t("ov.photosN", { n: urls.length })}
            </span>
            <span
              className="pointer-events-none absolute top-3.5 right-3.5 grid size-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
              aria-hidden="true"
            >
              <Maximize2Icon className="size-4" />
            </span>
            {urls.length > 1 && (
              <>
                <button type="button" className={cn(arrow, "left-2.5")} onClick={() => go(-1)} aria-label={t("report.prevPhoto")}>
                  <ChevronLeftIcon className="size-5" />
                </button>
                <button type="button" className={cn(arrow, "right-2.5")} onClick={() => go(1)} aria-label={t("report.nextPhoto")}>
                  <ChevronRightIcon className="size-5" />
                </button>
              </>
            )}
          </>
        ) : (
          <CarVisual {...visual} label={title} className="absolute inset-0" />
        )}
      </div>
      {urls.length > 1 && (
        <div className="grid grid-cols-5 gap-2 p-3" role="group" aria-label={t("ov.openPhotos")}>
          {urls.slice(0, THUMBS).map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={t("ov.photoNofM", { n: i + 1, m: urls.length })}
              aria-pressed={at === i}
              className={cn(
                "bg-surface-2 aspect-[4/3] overflow-hidden rounded-xl outline-offset-0 transition-[opacity,outline-color]",
                at === i ? "outline-brand outline-2" : "opacity-70 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => dead(u)} />
            </button>
          ))}
          {extra > 0 && (
            <button
              type="button"
              onClick={() => {
                setIndex(THUMBS);
                setOpen(true);
              }}
              className="bg-surface-2 hover:bg-muted num grid aspect-[4/3] place-items-center rounded-xl text-sm font-semibold"
              aria-label={t("ov.openPhotos")}
            >
              +{extra}
            </button>
          )}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[calc(100%-1rem)] gap-3 border-0 bg-[#0b0b0b] p-3 text-white sm:max-w-5xl" onKeyDown={keys}>
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="sr-only">{t("ov.photoNofM", { n: at + 1, m: Math.max(1, urls.length) })}</DialogDescription>
          {current && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current}
                alt={title}
                referrerPolicy="no-referrer"
                className={cn("max-h-[78dvh] w-full rounded-xl object-contain", ENHANCE)}
                onError={() => dead(current)}
              />
              {urls.length > 1 && (
                <>
                  <button type="button" className={cn(arrow, "left-2")} onClick={() => go(-1)} aria-label={t("report.prevPhoto")}>
                    <ChevronLeftIcon className="size-5" />
                  </button>
                  <button type="button" className={cn(arrow, "right-2")} onClick={() => go(1)} aria-label={t("report.nextPhoto")}>
                    <ChevronRightIcon className="size-5" />
                  </button>
                </>
              )}
            </div>
          )}
          <div className="num text-center text-sm text-white/70">{t("ov.photoNofM", { n: at + 1, m: Math.max(1, urls.length) })}</div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
