"use client";

import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";

import { MetalObject } from "@/components/metal-object";
import { CarVisual } from "@/components/vehicle/car-art";
import { useT } from "@/lib/i18n/client";
import { formatUsd } from "@/lib/utils";

/** What an analysis does, in the order it happens. */
const STEPS = ["chipDamage", "chipRepair", "chipBid"] as const;

/**
 * The dashboard hero's picture. With an analyzed lot: its own auction photo on a black screen, scanned, with the three steps of the analysis
 * running under it and the bid limit they lead to, and the metal flag planted behind it. Without one: the flag alone.
 */
export function HeroScan({ lot }: { lot?: { id: string; photo: string; title: string; maxBid: number | null } | null }) {
  const t = useT();
  if (!lot) return <MetalObject object="flag" priority sizes="420px" className="hidden w-full drop-shadow-[0_30px_40px_rgb(60_8_0/0.55)] lg:block" />;
  return (
    <div className="relative hidden w-full pt-[56%] lg:block">
      <MetalObject object="flag" priority sizes="340px" className="rise absolute -top-[7%] right-[-5%] w-[96%] drop-shadow-[0_24px_30px_rgb(60_8_0/0.5)]" />
      <Link
        href={`/app/analyses/${lot.id}`}
        className="rise lit-edge group focus-visible:ring-ring dark text-foreground relative block rounded-[1.6rem] bg-[#0b0b0b] p-2 shadow-[0_34px_50px_-18px_rgb(50_6_0/0.75)] outline-none focus-visible:ring-2"
        style={{ ["--i" as string]: 3, ["--edge" as string]: "3px" }}
      >
        <CarVisual photo={lot.photo} label={lot.title} scanning className="aspect-[16/10] rounded-[1.15rem] [--scan-beam:rgb(255_255_255/0.6)]" />
        <div className="px-3 pt-3.5 pb-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-white/12">
                <span className="step-bar bg-brand block h-full rounded-full" style={{ animationName: `step-bar-${i}` }} />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{lot.title}</div>
              <div className="text-muted-foreground mt-0.5 grid text-xs" aria-hidden="true">
                {STEPS.map((s, i) => (
                  <span key={s} className="step-name col-start-1 row-start-1 truncate" style={{ ["--i" as string]: i }}>
                    {t(`dash.${s}`)}
                  </span>
                ))}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-muted-foreground text-[11px]">{t("report.maxBid")}</div>
              <div className="display text-2xl">{lot.maxBid === null ? "—" : formatUsd(lot.maxBid)}</div>
            </div>
          </div>
        </div>
        <ArrowUpRightIcon
          aria-hidden="true"
          className="absolute top-5 right-5 size-8 rounded-full bg-black/60 p-2 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </Link>
    </div>
  );
}
