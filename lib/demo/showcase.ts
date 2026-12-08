import type { ShowcaseCar, ShowcaseData } from "@/components/marketing/showcase";
import { bodyOf } from "@/lib/analysis/visual";
import type { Translator } from "@/lib/i18n/translate";
import { HERO_LOOK, SCRATCHED_LOOK } from "@/lib/vehicle/looks";

import { runDemoFixtureOffline } from "./offline";

/**
 * The cars of the landing and sign-in card, in the order they take turns, each with the sample lot whose numbers it shows.
 * Every lot goes through the real calculation, so each car has its own verdict, bid limit, score and damage; the Audi A3 is the
 * reference case that matches the sample report below the hero. A car is in the card only if its photo is the same kind of car as
 * the lot's name (a Tesla for the Model 3, the red Audi for the RS6): the sample lots without a matching photo (the Camry, the
 * F-150, the Civic) stay out rather than carry the name of a car that is not the one on the screen.
 */
const SHOWCASE_CARS: { fixture: string; src: string }[] = [
  { fixture: "audi-a3", src: HERO_LOOK.src },
  { fixture: "model3-side", src: "/cars/suv-tesla.webp" },
  { fixture: "rs6-doors", src: SCRATCHED_LOOK.src },
];

/** "RS6 AVANT" → "RS6 Avant", "MODEL 3" → "Model 3": words with a digit are model codes and stay as they are. */
function titleCase(text: string | null): string {
  return (text ?? "")
    .split(" ")
    .map((w) => (/\d/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(" ");
}

function showcaseCar(t: Translator, now: Date, fixture: string, src: string): ShowcaseCar {
  const { fx, listing, calc } = runDemoFixtureOffline(fixture, now);
  return {
    src,
    title: [listing.year, titleCase(listing.make), titleCase(listing.model)].filter(Boolean).join(" "),
    source: t(`domain.source.${listing.source}`),
    verdict: calc.verdict,
    maxBid: calc.maxBid,
    score: calc.dealScore,
    repair: calc.scenarios.expected.repair,
    zones: fx.damage.impact_zones.map((z) => ({ zone: z.zone, severity: z.severity })),
    body: bodyOf(listing, fx.vehicle),
  };
}

/** The sample lots' real numbers, one per car, shaped for the marketing showcase. */
export function demoShowcase(t: Translator, now: Date = new Date()): ShowcaseData {
  return { cars: SHOWCASE_CARS.map((c) => showcaseCar(t, now, c.fixture, c.src)) };
}
