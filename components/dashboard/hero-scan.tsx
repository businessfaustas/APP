"use client";

import { CarVisual } from "@/components/vehicle/car-art";
import { CarLobby } from "@/components/vehicle/car-lobby";
import { useT } from "@/lib/i18n/client";

const CHIPS = [
  { key: "chipDamage", pos: "top-[4%] left-0", delay: "0s" },
  { key: "chipRepair", pos: "top-[34%] right-0", delay: "0.8s" },
  { key: "chipBid", pos: "bottom-[3%] left-[14%]", delay: "1.6s" },
] as const;

// where each chip's thin line ends: on the car (percent of the picture)
const LINES = [
  { x1: "17%", y1: "21%", x2: "40%", y2: "46%" },
  { x1: "82%", y1: "41%", x2: "66%", y2: "52%" },
  { x1: "33%", y1: "88%", x2: "42%", y2: "68%" },
] as const;

/**
 * The dashboard hero's motion piece: a car being scanned, with what the analysis produces.
 * Shows the latest analyzed lot's own auction photo when there is one, else the cars taking turns to be scanned.
 */
export function HeroScan({ photo, label }: { photo?: string | null; label?: string }) {
  const t = useT();
  return (
    <div className="relative hidden aspect-[16/9] w-full lg:block">
      {photo ? (
        <CarVisual photo={photo} label={label} scanning className="absolute inset-0 rounded-[1.4rem]" />
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          <CarLobby
            body="sedan"
            tone="neutral"
            zones={[
              { zone: "front_left", severity: 7 },
              { zone: "front", severity: 5 },
            ]}
          />
        </div>
      )}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {LINES.map((l, i) => (
          <g key={i} stroke="#111" strokeWidth="1.25">
            <line {...l} />
            <circle cx={l.x2} cy={l.y2} r="3.5" fill="#111" stroke="none" />
          </g>
        ))}
      </svg>
      {CHIPS.map((c, i) => (
        <div key={c.key} aria-hidden="true" className={`rise absolute ${c.pos}`} style={{ ["--i" as string]: 3 + i * 2 }}>
          <div
            className="float flex items-center gap-2 rounded-full bg-[#111] px-3.5 py-1.5 text-xs font-medium text-white"
            style={{ animationDelay: c.delay }}
          >
            <span className="bg-brand size-1.5 rounded-full" />
            {t(`dash.${c.key}`)}
          </div>
        </div>
      ))}
    </div>
  );
}
