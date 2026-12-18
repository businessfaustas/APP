import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cap: 100, used: new Map<string, number>() }));
vi.mock("@/lib/config/env", () => ({ env: () => ({ SCRAPE_DAILY_CAP: state.cap }) }));
vi.mock("@/lib/observability/alert", () => ({ sendAlert: vi.fn(async () => undefined) }));
vi.mock("@/lib/security/rateLimit", () => ({
  rateLimit: async (name: string, _who: string, limit: number) => {
    const n = (state.used.get(name) ?? 0) + 1;
    state.used.set(name, n);
    return { ok: n <= limit, remaining: Math.max(0, limit - n) };
  },
}));

const { assertScrapeBudget, ScrapeCapError } = await import("@/lib/security/spend");

async function use(kind: "listing" | "extra", times: number): Promise<number> {
  let ok = 0;
  for (let i = 0; i < times; i++) {
    try {
      await assertScrapeBudget(kind);
      ok++;
    } catch (err) {
      expect(err).toBeInstanceOf(ScrapeCapError);
    }
  }
  return ok;
}

describe("the daily page-reader budget", () => {
  beforeEach(() => {
    state.cap = 100;
    state.used.clear();
  });

  it("lets parts prices and ad photos use only 70% of the day, so reading a pasted link always has room", async () => {
    expect(await use("extra", 200)).toBe(70);
    // the 30 calls left are for reading the lot pages people paste
    expect(await use("listing", 40)).toBe(30);
  });

  it("does not reserve anything when the cap is off", async () => {
    state.cap = 0;
    expect(await use("extra", 500)).toBe(500);
  });
});
