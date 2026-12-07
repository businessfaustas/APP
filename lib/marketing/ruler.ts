/**
 * The price ruler under the landing hero: a $0 to $N axis with the max bid and the break-even bid on it (isomorphic, no I/O).
 * This is only where things sit on a picture; the amounts themselves come from the calculation of the demo lot.
 */
const STEPS = [500, 1000, 2000, 2500, 5000, 10_000, 20_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000] as const;
/** The axis runs this far past the last mark (in percent), so the break-even label has room on its right. */
const HEADROOM_PERCENT = 109;
const MAX_INTERVALS = 8;

export interface RulerLayout {
  /** The right end of the axis, in dollars. */
  scale: number;
  /** Where the labelled marks are, in dollars: 0, step, 2 × step … scale. */
  ticks: number[];
  /** Position along the axis in percent (0 to 100, one decimal); null when that amount is unknown. */
  maxBidPct: number | null;
  breakEvenPct: number | null;
}

const pct = (value: number, scale: number) => Math.min(100, Math.max(0, Math.round((value * 1000) / scale) / 10));

export function rulerLayout(maxBid: number | null, breakEven: number | null): RulerLayout {
  const known = [maxBid, breakEven].filter((v): v is number => v !== null && v > 0);
  const top = known.length ? Math.max(...known) : 1000;
  const padded = Math.ceil((top * HEADROOM_PERCENT) / 100);
  const step = STEPS.find((s) => Math.ceil(padded / s) <= MAX_INTERVALS) ?? 1_000_000;
  const scale = Math.ceil(padded / step) * step;
  return {
    scale,
    ticks: Array.from({ length: scale / step + 1 }, (_, i) => i * step),
    maxBidPct: maxBid !== null && maxBid > 0 ? pct(maxBid, scale) : null,
    breakEvenPct: breakEven !== null && breakEven > 0 ? pct(breakEven, scale) : null,
  };
}

/** "$0", "$2k", "$2.5k", "$500": the short label under a mark. */
export function tickLabel(value: number): string {
  if (value === 0) return "$0";
  if (value % 100 === 0 && value >= 1000) return `$${value / 1000}k`;
  return `$${value}`;
}
