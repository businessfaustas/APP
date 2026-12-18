/**
 * An independent audit of one finished calculation (pure, isomorphic: no I/O, no clock).
 *
 * `calculate` produces the numbers; this module re-derives each total from the pieces and from first principles and says
 * whether they reconcile: the repair parts add up to the repair total, the contingency is counted once, the investment is
 * the sum of every cost, profit is resale minus that investment, ROI divides by the investment (not by the bid), each
 * fee and tax is counted once, and the three bids are really the largest bids that meet their definitions.
 *
 * It changes nothing. A report whose numbers fail is shown with a warning instead of a confident recommendation,
 * because a user will place a real bid on these figures.
 */
import { acquisitionAt, computeLogistics } from "./calculator";
import { applyBps, hoursCost, ratioBps, sum } from "./money";
import type { CalcInput, CalcSettings, CalculationResult, ScenarioKey } from "./types";
import { SCENARIO_KEYS } from "./types";

export const SELF_CHECK_KEYS = [
  "wholeDollars",
  "repairParts",
  "contingencyOnce",
  "costsSum",
  "costRules",
  "acquisitionSum",
  "feesOnce",
  "salesTax",
  "investmentSum",
  "profit",
  "roi",
  "maxBid",
  "comfortBid",
  "breakEvenBid",
  "bidOrder",
  "waterfall",
  "scenarioOrder",
] as const;
export type SelfCheckKey = (typeof SELF_CHECK_KEYS)[number];

export interface SelfCheckItem {
  key: SelfCheckKey;
  ok: boolean;
  /** What did not match, in plain words (only when `ok` is false). */
  detail?: string;
}

export interface SelfCheckResult {
  /** True when every check passed. */
  ok: boolean;
  checks: SelfCheckItem[];
  failed: SelfCheckItem[];
}

/** Rounding in the engine is half-up at several steps; a difference of one dollar between two ways of summing is rounding, not an error. */
const ROUNDING = 1;

const close = (a: number, b: number, tolerance = 0) => Math.abs(a - b) <= tolerance;

/** Every money amount in a result, so "whole dollars" can be checked in one place. */
function moneyFields(r: CalculationResult): [string, number | null][] {
  const out: [string, number | null][] = [
    ["targetProfit", r.targetProfit],
    ["maxBid", r.maxBid],
    ["comfortBid", r.comfortBid],
    ["breakEvenBid", r.breakEvenBid],
  ];
  for (const k of SCENARIO_KEYS) {
    const s = r.scenarios[k];
    out.push(
      [`${k}.resale`, s.resale],
      [`${k}.repair`, s.repair],
      [`${k}.logistics`, s.logistics],
      [`${k}.admin`, s.admin],
      [`${k}.holding`, s.holding],
      [`${k}.selling`, s.selling],
      [`${k}.extras`, s.extras],
      [`${k}.nonAcquisitionCosts`, s.nonAcquisitionCosts],
      [`${k}.profitAtMaxBid`, s.profitAtMaxBid],
      [`${k}.totalCostAtMaxBid`, s.totalCostAtMaxBid],
      [`${k}.profitAtCurrentBid`, s.profitAtCurrentBid],
    );
  }
  const a = r.acquisitionAtMaxBid;
  if (a)
    out.push(
      ["bid", a.bid],
      ["fees", a.fees.total],
      ["broker", a.brokerFee],
      ["salesTax", a.salesTax],
      ["duty", a.duty],
      ["vat", a.vat],
      ["acquisition", a.total],
    );
  return out;
}

