import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/**
 * One free trial per person: the first account to use a phone number and an email address gets the free reports, and nobody
 * gets them again with the same number or the same inbox, not with another account, not with a Gmail alias, not after deleting
 * the first account. Needs a database (skipped when none is reachable).
 */
const dbUp = await canConnect();
loadEnv();

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => session.user),
}));

describe.skipIf(!dbUp)("the free-trial guard", () => {
  const made: string[] = [];
  /** A phone number that no other test or earlier run used. */
  const phone = () => `+3706${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const email = (tag: string) => `${uid(tag)}@example.test`;

  async function db() {
    return (await import("@/lib/db/prisma")).prisma;
  }
  async function signUp(opts: { email: string; phone: string | null }) {
    const { ensureUser } = await import("@/lib/auth/session");
    const prisma = await db();
    const id = uid("trial");
    made.push(id);
    await ensureUser(id, opts.email, "Test User", undefined, opts.phone, "LT");
    const row = await prisma.user.findUniqueOrThrow({ where: { id }, include: { ledger: true } });
    return { id, row };
  }

  beforeEach(() => {
    session.user = null;
  });
  afterAll(async () => {
    const prisma = await db();
    await prisma.trialClaim.deleteMany({ where: { userId: { in: made } } });
    await prisma.user.deleteMany({ where: { id: { in: made } } });
  });

  it("gives the first account its 3 free reports and records the claims", async () => {
    const prisma = await db();
    const a = await signUp({ email: email("first"), phone: phone() });
    expect(a.row.trialStatus).toBe("GRANTED");
    expect(a.row.creditsRemaining).toBe(3);
    expect(a.row.ledger.map((l) => l.reason)).toEqual(["SIGNUP"]);
    expect(await prisma.trialClaim.count({ where: { userId: a.id } })).toBe(2);
  });

  it("gives nothing to a second account with the same phone number and another email", async () => {
    const number = phone();
    await signUp({ email: email("one"), phone: number });
    const second = await signUp({ email: email("two"), phone: number });
    expect(second.row.trialStatus).toBe("USED");
    expect(second.row.creditsRemaining).toBe(0);
    expect(second.row.ledger).toHaveLength(0);
  });

  it("gives nothing to a second account with the same inbox written another way (Gmail dots and + tags)", async () => {
    const stem = `jo${uid("g").replace(/\W/g, "")}`;
    await signUp({ email: `${stem}@gmail.com`, phone: phone() });
    const dotted = await signUp({ email: `${stem.slice(0, 3)}.${stem.slice(3)}+again@googlemail.com`, phone: phone() });
    expect(dotted.row.trialStatus).toBe("USED");
    expect(dotted.row.creditsRemaining).toBe(0);
  });

  it("remembers the number after the account is deleted: no second trial, but signing up again is allowed", async () => {
    const { inUse } = await import("@/lib/auth/trial");
    const prisma = await db();
    const number = phone();
    const mail = email("gone");
    const first = await signUp({ email: mail, phone: number });
    expect((await inUse(email("other"), number)).phone, "while the account exists").toBe(true);

    await prisma.user.delete({ where: { id: first.id } });
    expect((await inUse(email("other"), number)).phone, "after it is deleted, a new account may use the number").toBe(false);
    const back = await signUp({ email: mail, phone: number });
    expect(back.row.trialStatus).toBe("USED");
    expect(back.row.creditsRemaining).toBe(0);
  });

  it("answers the sign-up check for a phone number and an email that are taken, and for ones that are not", async () => {
    const { inUse } = await import("@/lib/auth/trial");
    const number = phone();
    const stem = `ch${uid("c").replace(/\W/g, "")}`;
    await signUp({ email: `${stem}@gmail.com`, phone: number });
    expect(await inUse(`${stem.slice(0, 2)}.${stem.slice(2)}@gmail.com`, number)).toEqual({ phone: true, email: true });
    expect(await inUse(email("fresh"), phone())).toEqual({ phone: false, email: false });
    expect(await inUse(`${stem}@gmail.com`, phone())).toEqual({ phone: false, email: true });
  });

  it("holds back the free reports from an account with no phone number (Google sign-in) until it adds one", async () => {
    const { POST } = await import("@/app/api/account/phone/route");
    const prisma = await db();
    const g = await signUp({ email: email("google"), phone: null });
    expect(g.row.trialStatus).toBe("NEEDS_PHONE");
    expect(g.row.creditsRemaining).toBe(0);

    const number = phone();
    session.user = {
      id: g.id,
      email: g.row.email,
      name: null,
      role: "USER",
      plan: "FREE",
      creditsRemaining: 0,
      isDemo: false,
      consented: true,
      trialStatus: "NEEDS_PHONE",
    };
    const post = (body: unknown) =>
      POST(new Request("http://localhost/api/account/phone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    expect((await post({ phone: "12" })).status).toBe(400);
    expect((await post({ phone: number })).status).toBe(200);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: g.id } });
    expect(after).toMatchObject({ trialStatus: "GRANTED", creditsRemaining: 3, phone: number });
    expect(await prisma.creditLedger.count({ where: { userId: g.id, reason: "SIGNUP" } })).toBe(1);

    session.user = { ...(session.user as object), trialStatus: "GRANTED" };
    expect((await post({ phone: phone() })).status, "a second try changes nothing").toBe(409);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: g.id } })).creditsRemaining).toBe(3);
  });

  it("refuses to attach a phone number that another account has, and keeps the account without free reports when it was used before", async () => {
    const { POST } = await import("@/app/api/account/phone/route");
    const prisma = await db();
    const number = phone();
    await signUp({ email: email("holder"), phone: number });
    const g = await signUp({ email: email("google2"), phone: null });
    session.user = {
      id: g.id,
      email: g.row.email,
      name: null,
      role: "USER",
      plan: "FREE",
      creditsRemaining: 0,
      isDemo: false,
      consented: true,
      trialStatus: "NEEDS_PHONE",
    };
    const res = await POST(
      new Request("http://localhost/api/account/phone", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: number }),
      }),
    );
    expect(res.status).toBe(409);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({ trialStatus: "NEEDS_PHONE", creditsRemaining: 0, phone: null });
  });

  it("gives an account without free reports no monthly top-up either", async () => {
    const { ensureMonthlyCredits } = await import("@/lib/billing/credits");
    const prisma = await db();
    const number = phone();
    await signUp({ email: email("a"), phone: number });
    const used = await signUp({ email: email("b"), phone: number });
    const old = new Date(Date.now() - 40 * 24 * 3600 * 1000);
    await prisma.user.update({ where: { id: used.id }, data: { creditsResetAt: old } });
    await ensureMonthlyCredits(used.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: used.id } })).creditsRemaining).toBe(0);

    // a granted account still gets its monthly top-up
    const fine = await signUp({ email: email("c"), phone: phone() });
    await prisma.user.update({ where: { id: fine.id }, data: { creditsRemaining: 0, creditsResetAt: old } });
    await ensureMonthlyCredits(fine.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: fine.id } })).creditsRemaining).toBe(3);
  });

  it("keeps the shared demo account out of it", async () => {
    const { ensureUser } = await import("@/lib/auth/session");
    const { DEMO_USER } = await import("@/lib/config/demo");
    const prisma = await db();
    await ensureUser(DEMO_USER.id, DEMO_USER.email, DEMO_USER.name, "ADMIN");
    const demo = await prisma.user.findUniqueOrThrow({ where: { id: DEMO_USER.id } });
    expect(demo.trialStatus).toBe("GRANTED");
    expect(await prisma.trialClaim.count({ where: { userId: DEMO_USER.id } })).toBe(0);
  });

  it("the pre-sign-up check answers yes or no and nothing else, and refuses nonsense", async () => {
    const { POST } = await import("@/app/api/auth/trial-check/route");
    const number = phone();
    await signUp({ email: email("route"), phone: number });
    const post = (body: unknown) =>
      POST(
        new Request("http://localhost/api/auth/trial-check", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
          body: JSON.stringify(body),
        }),
      );
    const taken = await post({ email: email("new"), phone: number });
    expect(taken.status).toBe(200);
    expect(await taken.json()).toEqual({ phoneTaken: true, emailTaken: false });
    expect(await (await post({ email: email("new2"), phone: phone() })).json()).toEqual({ phoneTaken: false, emailTaken: false });
    expect((await post({ email: "nope", phone: number })).status).toBe(400);
    expect((await post({ email: email("x"), phone: "123" })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });
});
