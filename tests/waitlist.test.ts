import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/**
 * The waitlist: what switches it on, what joining stores, and what stays closed while it is on. The switch itself is one row for the
 * whole site, so it is mocked here (other test files create accounts at the same time); the browser test drives the real one.
 */
const dbUp = await canConnect();
loadEnv();

const state = vi.hoisted(() => {
  // before anything reads the environment: it is read once and kept
  process.env.ADMIN_EMAILS = "waitlist-owner@example.test";
  return { on: true, user: null as unknown };
});
vi.mock("@/lib/waitlist", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/waitlist")>()),
  waitlistOn: vi.fn(async () => state.on),
}));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => state.user),
}));

const asUser = (id: string, role: "USER" | "ADMIN") => ({
  id,
  email: `${id}@example.test`,
  name: null,
  role,
  plan: "FREE",
  creditsRemaining: 3,
  isDemo: false,
  consented: true,
});
const request = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, {
    method: "POST",
    // its own address per call, so the per-address limit never counts one call against another
    headers: { "content-type": "application/json", "x-forwarded-for": uid("ip") },
    body: JSON.stringify(body),
  });

describe("what switches the waitlist on", () => {
  it("is the admin's switch first, then WAITLIST_MODE, then whether this is the live site", async () => {
    const { resolveWaitlist } = await vi.importActual<typeof import("@/lib/waitlist")>("@/lib/waitlist");
    expect(resolveWaitlist(null, {})).toBe(false);
    expect(resolveWaitlist(null, { VERCEL_ENV: "preview" })).toBe(false);
    expect(resolveWaitlist(null, { VERCEL_ENV: "production" })).toBe(true);
    expect(resolveWaitlist(null, { VERCEL_ENV: "production", WAITLIST_MODE: "false" })).toBe(false);
    expect(resolveWaitlist(null, { WAITLIST_MODE: "true" })).toBe(true);
    expect(resolveWaitlist("off", { VERCEL_ENV: "production", WAITLIST_MODE: "true" })).toBe(false);
    expect(resolveWaitlist("on", {})).toBe(true);
  });
});

describe.skipIf(!dbUp)("the waitlist", () => {
  const address = `${uid("Wait.List")}@Example.test`;
  const robot = `${uid("robot")}@example.test`;
  const formula = `=${uid("sum")}@example.test`;
  const stranger = uid("stranger");
  const owner = uid("owner");
  const member = uid("member");
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let join: (req: Request) => Promise<Response>;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    ({ POST: join } = await import("@/app/api/waitlist/route"));
    await prisma.user.create({ data: { id: member, email: `${member}@example.test`, settings: { create: {} } } });
  });

  afterAll(async () => {
    await prisma.waitlistEntry.deleteMany({ where: { email: { in: [address.toLowerCase(), robot, formula] } } });
    await prisma.user.deleteMany({ where: { id: { in: [stranger, owner, member] } } });
  });

  it("keeps an address once, lower-cased, and answers the same the second time", async () => {
    for (let i = 0; i < 2; i++) {
      const res = await join(request("/api/waitlist", { email: `  ${address} `, locale: "lt" }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    const rows = await prisma.waitlistEntry.findMany({ where: { email: address.toLowerCase() } });
    expect(rows.map((r) => r.locale)).toEqual(["lt"]);
  });

  it("refuses what is not an email address, and keeps nothing a form-filling robot sends", async () => {
    expect((await join(request("/api/waitlist", { email: "not-an-address" }))).status).toBe(400);
    expect((await join(request("/api/waitlist", { email: robot, website: "http://spam.example" }))).status).toBe(200);
    expect(await prisma.waitlistEntry.count({ where: { email: robot } })).toBe(0);
  });

  it("makes no new account while it is on, but lets the admins and existing accounts through", async () => {
    const { ensureUser } = await import("@/lib/auth/session");
    expect(await ensureUser(stranger, `${stranger}@example.test`, null)).toBe(false);
    expect(await prisma.user.count({ where: { id: stranger } })).toBe(0);

    await prisma.user.deleteMany({ where: { email: "waitlist-owner@example.test" } });
    expect(await ensureUser(owner, "waitlist-owner@example.test", null)).toBe(true);
    expect(await ensureUser(member, `${member}@example.test`, "Member")).toBe(true);

    state.on = false;
    expect(await ensureUser(stranger, `${stranger}@example.test`, null)).toBe(true);
    state.on = true;
  });

  it("sells nothing while it is on", async () => {
    const { POST: checkout } = await import("@/app/api/stripe/checkout/route");
    state.user = asUser(member, "USER");
    const res = await checkout(request("/api/stripe/checkout", { item: "PACK_5" }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toContain("paused");
  });

  it("gives the list only to an admin, with nothing a spreadsheet would run", async () => {
    const { GET } = await import("@/app/api/admin/waitlist/route");
    await prisma.waitlistEntry.create({ data: { email: formula } });
    state.user = asUser(member, "USER");
    expect((await GET()).status).toBe(403);
    state.user = asUser(owner, "ADMIN");
    const csv = await (await GET()).text();
    expect(csv.split("\r\n")[0]).toBe("email,language,joined");
    expect(csv).toContain(`"${address.toLowerCase()}","lt",`);
    expect(csv).toContain(`"'${formula}"`);
  });
});
