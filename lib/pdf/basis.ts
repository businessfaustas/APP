/**
 * What the expected resale in the PDF is made of, in one sentence: the clean-title market value the report used (the buyer's own
 * figure when they set one), times the rebuilt-title percentage. Pure and read from the inputs the engine was given, so the line
 * can never disagree with the numbers next to it.
 */
import type { Assumptions, AnalysisBase } from "@/lib/calc/build";
import type { CalcInput, CalcSettings } from "@/lib/calc/types";

export type ResaleBasis =
  | {
      /** US resale, or an export with no destination prices: the clean-title market value times the rebuilt-title percentage. */
      kind: "clean";
      cleanValue: number;
      cleanSetByBuyer: boolean;
      rebuiltBps: number;
      resale: number;
    }
  | {
      /** An export priced from the destination market. `adGross` is the clean-title ad price there (VAT included) when it is known. */
      kind: "destination";
      adGross: number | null;
      vatRemoved: boolean;
      resaleSetByBuyer: boolean;
      rebuiltBps: number;
      resale: number;
    };

export function resaleBasis(
  built: { input: CalcInput; settings: CalcSettings },
  assumptions: Pick<Assumptions, "mvCleanOverride" | "destinationResaleOverride" | "vatRecoverable">,
  destinationClean: AnalysisBase["destinationClean"] | undefined,
  resale: number,
): ResaleBasis | null {
  const expected = built.input.scenarios.expected;
  const rebuiltBps = built.settings.rebuiltFactorBps;
  if (built.settings.exitStrategy === "EXPORT" && expected.destinationResale !== undefined) {
    return {
      kind: "destination",
      adGross: destinationClean && destinationClean.gross.expected > 0 ? destinationClean.gross.expected : null,
      vatRemoved: assumptions.vatRecoverable,
      resaleSetByBuyer: assumptions.destinationResaleOverride !== null,
      rebuiltBps,
      resale,
    };
  }
  if (!(expected.mvClean > 0)) return null; // no market value at all: nothing honest to say about its basis
  return { kind: "clean", cleanValue: expected.mvClean, cleanSetByBuyer: assumptions.mvCleanOverride !== null, rebuiltBps, resale };
}

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const percent = (bps: number) => `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;

/** The sentence under the first page's numbers (plain ASCII: the PDF's built-in font has no multiplication sign for every viewer). */
export function resaleBasisText(b: ResaleBasis): string {
  if (b.kind === "clean") {
    return `Resale basis: clean-title market value ${money(b.cleanValue)}${b.cleanSetByBuyer ? " (set by you)" : ""} x ${percent(b.rebuiltBps)} rebuilt-title value = ${money(b.resale)} expected resale.`;
  }
  if (b.resaleSetByBuyer) {
    return `Resale basis: the destination-market resale you set, ${money(b.resale)}. The rebuilt-title value of ${percent(b.rebuiltBps)} is not applied to a figure you set yourself.`;
  }
  if (b.adGross !== null) {
    return `Resale basis: clean-title ad price in the destination market ${money(b.adGross)}${b.vatRemoved ? " (VAT taken out)" : ""} x ${percent(b.rebuiltBps)} rebuilt-title value = ${money(b.resale)} expected resale.`;
  }
  return `Resale basis: priced for the destination market, ${money(b.resale)} expected resale (rebuilt-title value ${percent(b.rebuiltBps)}).`;
}
