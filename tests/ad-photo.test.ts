import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/**
 * The picture of a market ad is read from the ad's page when the report card is shown. The route must only ever fetch links that
 * are in the caller's own report, so it cannot be used to make the server fetch an address of someone's choosing.
 * Needs a database (skipped when none is reachable).
 */
const dbUp = await canConnect();
loadEnv();

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSessionUser: vi.fn(async () => session.user),
}));
const read = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("@/lib/providers/market/listingPhoto", () => ({ findListingPhoto: read.fn }));
const found = (photo: string | null, why: string | null = null) => ({ photo, via: photo ? "page" : null, why });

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
const AD = "https://dealer.example/vdp/m4-123";
const AD_NO_PICTURE = "https://dealer.example/vdp/m4-no-picture";
const get = (analysisId: string, u: string) =>
  import("@/app/api/analyses/[id]/ad-photo/route").then(({ GET }) =>
    GET(new Request(`http://localhost/api/analyses/${analysisId}/ad-photo?u=${encodeURIComponent(u)}`), { params: Promise.resolve({ id: analysisId }) }),
  );

describe.skipIf(!dbUp)("GET /api/analyses/[id]/ad-photo", () => {
  const A = uid("adp-a");
  const B = uid("adp-b");
  let analysisId = "";
  let prisma: typeof import("@/lib/db/prisma").prisma;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    for (const id of [A, B]) await prisma.user.create({ data: { id, email: `${id}@example.test`, settings: { create: {} } } });
    const a = await prisma.analysis.create({
      data: {
        userId: A,
        inputType: "TEXT",
        inputValue: "2024 BMW M4",
        settingsSnapshot: {},
        status: "COMPLETED",
        market: {
          comps: [
            { price: 70000, url: AD },
            { price: 65000, url: AD_NO_PICTURE },
            { price: 64000, url: "https://dealer.example/vdp/m4-capped" },
            { price: 63000, url: "https://dealer.example/vdp/m4-blocked" },
          ],
        },
        destinationMarket: { listings: [{ price: 60000, url: "https://autoplius.lt/ad/1" }] },
      },
    });
    analysisId = a.id;
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
    await prisma.apiCache.deleteMany({ where: { key: { startsWith: "adphoto:v1:" } } });
  });
  beforeEach(() => {
    read.fn.mockReset();
    session.user = asUser(A);
  });

  it("returns the picture of an ad in the report, and asks the page once", async () => {
    read.fn.mockResolvedValue(found("https://img.example/m4.jpg"));
    const first = await get(analysisId, AD);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ photo: "https://img.example/m4.jpg" });
    // a page the site turned away may be read through the paid page reader, so the route asks for that
    expect(read.fn).toHaveBeenCalledWith(AD, expect.objectContaining({ anyHost: true, reader: true }));
    const again = await get(analysisId, AD);
    expect(await again.json()).toEqual({ photo: "https://img.example/m4.jpg" });
    expect(read.fn).toHaveBeenCalledTimes(1); // the second look comes from the cache
  });

  it("also serves the researched ads of the export country", async () => {
    read.fn.mockResolvedValue(found("https://img.example/lt.jpg"));
    const res = await get(analysisId, "https://autoplius.lt/ad/1");
    expect(await res.json()).toEqual({ photo: "https://img.example/lt.jpg" });
  });

  it("answers null (not an error) when the page has no picture, and does not ask the page again at once", async () => {
    read.fn.mockResolvedValue(found(null, "no-picture"));
    const res = await get(analysisId, AD_NO_PICTURE);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ photo: null });
    await get(analysisId, AD_NO_PICTURE);
    expect(read.fn).toHaveBeenCalledTimes(1);
  });

  it("remembers a miss for hours, but one caused only by today's reader cap for a short while", async () => {
    const hoursLeft = async (url: string) => {
      const { createHash } = await import("node:crypto");
      const row = await prisma.apiCache.findUniqueOrThrow({ where: { key: `adphoto:v1:${createHash("sha256").update(url).digest("hex")}` } });
      return (row.expiresAt.getTime() - Date.now()) / 3_600_000;
    };
    read.fn.mockResolvedValue(found(null, "reader-capped"));
    await get(analysisId, "https://dealer.example/vdp/m4-capped");
    expect(await hoursLeft("https://dealer.example/vdp/m4-capped")).toBeLessThan(1);
    read.fn.mockResolvedValue(found(null, "page-unreadable"));
    await get(analysisId, "https://dealer.example/vdp/m4-blocked");
    expect(await hoursLeft("https://dealer.example/vdp/m4-blocked")).toBeGreaterThan(2);
  });

  it("never fetches a link that is not one of the report's ads", async () => {
    for (const u of ["https://169.254.169.254/latest/meta-data", "http://localhost:3000/api/health", "https://evil.example/x", ""]) {
      expect((await get(analysisId, u)).status).toBe(404);
    }
    expect(read.fn).not.toHaveBeenCalled();
  });

  it("is not available to another user, or when signed out", async () => {
    session.user = asUser(B);
    expect((await get(analysisId, AD)).status).toBe(404);
    session.user = null;
    expect((await get(analysisId, AD)).status).toBe(401);
    expect(read.fn).not.toHaveBeenCalled();
  });
});
