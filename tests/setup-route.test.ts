import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/** The one-time setup: three answers become saved settings, for the signed-in user only. Needs a database (skipped when none is reachable). */
const dbUp = await canConnect();
loadEnv();

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => session.user),
}));

const asUser = (id: string) => ({
  id,
  email: `${id}@example.test`,
  name: null,
  role: "USER",
  plan: "FREE",
  creditsRemaining: 3,
  isDemo: false,
  consented: true,
});
const post = (body: unknown) =>
  new Request("http://localhost/api/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe.skipIf(!dbUp)("POST /api/setup", () => {
  const A = uid("setup-a");
  const B = uid("setup-b");
  const C = uid("setup-c");
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let POST: (req: Request) => Promise<Response>;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    ({ POST } = await import("@/app/api/setup/route"));
    for (const id of [A, B, C]) await prisma.user.create({ data: { id, email: `${id}@example.test`, settings: { create: {} } } });
    // the export profiles come from the seed; make sure Lithuania exists even on a database that was not seeded
    if (!(await prisma.exportProfile.findFirst({ where: { countryCode: "LT" } })))
      await prisma.exportProfile.create({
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
      });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B, C] } } }); // their own estimated profiles go with them
    await prisma.$disconnect();
  });

  it("refuses someone who is not signed in", async () => {
    session.user = null;
    expect((await POST(post({ resale: { kind: "US", homeZip: "60601" }, hasLicence: true }))).status).toBe(401);
  });

  it("saves an export setup for the signed-in user, marks it done, and touches nobody else", async () => {
    session.user = asUser(A);
    const res = await POST(post({ resale: { kind: "EXPORT", country: "LT" }, hasVatNumber: true, hasLicence: false, brokerFee: 450 }));
    expect(res.status).toBe(200);
    const mine = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
    const lt = await prisma.exportProfile.findFirstOrThrow({ where: { countryCode: "LT" } });
    expect(mine).toMatchObject({
      exitStrategy: "EXPORT",
      exportProfileId: lt.id,
      vatRecoverable: true,
      buyerType: "PUBLIC_VIA_BROKER",
      brokerFee: 450,
      rebuiltFactorBps: 10000,
    });
    expect(mine.onboardedAt).not.toBeNull();
    const other = await prisma.userSettings.findUniqueOrThrow({ where: { userId: B } });
    expect(other).toMatchObject({ exitStrategy: "RETAIL_REBUILT", exportProfileId: null, onboardedAt: null });
  });

  it("switches back to US retail with a ZIP, clearing the export profile", async () => {
    session.user = asUser(A);
    expect((await POST(post({ resale: { kind: "US", homeZip: "60601" }, hasLicence: true }))).status).toBe(200);
    expect(await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } })).toMatchObject({
      exitStrategy: "RETAIL_REBUILT",
      exportProfileId: null,
      vatRecoverable: false,
      homeZip: "60601",
      buyerType: "LICENSED_DEALER",
      rebuiltFactorBps: 10000,
    });
  });

  it("rejects a bad ZIP, an unknown country and a missing answer, and changes nothing", async () => {
    session.user = asUser(B);
    for (const body of [
      { resale: { kind: "US", homeZip: "ABC" }, hasLicence: true },
      { resale: { kind: "EXPORT", country: "FR" }, hasLicence: true },
      { resale: { kind: "EXPORT", country: "LT" } },
      { hasLicence: true },
    ])
      expect((await POST(post(body))).status).toBe(400);
    expect((await prisma.userSettings.findUniqueOrThrow({ where: { userId: B } })).onboardedAt).toBeNull();
  });

  describe('a country without a shared profile ("Don\'t see your country?")', () => {
    it("makes an estimated profile for that buyer alone, prefilled from what is known about the country", async () => {
      await prisma.exportProfile.deleteMany({ where: { countryCode: "ES", ownerUserId: null } }); // no shared Spain profile on this database
      session.user = asUser(A);
      const res = await POST(post({ resale: { kind: "CUSTOM", country: "ES" }, hasVatNumber: true, hasLicence: true }));
      expect(res.status).toBe(200);
      const mine = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
      const profile = await prisma.exportProfile.findUniqueOrThrow({ where: { id: mine.exportProfileId! } });
      expect(profile).toMatchObject({
        ownerUserId: A,
        countryCode: "ES",
        currency: "EUR",
        dutyBps: 1000,
        vatBps: 2100,
        oceanFreight: 1500,
        isPlaceholder: true,
      });
      expect(mine).toMatchObject({ exitStrategy: "EXPORT", vatRecoverable: true, rebuiltFactorBps: 10000 });
      expect(mine.onboardedAt).not.toBeNull();
    });

    it("uses the figures the buyer typed, and updates the same profile when the setup is run again", async () => {
      session.user = asUser(A);
      const before = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
      const res = await POST(post({ resale: { kind: "CUSTOM", country: "es", dutyBps: 650, vatBps: 1000, freight: 1900 }, hasLicence: true }));
      expect(res.status).toBe(200);
      const after = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
      expect(after.exportProfileId).toBe(before.exportProfileId);
      expect(await prisma.exportProfile.count({ where: { ownerUserId: A, countryCode: "ES" } })).toBe(1);
      expect(await prisma.exportProfile.findUniqueOrThrow({ where: { id: after.exportProfileId! } })).toMatchObject({
        dutyBps: 650,
        vatBps: 1000,
        oceanFreight: 1900,
      });
    });

    it("asks for the duty and VAT of a country we have no figures for, then saves them", async () => {
      session.user = asUser(B);
      const missing = await POST(post({ resale: { kind: "CUSTOM", country: "UA" }, hasLicence: true }));
      expect(missing.status).toBe(400);
      expect((await prisma.userSettings.findUniqueOrThrow({ where: { userId: B } })).onboardedAt).toBeNull();
      const ok = await POST(post({ resale: { kind: "CUSTOM", country: "UA", dutyBps: 500, vatBps: 2000 }, hasLicence: true }));
      expect(ok.status).toBe(200);
      const mine = await prisma.userSettings.findUniqueOrThrow({ where: { userId: B } });
      expect(await prisma.exportProfile.findUniqueOrThrow({ where: { id: mine.exportProfileId! } })).toMatchObject({
        ownerUserId: B,
        countryCode: "UA",
        currency: "USD",
        dutyBps: 500,
        vatBps: 2000,
      });
    });

    it("keeps one buyer's estimate out of everybody else's reach", async () => {
      // B's estimated Ukraine profile is not visible to, or selectable by, C
      const theirs = await prisma.exportProfile.findFirstOrThrow({ where: { ownerUserId: B, countryCode: "UA" } });
      session.user = asUser(C);
      const { PATCH } = await import("@/app/api/settings/route");
      const res = await PATCH(
        new Request("http://localhost/api/settings", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ exportProfileId: theirs.id }),
        }),
      );
      expect(res.status).toBe(200);
      expect((await prisma.userSettings.findUniqueOrThrow({ where: { userId: C } })).exportProfileId).toBeNull();
    });

    it("prefers a shared profile when the country has one", async () => {
      session.user = asUser(C);
      const lt = await prisma.exportProfile.findFirstOrThrow({ where: { countryCode: "LT", ownerUserId: null } });
      const res = await POST(post({ resale: { kind: "CUSTOM", country: "LT", dutyBps: 1, vatBps: 1 }, hasLicence: true }));
      expect(res.status).toBe(200);
      expect((await prisma.userSettings.findUniqueOrThrow({ where: { userId: C } })).exportProfileId).toBe(lt.id);
      expect(await prisma.exportProfile.count({ where: { ownerUserId: C } })).toBe(0);
    });

    it("rejects the USA, a made-up country and out-of-range figures", async () => {
      session.user = asUser(C);
      for (const resale of [
        { kind: "CUSTOM", country: "US" },
        { kind: "CUSTOM", country: "ZZ" },
        { kind: "CUSTOM", country: "ES", dutyBps: 20_000 },
        { kind: "CUSTOM", country: "ES", freight: 999_999 },
      ])
        expect((await POST(post({ resale, hasLicence: true }))).status).toBe(400);
    });
  });
});
