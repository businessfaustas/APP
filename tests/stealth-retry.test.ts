import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const cfg = vi.hoisted(() => ({ key: "bee-key" as string | undefined, stealth: true }));
vi.mock("@/lib/config/env", () => ({
  env: () => ({ SCRAPINGBEE_API_KEY: cfg.key }),
  features: { demoMode: () => false, scraping: () => Boolean(cfg.key), ai: () => false },
}));
vi.mock("@/lib/security/spend", () => {
  class ScrapeCapError extends Error {}
  return { ScrapeCapError, stealthEnabled: () => cfg.stealth };
});
const pages = vi.hoisted(() => ({ read: vi.fn(), direct: vi.fn() }));
vi.mock("@/lib/providers/listing/scrapingApi", () => ({ fetchListingPage: pages.read, fetchListingPageDirect: pages.direct }));

const { fetchListing } = await import("@/lib/providers/listing");
const { NeedsInputError } = await import("@/lib/providers/types");
const { ScrapeCapError } = await import("@/lib/security/spend");

const LOT_HTML = readFileSync(path.join(process.cwd(), "fixtures", "html", "copart-sample.html"), "utf8");
const COPART = { type: "URL" as const, url: "https://www.copart.com/lot/45678912", source: "COPART" as const, lotNumber: "45678912", analysisId: "t" };

describe("the stealth retry for a lot page the normal reader was turned away from", () => {
  beforeEach(() => {
    cfg.key = "bee-key";
    cfg.stealth = true;
    pages.read.mockReset();
    pages.direct.mockReset();
    pages.direct.mockRejectedValue(new Error("Blocked by the site's bot protection"));
  });

  it("reads the page through the stealth proxy after the normal read and the direct read failed", async () => {
    pages.read.mockImplementation(async (_url: string, opts?: { stealth?: boolean }) => {
      if (opts?.stealth) return { html: LOT_HTML, provider: "ScrapingBee stealth (COPART)" };
      throw new Error("ScrapingBee returned HTTP 500");
    });
    const res = await fetchListing(COPART);
    expect(res.provider).toBe("ScrapingBee stealth (COPART)");
    expect(res.data.lotNumber).toBe("45678912");
    expect(pages.read).toHaveBeenCalledTimes(2);
    expect(pages.read.mock.calls[1]?.[1]).toEqual({ stealth: true });
  });

  it("is also tried when the normal read gave a page with no lot in it, and the owner is told what each read answered", async () => {
    const SHELL = "<html><head><title>Copart - Auto Auction</title></head><body><div id='root'></div></body></html>";
    pages.read.mockImplementation(async (_url: string, opts?: { stealth?: boolean }) => ({
      html: SHELL,
      provider: opts?.stealth ? "ScrapingBee stealth (COPART)" : "ScrapingBee (COPART)",
    }));
    pages.direct.mockRejectedValue(new Error("HTTP 403"));
    const err = (await fetchListing(COPART).catch((e: unknown) => e)) as InstanceType<typeof NeedsInputError>;
    expect(err).toBeInstanceOf(NeedsInputError);
    expect(pages.read).toHaveBeenCalledTimes(2);
    expect(err.diagnostic).toContain('page: a page of 0 kB (ScrapingBee (COPART)) with no lot details in it; title "Copart - Auto Auction"');
    expect(err.diagnostic).toContain("stealth read: a page of 0 kB (ScrapingBee stealth (COPART))");
  });

  it("puts the failed reads, in order, in what the owner sees", async () => {
    pages.read.mockRejectedValue(new Error("ScrapingBee returned HTTP 500: Failed to get the page"));
    pages.direct.mockRejectedValue(new Error("Blocked by the site's bot protection"));
    const err = (await fetchListing(COPART).catch((e: unknown) => e)) as InstanceType<typeof NeedsInputError>;
    expect(err.diagnostic).toBe(
      "reader: Error: ScrapingBee returned HTTP 500: Failed to get the page | direct read: Error: Blocked by the site's bot protection | stealth read: Error: ScrapingBee returned HTTP 500: Failed to get the page",
    );
  });

  it("is not tried when the normal read worked", async () => {
    pages.read.mockResolvedValue({ html: LOT_HTML, provider: "ScrapingBee (COPART)" });
    await fetchListing(COPART);
    expect(pages.read).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the day's budget is spent", () => pages.read.mockRejectedValue(new ScrapeCapError())],
    ["the key is refused", () => pages.read.mockRejectedValue(new Error("ScrapingBee returned HTTP 401"))],
    ["there are no credits left", () => pages.read.mockRejectedValue(new Error("ScrapingBee returned HTTP 402"))],
  ])("is not tried when %s: another proxy would not help", async (_why, fail) => {
    fail();
    await expect(fetchListing(COPART)).rejects.toBeInstanceOf(NeedsInputError);
    expect(pages.read).toHaveBeenCalledTimes(1);
  });

  it("is not tried when the owner turned it off, or without ScrapingBee, or for a site that is not an auction", async () => {
    pages.read.mockRejectedValue(new Error("ScrapingBee returned HTTP 500"));
    cfg.stealth = false;
    await expect(fetchListing(COPART)).rejects.toBeInstanceOf(NeedsInputError);
    expect(pages.read).toHaveBeenCalledTimes(1);

    cfg.stealth = true;
    pages.read.mockClear();
    await expect(fetchListing({ ...COPART, url: "https://dealer.example/cars/2019-civic", source: "OTHER", lotNumber: null })).rejects.toBeInstanceOf(
      NeedsInputError,
    );
    expect(pages.read).toHaveBeenCalledTimes(1);

    cfg.key = undefined;
    pages.read.mockClear();
    await expect(fetchListing(COPART)).rejects.toBeInstanceOf(NeedsInputError);
    expect(pages.read).not.toHaveBeenCalled();
  });

  it("falls back to asking for details when the stealth read fails too", async () => {
    pages.read.mockRejectedValue(new Error("ScrapingBee returned HTTP 500"));
    await expect(fetchListing(COPART)).rejects.toBeInstanceOf(NeedsInputError);
    expect(pages.read).toHaveBeenCalledTimes(2);
  });

  it("says the lot has no public page, and spends no stealth read, when the site itself answered not found", async () => {
    const SHELL = "<html><head><title>Copart - Auto Auction</title></head><body><app-root></app-root></body></html>";
    pages.read.mockResolvedValue({ html: SHELL, provider: "ScrapingBee (COPART)", status: 404 });
    pages.direct.mockRejectedValue(new Error("Blocked by the site's bot protection"));
    const err = (await fetchListing({ ...COPART, url: "https://www.copart.com/lot/45678912/clean-title-2016-bmw-228-xi-sulev-nj-glassboro-east" }).catch(
      (e: unknown) => e,
    )) as InstanceType<typeof NeedsInputError>;
    expect(err).toBeInstanceOf(NeedsInputError);
    expect(pages.read).toHaveBeenCalledTimes(1);
    expect(err.message).toContain('Copart has no public page for this lot — it answered "not found"');
    expect(err.message).toContain("the auction already ended");
    expect(err.message).toContain("2016 BMW 228 XI");
    expect(err.diagnostic).toContain("page: the site answered HTTP 404 with a page of 0 kB");
  });

  it("still gives the lot a not-found page may hold: a lot on a 404 answer is read, not refused", async () => {
    pages.read.mockResolvedValue({ html: LOT_HTML, provider: "ScrapingBee (COPART)", status: 404 });
    const res = await fetchListing(COPART);
    expect(res.data.lotNumber).toBe("45678912");
  });
});
