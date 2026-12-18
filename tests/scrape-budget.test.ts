import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cap: 100, stealth: 5, used: new Map<string, number>() }));
vi.mock("@/lib/config/env", () => ({ env: () => ({ SCRAPE_DAILY_CAP: state.cap, SCRAPE_STEALTH_DAILY_CAP: state.stealth }) }));
vi.mock("@/lib/observability/alert", () => ({ sendAlert: vi.fn(async () => undefined) }));
vi.mock("@/lib/security/rateLimit", () => ({
  rateLimit: async (name: string, _who: string, limit: number) => {
    const n = (state.used.get(name) ?? 0) + 1;
    state.used.set(name, n);
    return { ok: n <= limit, remaining: Math.max(0, limit - n) };
  },
}));

const { assertScrapeBudget, assertStealthBudget, stealthEnabled, ScrapeCapError, StealthOffError } = await import("@/lib/security/spend");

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
    state.stealth = 5;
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

describe("the stealth retry budget", () => {
  beforeEach(() => {
    state.cap = 100;
    state.stealth = 5;
    state.used.clear();
  });

  it("allows only its own small number of reads a day, and each also counts against the general budget", async () => {
    let ok = 0;
    for (let i = 0; i < 9; i++) {
      try {
        await assertStealthBudget();
        ok++;
      } catch (err) {
        expect(err).toBeInstanceOf(ScrapeCapError);
      }
    }
    expect(ok).toBe(5);
    expect(state.used.get("scrape-global")).toBe(5);
  });

  it("is off at 0", async () => {
    state.stealth = 0;
    expect(stealthEnabled()).toBe(false);
    await expect(assertStealthBudget()).rejects.toBeInstanceOf(StealthOffError);
    state.stealth = 5;
    expect(stealthEnabled()).toBe(true);
  });
});
