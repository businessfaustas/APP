import type { Translator } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";

const SITES = ["Copart", "IAAI", "Bid.cars"] as const;

/** A row of small keys; `lit` says how bright each one is (1 is on, 0 is off). They light up one after the other when the page opens. */
function Keys({ lit }: { lit: number[] }) {
  return (
    <div className="flex h-2 gap-1">
      {lit.map((on, i) => (
        <span key={i} className="screen-in relative flex-1 overflow-hidden rounded-full">
          {on > 0 && <span className="grow-x bg-brand absolute inset-0" style={{ opacity: on, ["--i" as string]: 6 + i }} />}
        </span>
      ))}
    </div>
  );
}

/** The figure drawn: minutes on a ten-minute scale, the twelve zones, the three scenarios, the three auction sites. */
function Picture({ n }: { n: 1 | 2 | 3 | 4 }) {
  if (n === 1) return <Keys lit={[1, 1, 1, 1, 1, 0.45, 0.45, 0, 0, 0]} />;
  if (n === 2) return <Keys lit={Array.from({ length: 12 }, () => 1)} />;
  if (n === 3)
    return (
      <div className="flex h-2 items-end gap-1">
        {["w-[46%] bg-brand", "w-[33%] bg-brand/65", "w-[21%] bg-brand/35"].map((c, i) => (
          <span key={c} className={cn("grow-x h-full rounded-full", c)} style={{ ["--i" as string]: 6 + i * 2 }} />
        ))}
      </div>
    );
  return (
    <div className="flex h-2 items-center justify-between text-[11px] text-white/75">
      {SITES.map((s) => (
        <span key={s}>{s}</span>
      ))}
    </div>
  );
}

/** What you get, in four figures under the promise of the home page. */
export function HeroStats({ t, className }: { t: Translator; className?: string }) {
  return (
    <dl className={cn("dark grid grid-cols-2 gap-2.5", className)}>
      {([1, 2, 3, 4] as const).map((n) => (
        <div key={n} className="metal flex flex-col rounded-3xl border p-4 sm:p-5">
          <dd className="display text-[2rem] whitespace-nowrap sm:text-[2.5rem]">{t(`landing.stat${n}Value`)}</dd>
          <dt className="mt-1.5 text-sm leading-snug text-white/75">{t(`landing.stat${n}Label`)}</dt>
          <div aria-hidden="true" className="mt-auto pt-4">
            <Picture n={n} />
          </div>
        </div>
      ))}
    </dl>
  );
}
