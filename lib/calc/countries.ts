/**
 * The same car, landed in each export country. For every country with an import profile this works
 * out what it costs to buy the car at one bid, get it there, clear customs, register it and repair
 * it, and from that the price a clean copy of the car must fetch there for the buyer to reach the
 * profit target. Pure and isomorphic, like the rest of lib/calc.
 *
 * What it does not know is what the car sells for in a country other than the one the report was
 * researched for, so it never invents a profit for those: it says what the price has to be.
 */
import { applyBps, ratioBps, sum } from "./money";
import { acquisitionAt, computeLogistics, computeRepair } from "./calculator";
import { buildCalc, type AnalysisBase, type Assumptions, type ExportProfileData } from "./build";

export interface CountryOption {
  profile: ExportProfileData;
  /** Road miles from the lot to this profile's departure port. */
  milesToPort: number;
}

export interface CountryLanded {
  profileId: string;
  countryCode: string;
  name: string;
  currency: string;
  isPlaceholder: boolean;
  /** The country the report was researched for. */
  selected: boolean;
  dutyBps: number;
  vatBps: number;
  vatRecoverable: boolean;
  /** The hammer price the costs are worked out at. */
  bid: number;
  breakdown: {
    /** Bid, auction fees, broker fee and any US sales tax. */
    auction: number;
    /** US inland to port, loading, ocean freight and marine insurance. */
    freight: number;
    duty: number;
    /** Import VAT (zero for a buyer who can recover it). */
    vat: number;
    /** Port fees, customs clearance, registration, compliance and delivery. */
    destination: number;
    /** Expected-case repair, with contingency. */
    repair: number;
    /** Title and storage, holding cost and any extra costs. */
    other: number;
  };
  /** Everything it costs to have the car repaired and ready to sell there, before selling costs. */
  landedCost: number;
  /** The resale, in the report's terms (after the rebuilt value, VAT out for a VAT-registered buyer), that meets the profit target. */
  requiredResale: number | null;
  /** The same as the advertised price of a clean, undamaged copy in that country, VAT included, in dollars. */
  requiredClean: number | null;
  /** What the report researched a clean copy sells for there (selected country only), in dollars. */
  researchedClean: number | null;
  /** researchedClean against requiredClean, basis points: positive means room above the target. */
  marginBps: number | null;
}

function ceilDiv(a: number, b: number): number {
  return Math.floor((a + b - 1) / b);
}

/** One country per code: a shared profile wins over a buyer's own estimate, and the profile the report used wins over both. */
export function pickCountryOptions(all: readonly (CountryOption & { shared: boolean })[], usedProfileId: string | null): CountryOption[] {
  const byCountry = new Map<string, CountryOption & { shared: boolean }>();
  for (const o of all) {
    const key = o.profile.countryCode;
    const have = byCountry.get(key);
    const better =
      !have || (o.profile.id === usedProfileId && have.profile.id !== usedProfileId) || (have.profile.id !== usedProfileId && o.shared && !have.shared);
    if (better) byCountry.set(key, o);
  }
  return [...byCountry.values()].map(({ profile, milesToPort }) => ({ profile, milesToPort }));
}

export function compareCountries(base: AnalysisBase, a: Assumptions, options: readonly CountryOption[], bid: number): CountryLanded[] {
  const usedId = base.exportProfile?.id ?? null;
  const out: CountryLanded[] = [];
  for (const { profile, milesToPort } of options) {
    const selected = profile.id === usedId;
    const { input, settings } = buildCalc({ ...base, exportProfile: profile, milesToPort }, { ...a, exitStrategy: "EXPORT", destinationResaleOverride: null });
    const acq = acquisitionAt(input, settings, bid);
    const ec = input.exportCosts!;
    const sc = input.scenarios.expected;
    const repair = computeRepair(sc.repair, settings).total;
    const other =
      settings.titleRegInspection +
      settings.storageDays * settings.storagePerDay +
      sc.holdingDays * settings.holdingCostPerDay +
      sum(input.extraFixedCosts.map((c) => c.amount));
    const breakdown = {
      auction: acq.bid + acq.fees.total + acq.brokerFee + acq.salesTax,
      freight: ec.inlandToPort + ec.portAndLoading + ec.oceanFreight + acq.marineInsurance,
      duty: acq.duty,
      vat: acq.vat,
      destination: ec.destinationPortFees + ec.customsBrokerFee + ec.registrationTax + ec.complianceConversion + ec.deliveryFromPort,
      repair,
      other,
    };
    const landedCost = sum(Object.values(breakdown));
    if (landedCost !== acq.total + computeLogistics(input, settings) + repair + other) throw new Error("landed cost does not add up");

    // resale − selling costs − landed ≥ target, where selling = bps × resale + fixed and target = max(bps × resale, minimum)
    const sellBps = settings.sellingCostBps;
    const costs = landedCost + settings.sellingCostFixed;
    const room = 10000 - sellBps - settings.targetProfitBps;
    const byPercent = room > 0 ? ceilDiv(costs * 10000, room) : null;
    const byMinimum = 10000 - sellBps > 0 ? ceilDiv((costs + settings.targetProfitMin) * 10000, 10000 - sellBps) : null;
    const requiredResale = byPercent === null || byMinimum === null ? null : Math.max(byPercent, byMinimum);

    // back from resale to the advertised price of a clean car: undo the rebuilt value, then put VAT back if it was taken out
    let requiredClean: number | null = null;
    if (requiredResale !== null && a.rebuiltFactorBps > 0) {
      const net = ceilDiv(requiredResale * 10000, a.rebuiltFactorBps);
      requiredClean = a.vatRecoverable ? applyBps(net, 10000 + profile.vatBps) : net;
    }
    const researchedClean = selected ? (base.destinationClean?.gross.expected ?? null) : null;
    out.push({
      profileId: profile.id,
      countryCode: profile.countryCode,
      name: profile.name,
      currency: profile.currency,
      isPlaceholder: profile.isPlaceholder,
      selected,
      dutyBps: profile.dutyBps,
      vatBps: profile.vatBps,
      vatRecoverable: a.vatRecoverable,
      bid,
      breakdown,
      landedCost,
      requiredResale,
      requiredClean,
      researchedClean,
      marginBps: researchedClean !== null && requiredClean !== null && requiredClean > 0 ? ratioBps(researchedClean - requiredClean, requiredClean) : null,
    });
  }
  return out.sort((x, y) => x.landedCost - y.landedCost);
}
