/**
 * The time one server invocation may spend on an analysis. Without a workflow runner the whole analysis runs inside one invocation
 * that the host cuts off at its time limit (300 s), and a run cut off in the middle never reports back. So each slow step is
 * given what is left minus what the steps after it need, and falls back (reference prices, template text) instead of running on.
 * With a workflow runner every step is its own invocation, and the clock simply starts again for each.
 */
export const RUN_BUDGET_MS = 270_000;

export interface RunClock {
  /** Milliseconds left in this invocation. */
  left(): number;
  /**
   * How long a step may take: at most `wantMs`, and never so long that less than `reserveMs` is left for the steps after it.
   * `floorMs` is the least worth trying: a photo audit given five seconds only fails.
   */
  allow(wantMs: number, reserveMs: number, floorMs?: number): number;
}

export function runClock(totalMs: number = RUN_BUDGET_MS, now: () => number = Date.now): RunClock {
  const end = now() + totalMs;
  const left = () => Math.max(0, end - now());
  return { left, allow: (wantMs, reserveMs, floorMs = 0) => Math.max(floorMs, Math.min(wantMs, left() - reserveMs)) };
}
