import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/**
 * The country a report is priced for: chosen when the analysis is started (or re-started), it replaces the saved resale market
 * for that one report and is stored in the report's settings snapshot. Needs a database (skipped when none is reachable).
 */
const dbUp = await canConnect();
loadEnv();

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => session.user),
}));
// the language comes from a cookie, which only exists inside a real request
vi.mock("@/lib/i18n/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/i18n/server")>()),
  getLocale: vi.fn(async () => "en"),
}));
// the workflow itself is not under test: starting it would call the AI and the market providers
vi.mock("@/lib/pipeline/trigger", () => ({ triggerAnalysis: vi.fn(async () => undefined) }));

const asUser = (id: string) => ({
  id,
  email: `${id}@example.test`,
  name: null,
  role: "USER",
  plan: "FREE",
  creditsRemaining: 50,
  isDemo: false,
  consented: true,
});
const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const VIN = "WAUZZZ8V5KA106598";

describe.skipIf(!dbUp)("pricing a report for a country", () => {
  const A = uid("mkt-a");
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let create: (req: Request) => Promise<Response>;
  let rerun: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
  let ltId = "";

  const snapshotOf = async (id: string) => {
    const a = await prisma.analysis.findUniqueOrThrow({ where: { id }, select: { settingsSnapshot: true } });
    return a.settingsSnapshot as { exitStrategy: string; exportProfileId: string | null; rebuiltFactorBps: number };
  };
  const start = async (vin: string, extra: Record<string, unknown>) => {
    const res = await create(post("/api/analyses", { input: vin, ...extra }));
    return { res, body: (await res.json()) as { id?: string; error?: string } };
  };

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    ({ POST: create } = await import("@/app/api/analyses/route"));
    ({ POST: rerun } = await import("@/app/api/analyses/[id]/rerun/route"));
    await prisma.user.create({ data: { id: A, email: `${A}@example.test`, creditsRemaining: 50, settings: { create: {} } } });
    session.user = asUser(A);
    const lt =
      (await prisma.exportProfile.findFirst({ where: { countryCode: "LT", ownerUserId: null } })) ??
      (await prisma.exportProfile.create({
        data: {
          name: "Lithuania (test)",
          countryCode: "LT",
          currency: "EUR",
          departurePortZip: "07114",
          inlandToPortCentsPerMile: 100,
          portAndLoading: 350,
          oceanFreight: 1450,
          marineInsuranceBps: 150,
          destinationPortFees: 450,
          customsBrokerFee: 250,
          dutyBps: 1000,
          vatBps: 2100,
          registrationTax: 300,
          complianceConversion: 450,
          deliveryFromPort: 150,
        },
      }));
    ltId = lt.id;
  });

  afterAll(async () => {
    if (prisma) await prisma.user.deleteMany({ where: { id: A } });
  });

  it("keeps the saved market when no country is given", async () => {
    const { res, body } = await start(VIN, {});
    expect(res.status).toBe(201);
    expect(await snapshotOf(body.id!)).toMatchObject({ exitStrategy: "RETAIL_REBUILT", exportProfileId: null, rebuiltFactorBps: 10_000 });
  });

  it("prices one report for Lithuania without changing the saved settings", async () => {
    const { res, body } = await start(VIN, { marketCountry: "LT" });
    expect(res.status).toBe(201);
    expect(await snapshotOf(body.id!)).toMatchObject({ exitStrategy: "EXPORT", exportProfileId: ltId, rebuiltFactorBps: 10_000 });
    const saved = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
    expect(saved.exitStrategy).toBe("RETAIL_REBUILT");
    expect(saved.exportProfileId).toBeNull();
  });

  it("prices the same car again for another country from the report", async () => {
    const first = await start(VIN, {});
    const res = await rerun(post(`/api/analyses/${first.body.id}/rerun`, { marketCountry: "LT" }), { params: Promise.resolve({ id: first.body.id! }) });
    const body = (await res.json()) as { id?: string };
    expect(res.status).toBe(201);
    expect(await snapshotOf(body.id!)).toMatchObject({ exitStrategy: "EXPORT", exportProfileId: ltId });
    // a re-run without a body keeps working
    const plain = await rerun(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: first.body.id! }) });
    expect(plain.status).toBe(201);
  });

  it("refuses a country that is not a country, and one we have no import costs for", async () => {
    const bad = await start(VIN, { marketCountry: "ZZ" });
    expect(bad.res.status).toBe(400);
    expect(bad.body.error).toMatch(/country/i);
    const none = await start(VIN, { marketCountry: "JP" });
    expect(none.res.status).toBe(400);
    expect(none.body.error).toMatch(/import costs/i);
  });

  it("lists the USA first and the countries that have import costs; the sign-up country is the default before the setup", async () => {
    const { defaultMarket, marketChoices } = await import("@/lib/analysis/marketCountry");
    const choices = await marketChoices(A);
    expect(choices[0]).toBe("US");
    expect(choices).toContain("LT");
    expect(await defaultMarket(A, choices)).toBe("US");
    await prisma.user.update({ where: { id: A }, data: { country: "LT" } });
    expect(await defaultMarket(A, choices)).toBe("LT");
    // after the setup, the saved resale market decides
    await prisma.userSettings.update({ where: { userId: A }, data: { onboardedAt: new Date() } });
    expect(await defaultMarket(A, choices)).toBe("US");
  });
});