export function selfCheck(input: CalcInput, s: CalcSettings, r: CalculationResult): SelfCheckResult {
  const checks: SelfCheckItem[] = [];
  const add = (key: SelfCheckKey, problems: string[]) =>
    checks.push({ key, ok: problems.length === 0, ...(problems.length ? { detail: problems.join("; ") } : {}) });
  const each = <T>(fn: (k: ScenarioKey) => T | null): T[] => SCENARIO_KEYS.flatMap((k) => fn(k) ?? []);

  // 1. Money is whole dollars and every figure is a real number.
  add(
    "wholeDollars",
    moneyFields(r).flatMap(([name, v]) => (v === null || (Number.isFinite(v) && Number.isInteger(v)) ? [] : [`${name} is ${v}`])),
  );

  // 2. The repair's parts add up to the repair total (so nothing is hidden outside the breakdown).
  add(
    "repairParts",
    each((k) => {
      const sc = r.scenarios[k];
      const b = sc.repairBreakdown;
      const total = b.parts + b.labor + b.paintMaterials + b.sublets + b.contingency;
      return total === sc.repair ? null : `${k}: parts, labor, paint, sublets and contingency add to ${total}, the repair is ${sc.repair}`;
    }),
  );

  // 3. The contingency is one percentage of the base repair, applied once (re-derived from the input hours and parts).
  add(
    "contingencyOnce",
    each((k) => {
      const sc = r.scenarios[k];
      const rep = input.scenarios[k].repair;
      const parts = rep.partsCost - applyBps(rep.partsCost, s.partsDiscountBps);
      const labor = hoursCost(rep.bodyHours + rep.paintHours + rep.mechHours, s.laborRate);
      const paint = hoursCost(rep.paintHours, s.paintMaterialsPerHour);
      const base = parts + labor + paint + rep.subletCost;
      const expected = applyBps(base, rep.contingencyBps);
      const b = sc.repairBreakdown;
      if (!close(b.parts + b.labor + b.paintMaterials + b.sublets, base, ROUNDING))
        return `${k}: the base repair is ${b.parts + b.labor + b.paintMaterials + b.sublets}, the input gives ${base}`;
      return close(b.contingency, expected, ROUNDING) ? null : `${k}: contingency is ${b.contingency}, ${rep.contingencyBps / 100}% of ${base} is ${expected}`;
    }),
  );

  // 4. Every cost that is not the car's price adds up to the scenario's "other costs" total.
  add(
    "costsSum",
    each((k) => {
      const sc = r.scenarios[k];
      const total = sc.repair + sc.logistics + sc.admin + sc.holding + sc.selling + sc.extras;
      return total === sc.nonAcquisitionCosts ? null : `${k}: costs add to ${total}, the total is ${sc.nonAcquisitionCosts}`;
    }),
  );

  // 5. Transport, title and storage, holding and selling follow the settings' rules (each counted by one rule, once).
  const logistics = computeLogistics(input, s);
  const admin = s.titleRegInspection + s.storageDays * s.storagePerDay;
  const extras = sum(input.extraFixedCosts.map((c) => c.amount));
  add(
    "costRules",
    each((k) => {
      const sc = r.scenarios[k];
      const problems: string[] = [];
      if (sc.logistics !== logistics) problems.push(`${k}: transport ${sc.logistics}, rule gives ${logistics}`);
      if (sc.admin !== admin) problems.push(`${k}: title and storage ${sc.admin}, rule gives ${admin}`);
      if (sc.extras !== extras) problems.push(`${k}: other costs ${sc.extras}, listed items give ${extras}`);
      const holding = input.scenarios[k].holdingDays * s.holdingCostPerDay;
      if (sc.holding !== holding) problems.push(`${k}: holding ${sc.holding}, rule gives ${holding}`);
      const selling = applyBps(sc.resale, s.sellingCostBps) + s.sellingCostFixed;
      if (sc.selling !== selling) problems.push(`${k}: selling costs ${sc.selling}, rule gives ${selling}`);
      return problems.length ? problems.join("; ") : null;
    }),
  );

  // 6-7. At the max bid: the purchase is the bid plus each fee and tax once, and the fee lines add up to the fee total.
  const acq = r.acquisitionAtMaxBid;
  if (acq && r.maxBid !== null) {
    const fresh = acquisitionAt(input, s, r.maxBid);
    const parts = acq.bid + acq.fees.total + acq.brokerFee + acq.salesTax + acq.marineInsurance + acq.duty + acq.vat;
    add("acquisitionSum", [
      ...(acq.bid !== r.maxBid ? [`the purchase is worked at ${acq.bid}, not at the max bid ${r.maxBid}`] : []),
      ...(parts !== acq.total ? [`bid, fees and taxes add to ${parts}, the purchase total is ${acq.total}`] : []),
      ...(fresh.total !== acq.total ? [`the purchase total is ${acq.total}, recomputing it gives ${fresh.total}`] : []),
    ]);
    const lines = sum(acq.fees.lines.map((l) => l.amount));
    const labels = acq.fees.lines.map((l) => l.label);
    add("feesOnce", [
      ...(lines !== acq.fees.total ? [`fee lines add to ${lines}, the fee total is ${acq.fees.total}`] : []),
      ...(new Set(labels).size !== labels.length ? ["a fee appears twice in the list"] : []),
    ]);
    add(
      "salesTax",
      acq.salesTax === applyBps(acq.bid, s.salesTaxBps)
        ? []
        : [`sales tax is ${acq.salesTax}, ${s.salesTaxBps / 100}% of ${acq.bid} is ${applyBps(acq.bid, s.salesTaxBps)}`],
    );
  } else {
    // no bid reaches the target: nothing is bought, so there is no purchase to reconcile
    add("acquisitionSum", []);
    add("feesOnce", []);
    add("salesTax", []);
  }

  // 8-10. Total investment is the purchase plus every other cost, profit is resale minus that, ROI divides by it.
  add(
    "investmentSum",
    each((k) => {
      const sc = r.scenarios[k];
      if (sc.totalCostAtMaxBid === null) return acq === null ? null : `${k}: no total investment although there is a max bid`;
      const total = (acq?.total ?? 0) + sc.nonAcquisitionCosts;
      return total === sc.totalCostAtMaxBid ? null : `${k}: purchase plus costs is ${total}, the total investment is ${sc.totalCostAtMaxBid}`;
    }),
  );
  add(
    "profit",
    each((k) => {
      const sc = r.scenarios[k];
      if (sc.profitAtMaxBid === null || sc.totalCostAtMaxBid === null) return null;
      const profit = sc.resale - sc.totalCostAtMaxBid;
      return profit === sc.profitAtMaxBid ? null : `${k}: resale minus investment is ${profit}, the profit is ${sc.profitAtMaxBid}`;
    }),
  );
  add(
    "roi",
    each((k) => {
      const sc = r.scenarios[k];
      if (sc.profitAtMaxBid === null || sc.totalCostAtMaxBid === null) return null;
      const roi = ratioBps(sc.profitAtMaxBid, sc.totalCostAtMaxBid);
      return roi === sc.roiAtMaxBidBps ? null : `${k}: profit over the total investment is ${roi} bps, the ROI is ${sc.roiAtMaxBidBps}`;
    }),
  );

  // 11-13. Each bid is the largest one that meets its definition: it meets it, and one increment more does not.
  const ceiling = Math.max(0, r.scenarios.best.resale);
  const profitAt = (key: ScenarioKey, bid: number) => r.scenarios[key].resale - acquisitionAt(input, s, bid).total - r.scenarios[key].nonAcquisitionCosts;
  const largest = (name: string, bid: number | null, key: ScenarioKey, floor: number): string[] => {
    if (bid === null) return profitAt(key, 0) >= floor ? [`${name} is missing although a $0 bid already meets it`] : [];
    const problems: string[] = [];
    if (bid % s.bidIncrement !== 0) problems.push(`${name} ${bid} is not a multiple of the $${s.bidIncrement} increment`);
    if (profitAt(key, bid) < floor) problems.push(`${name} ${bid} does not meet its target (${key} profit ${profitAt(key, bid)}, needs ${floor})`);
    const next = bid + s.bidIncrement;
    if (next <= ceiling && profitAt(key, next) >= floor) problems.push(`${name} ${bid} is too low: ${next} still meets its target`);
    return problems;
  };
  add("maxBid", [
    ...largest("the max bid", r.maxBid, "expected", r.targetProfit),
    ...(r.targetProfit !== Math.max(applyBps(r.scenarios.expected.resale, s.targetProfitBps), s.targetProfitMin)
      ? [`the target profit is ${r.targetProfit}, the settings give ${Math.max(applyBps(r.scenarios.expected.resale, s.targetProfitBps), s.targetProfitMin)}`]
      : []),
  ]);
  add("comfortBid", largest("the comfort bid", r.comfortBid, "worst", 0));
  add("breakEvenBid", largest("the break-even bid", r.breakEvenBid, "expected", 0));
  add("bidOrder", [
    ...(r.maxBid !== null && r.breakEvenBid !== null && r.maxBid > r.breakEvenBid
      ? [`the max bid ${r.maxBid} is above the break-even bid ${r.breakEvenBid}`]
      : []),
    ...(r.comfortBid !== null && r.breakEvenBid !== null && r.comfortBid > r.breakEvenBid
      ? [`the comfort bid ${r.comfortBid} is above the break-even bid ${r.breakEvenBid}`]
      : []),
    ...(r.maxBid !== null && r.breakEvenBid === null ? ["there is a max bid but no break-even bid"] : []),
  ]);

  // 14. The waterfall's rows add up to its own profit line, and that line is the expected profit.
  const rows = r.waterfall.slice(0, -1);
  const last = r.waterfall[r.waterfall.length - 1];
  const expectedProfit = r.scenarios.expected.profitAtMaxBid ?? profitAt("expected", 0);
  add("waterfall", [
    ...(last && sum(rows.map((x) => x.amount)) !== last.amount
      ? [`waterfall rows add to ${sum(rows.map((x) => x.amount))}, its profit line is ${last.amount}`]
      : []),
    ...(last && last.amount !== expectedProfit ? [`the waterfall's profit ${last.amount} differs from the expected profit ${expectedProfit}`] : []),
  ]);

  // 15. The scenarios are in order: the best case sells for more and repairs for less than the expected case, which beats the worst.
  const { best, expected, worst } = r.scenarios;
  add("scenarioOrder", [
    ...(best.resale < expected.resale || expected.resale < worst.resale
      ? [`resale is not best ≥ expected ≥ worst (${best.resale}, ${expected.resale}, ${worst.resale})`]
      : []),
    ...(best.repair > expected.repair || expected.repair > worst.repair
      ? [`repairs are not best ≤ expected ≤ worst (${best.repair}, ${expected.repair}, ${worst.repair})`]
      : []),
  ]);

  const failed = checks.filter((c) => !c.ok);
  return { ok: failed.length === 0, checks, failed };
}
