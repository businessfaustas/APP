import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { applyPurpose, isBuyPurpose, marginFor, MAX_CUSTOM_MARGIN_BPS, PERSONAL_MARGIN_BPS } from "@/lib/analysis/purpose";

import { canConnect, loadEnv, uid } from "./helpers/db";

const saved = { targetProfitBps: 1500, targetProfitMin: 2500, laborRate: 70 };

describe("the margin a purpose prices in", () => {
  it("keeps the buyer's own profit target for a resale", () => {
    expect(marginFor("RESELL", saved)).toEqual({ targetProfitBps: 1500, targetProfitMin: 2500 });
    expect(applyPurpose(saved, "RESELL")).toEqual({ ...saved, buyPurpose: "RESELL" });
  });

  it("asks only for a small saving, with no minimum in dollars, for a car kept", () => {
    expect(marginFor("PERSONAL", saved)).toEqual({ targetProfitBps: PERSONAL_MARGIN_BPS, targetProfitMin: 0 });
    expect(applyPurpose(saved, "PERSONAL")).toEqual({ ...saved, targetProfitBps: 500, targetProfitMin: 0, buyPurpose: "PERSONAL" });
  });

  it("uses the typed margin for Other, kept inside 0 to 40%", () => {
    expect(marginFor("CUSTOM", saved, 1000)).toEqual({ targetProfitBps: 1000, targetProfitMin: 0 });
    expect(marginFor("CUSTOM", saved, 0)).toEqual({ targetProfitBps: 0, targetProfitMin: 0 });
    expect(marginFor("CUSTOM", saved, 99_999).targetProfitBps).toBe(MAX_CUSTOM_MARGIN_BPS);
    expect(marginFor("CUSTOM", saved, -5).targetProfitBps).toBe(0);
    expect(marginFor("CUSTOM", saved, 1234.6).targetProfitBps).toBe(1235);
    expect(marginFor("CUSTOM", saved).targetProfitBps).toBe(1500);
  });

  it("recognises the three purposes only", () => {
    expect(["RESELL", "PERSONAL", "CUSTOM"].every(isBuyPurpose)).toBe(true);
    expect([null, undefined, "resell", "OTHER", 5].some(isBuyPurpose)).toBe(false);
  });
});

const dbUp = await canConnect();
loadEnv();

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => session.user),
}));
vi.mock("@/lib/i18n/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/i18n/server")>()),
  getLocale: vi.fn(async () => "en"),
}));
vi.mock("@/lib/pipeline/trigger", () => ({ triggerAnalysis: vi.fn(async () => undefined) }));

const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const patch = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const VIN = "WAUZZZ8V5KA106598";

/** The purpose is chosen when an analysis is started and stored in that report's settings snapshot (needs a database). */
describe.skipIf(!dbUp)("starting an analysis for a purpose", () => {
  const A = uid("purpose-a");
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let create: (req: Request) => Promise<Response>;
  let rerun: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
  let savePatch: (req: Request) => Promise<Response>;

  const snapshotOf = async (id: string) =>
    (await prisma.analysis.findUniqueOrThrow({ where: { id }, select: { settingsSnapshot: true } })).settingsSnapshot as {
      buyPurpose?: string;
      targetProfitBps: number;
      targetProfitMin: number;
    };
  const start = async (extra: Record<string, unknown>) => {
    const res = await create(post("/api/analyses", { input: VIN, ...extra }));
    return { res, body: (await res.json()) as { id?: string; error?: string } };
  };

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    ({ POST: create } = await import("@/app/api/analyses/route"));
    ({ POST: rerun } = await import("@/app/api/analyses/[id]/rerun/route"));
    ({ PATCH: savePatch } = await import("@/app/api/settings/route"));
    await prisma.user.create({ data: { id: A, email: `${A}@example.test`, creditsRemaining: 50, settings: { create: {} } } });
    session.user = { id: A, email: `${A}@example.test`, name: null, role: "USER", plan: "FREE", creditsRemaining: 50, isDemo: false, consented: true };
  });
  afterAll(async () => {
    if (prisma) await prisma.user.deleteMany({ where: { id: A } });
  });

  it("is a resale with the saved profit target when nothing is chosen", async () => {
    const { res, body } = await start({});
    expect(res.status).toBe(201);
    expect(await snapshotOf(body.id!)).toMatchObject({ buyPurpose: "RESELL", targetProfitBps: 1500, targetProfitMin: 2500 });
  });

  it("prices a car kept for oneself with a small saving, without touching the saved settings", async () => {
    const { res, body } = await start({ purpose: "PERSONAL" });
    expect(res.status).toBe(201);
    expect(await snapshotOf(body.id!)).toMatchObject({ buyPurpose: "PERSONAL", targetProfitBps: 500, targetProfitMin: 0 });
    const row = await prisma.userSettings.findUniqueOrThrow({ where: { userId: A } });
    expect(row).toMatchObject({ targetProfitBps: 1500, targetProfitMin: 2500, buyPurpose: "RESELL" });
  });

  it("uses the margin typed for Other, and refuses one that is out of range", async () => {
    const ok = await start({ purpose: "CUSTOM", marginBps: 800 });
    expect(await snapshotOf(ok.body.id!)).toMatchObject({ buyPurpose: "CUSTOM", targetProfitBps: 800, targetProfitMin: 0 });
    expect((await start({ purpose: "CUSTOM", marginBps: 5000 })).res.status).toBe(400);
    expect((await start({ purpose: "SOMETHING" })).res.status).toBe(400);
  });

  it("starts on the choice saved in Settings, and an explicit choice wins", async () => {
    expect((await savePatch(patch("/api/settings", { buyPurpose: "PERSONAL" }))).status).toBe(200);
    const saved = await start({});
    expect(await snapshotOf(saved.body.id!)).toMatchObject({ buyPurpose: "PERSONAL", targetProfitBps: 500, targetProfitMin: 0 });
    const resell = await start({ purpose: "RESELL" });
    expect(await snapshotOf(resell.body.id!)).toMatchObject({ buyPurpose: "RESELL", targetProfitBps: 1500, targetProfitMin: 2500 });
    // only the two real choices can be saved
    expect((await savePatch(patch("/api/settings", { buyPurpose: "CUSTOM" }))).status).toBe(400);
    await savePatch(patch("/api/settings", { buyPurpose: "RESELL" }));
  });

  it("keeps the purpose when the same car is priced again for another country", async () => {
    const first = await start({ purpose: "CUSTOM", marginBps: 1200 });
    const res = await rerun(post(`/api/analyses/${first.body.id}/rerun`, {}), { params: Promise.resolve({ id: first.body.id! }) });
    const again = (await res.json()) as { id?: string };
    expect(res.status).toBe(201);
    expect(await snapshotOf(again.id!)).toMatchObject({ buyPurpose: "CUSTOM", targetProfitBps: 1200, targetProfitMin: 0 });
    const kept = await start({ purpose: "PERSONAL" });
    const res2 = await rerun(post(`/api/analyses/${kept.body.id}/rerun`, {}), { params: Promise.resolve({ id: kept.body.id! }) });
    expect(await snapshotOf(((await res2.json()) as { id: string }).id)).toMatchObject({ buyPurpose: "PERSONAL", targetProfitBps: 500 });
  });
});
