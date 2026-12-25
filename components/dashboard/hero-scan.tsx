"use client";

import { type IconProps, ScanSearchIcon, VerdictFlag, WrenchIcon } from "@/components/icons";
import { CarVisual } from "@/components/vehicle/car-art";
import { CarLobby } from "@/components/vehicle/car-lobby";
import { useT } from "@/lib/i18n/client";

const Flag = (p: IconProps) => <VerdictFlag verdict="GO" {...p} />;

/** The three answers of a report, in the order they arrive. `line` runs from the label to the spot on the car (percent of the picture). */
const CHIPS = [
  { key: "chipDamage", Icon: ScanSearchIcon, pos: "top-[15%] right-0", line: { x1: 82, y1: 21, x2: 88, y2: 51 } },
  { key: "chipRepair", Icon: WrenchIcon, pos: "top-[15%] left-0", line: { x1: 18, y1: 21, x2: 27, y2: 57 } },
  { key: "chipBid", Icon: Flag, pos: "bottom-[13%] left-1/2 -translate-x-1/2", line: { x1: 50, y1: 81, x2: 50, y2: 60 } },
] as const;

const TICKS = Array.from({ length: 72 }, (_, i) => i);

/**
 * The dashboard hero's motion piece: a car on a turntable being scanned, with what the analysis produces.
 * The dial behind it (the ticks of the deal-score gauge) turns slowly with a dot running round it.
 * Shows the latest analyzed lot's own auction photo when there is one, else the cars taking turns to be scanned.
 */
export function HeroScan({ photo, label }: { photo?: string | null; label?: string }) {
  const t = useT();
  return (
    <div className="relative hidden aspect-square w-full [--scan-beam:rgb(255_255_255/0.6)] lg:block">
      <svg viewBox="0 0 400 400" aria-hidden="true" className="absolute inset-0 size-full">
        <g className="spin-slow" style={{ transformOrigin: "200px 200px", ["--turn" as string]: "90s" }} stroke="#111" strokeLinecap="round">
          {TICKS.map((i) => {
            const major = i % 6 === 0;
            return (
              <line
                key={i}
                x1={200}
                y1={8}
                x2={200}
                y2={major ? 26 : 17}
                strokeWidth={major ? 3 : 1.75}
                opacity={major ? 0.85 : 0.35}
                transform={`rotate(${i * 5} 200 200)`}
              />
            );
          })}
        </g>
        <circle cx={200} cy={200} r={158} fill="#111" opacity={0.07} />
        <g className="spin-slow" style={{ transformOrigin: "200px 200px", ["--turn" as string]: "14s" }}>
          <circle cx={200} cy={42} r={7} fill="#fff" />
        </g>
      </svg>
      {photo ? (
        <CarVisual photo={photo} label={label} scanning className="absolute inset-x-[4%] top-1/2 aspect-[16/10] -translate-y-1/2 rounded-[1.4rem]" />
      ) : (
        <div className="absolute inset-x-[-4%] top-1/2 -translate-y-1/2">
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
      <svg aria-hidden="true" viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {CHIPS.map(({ key, line }, i) => (
          <g key={key} className="rise" style={{ ["--i" as string]: 5 + i * 5 }}>
            <path d={`M${line.x1} ${line.y1}L${line.x2} ${line.y2}`} pathLength={1} className="draw" stroke="#111" strokeWidth={0.45} fill="none" />
            <circle cx={line.x2} cy={line.y2} r={1.1} fill="#111" />
          </g>
        ))}
      </svg>
      {CHIPS.map(({ key, Icon, pos }, i) => (
        <div key={key} aria-hidden="true" className={`absolute ${pos}`}>
          <div className="rise" style={{ ["--i" as string]: 6 + i * 5 }}>
            <div className="dark flex items-center gap-2 rounded-full bg-[#111] py-2 pr-4 pl-3 text-xs font-medium whitespace-nowrap text-white">
              <Icon className="size-4" />
              {t(`dash.${key}`)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
