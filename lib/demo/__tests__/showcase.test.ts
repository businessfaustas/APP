import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { getMessages } from "@/lib/i18n/messages";
import { createTranslator } from "@/lib/i18n/translate";
import { lookFor } from "@/lib/vehicle/looks";

import { DEMO_FIXTURES } from "../fixtures";
import { runDemoFixtureOffline } from "../offline";
import { demoShowcase } from "../showcase";
import { SHOWCASE_ONLY_FIXTURES } from "../showcaseLots";

const t = createTranslator("en", getMessages("en"), getMessages("en"));
const NOW = new Date("2026-12-08T12:00:00Z");

describe("the landing card's cars", () => {
  const { cars } = demoShowcase(t, NOW);

  it("starts on the Audi A3, the reference case of the sample report", () => {
    expect(cars[0]).toMatchObject({
      src: "/cars/sedan-wrecked.webp",
      title: "2019 Audi A3",
      source: "Copart",
      verdict: "GO",
      maxBid: 3100,
      score: 73,
      repair: 4865,
    });
  });

  it("gives every car its own name, bid limit, score and damage, so nothing repeats when the car changes", () => {
    expect(cars.length).toBeGreaterThanOrEqual(3);
    for (const key of ["src", "title", "maxBid", "score", "repair"] as const) expect(new Set(cars.map((c) => c[key])).size, key).toBe(cars.length);
    expect(new Set(cars.map((c) => JSON.stringify(c.zones))).size).toBe(cars.length);
  });

  it("alternates the verdicts, so two cars in a row do not look alike", () => {
    for (let i = 1; i < cars.length; i++) expect(cars[i]!.verdict, `${cars[i - 1]!.title} then ${cars[i]!.title}`).not.toBe(cars[i - 1]!.verdict);
  });

  it("uses photos that exist and are known to the car list", () => {
    for (const c of cars) {
      expect(lookFor(c.src), c.src).not.toBeNull();
      expect(existsSync(join(process.cwd(), "public", c.src)), c.src).toBe(true);
    }
    expect(cars.some((c) => c.src === "/cars/coupe.webp")).toBe(false);
  });

  it("takes every number from the real calculation of a sample lot", () => {
    const rs6 = cars.find((c) => c.title === "2016 Audi RS6 Avant")!;
    const { calc } = runDemoFixtureOffline("rs6-doors", NOW);
    expect(rs6).toMatchObject({ maxBid: calc.maxBid, score: calc.dealScore, repair: calc.scenarios.expected.repair, verdict: calc.verdict });
    expect(rs6.maxBid).toBeGreaterThan(10_000);
  });
});

describe("showcase-only sample lots", () => {
  it("are kept out of demo mode: not listed, not found by lot number or VIN", () => {
    for (const fx of SHOWCASE_ONLY_FIXTURES) {
      expect(
        DEMO_FIXTURES.some((d) => d.id === fx.id || d.lotNumber === fx.lotNumber || d.vehicle.vin === fx.vehicle.vin),
        fx.id,
      ).toBe(false);
    }
  });
});
