import { beforeEach, describe, expect, it, vi } from "vitest";

const cfg = vi.hoisted(() => ({ key: "bee-key" as string | undefined }));
vi.mock("@/lib/config/env", () => ({ env: () => ({ SCRAPINGBEE_API_KEY: cfg.key, LISTING_DIRECT_FETCH: "true" }) }));
const spend = vi.hoisted(() => ({ normal: vi.fn(), stealth: vi.fn() }));
vi.mock("@/lib/security/spend", () => ({ assertScrapeBudget: spend.normal, assertStealthBudget: spend.stealth }));
const net = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("../../http", () => ({
  assertPublicUrl: async (raw: string) => new URL(raw),
  fetchWithTimeout: (...args: unknown[]) => net.fetch(...args),
}));

const { fetchListingPage } = await import("../scrapingApi");

const BIG_PAGE = `<html><head><title>2016 BMW 228 XI</title></head><body>${"lot ".repeat(10_000)}</body></html>`;
const WALL = `<html><head><META NAME="robots" CONTENT="noindex"></head><body><iframe src="/_Incapsula_Resource?SWUDNSAI=31"></iframe>${"x".repeat(600)}</body></html>`;
const URL_ = "https://www.copart.com/lot/63208946";
const queryOf = (call: unknown[]) => new URL(String(call[0])).searchParams;

describe("the paid page reader", () => {
  beforeEach(() => {
    cfg.key = "bee-key";
    spend.normal.mockReset();
    spend.stealth.mockReset();
    net.fetch.mockReset();
    net.fetch.mockImplementation(async () => new Response(BIG_PAGE));
  });

  it("reads through the premium proxy and the normal budget", async () => {
    const res = await fetchListingPage(URL_);
    const q = queryOf(net.fetch.mock.calls[0]!);
    expect(q.get("premium_proxy")).toBe("true");
    expect(q.has("stealth_proxy")).toBe(false);
    expect(spend.normal).toHaveBeenCalledTimes(1);
    expect(spend.stealth).not.toHaveBeenCalled();
    expect(res.provider).toBe("ScrapingBee (page)".replace("page", "COPART"));
  });

  it("reads through the stealth proxy, instead of the premium one, on its own budget", async () => {
    const res = await fetchListingPage(URL_, { stealth: true });
    const q = queryOf(net.fetch.mock.calls[0]!);
    expect(q.get("stealth_proxy")).toBe("true");
    expect(q.has("premium_proxy")).toBe(false);
    expect(q.get("render_js")).toBe("true");
    expect(spend.stealth).toHaveBeenCalledTimes(1);
    expect(spend.normal).not.toHaveBeenCalled();
    expect(res.provider).toBe("ScrapingBee stealth (COPART)");
  });

  it("does not spend a stealth read when stealth is refused or there is no ScrapingBee key", async () => {
    spend.stealth.mockRejectedValue(new Error("cap"));
    await expect(fetchListingPage(URL_, { stealth: true })).rejects.toThrow("cap");
    expect(net.fetch).not.toHaveBeenCalled();

    cfg.key = undefined;
    await expect(fetchListingPage(URL_, { stealth: true })).rejects.toThrow(/need ScrapingBee/);
    expect(spend.stealth).toHaveBeenCalledTimes(1);
  });

  it("says why ScrapingBee refused, from its answer, without the key", async () => {
    net.fetch.mockResolvedValue(new Response('{"error":"Could not get bee-key past the protection"}', { status: 500 }));
    const err = (await fetchListingPage(URL_).then(
      () => null,
      (e: unknown) => e,
    )) as Error;
    expect(err.message).toContain("ScrapingBee returned HTTP 500");
    expect(err.message).toContain("past the protection");
    expect(err.message).not.toContain("bee-key");
  });

  it("gives the stealth read more time for the page's scripts", async () => {
    await fetchListingPage(URL_, { stealth: true });
    expect(queryOf(net.fetch.mock.calls[0]!).get("wait")).toBe("6000");
    net.fetch.mockClear();
    await fetchListingPage(URL_);
    expect(queryOf(net.fetch.mock.calls[0]!).get("wait")).toBe("2500");
  });

  it("treats the site's challenge page as a failed read, not as a lot with nothing on it", async () => {
    net.fetch.mockResolvedValue(new Response(WALL));
    await expect(fetchListingPage(URL_)).rejects.toThrow(/bot protection/);
  });
});
